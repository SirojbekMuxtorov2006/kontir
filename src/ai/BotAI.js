import * as THREE from 'three';
import { createCharacterMesh, updateCharacterAnimation } from '../enemies/CharacterModel.js';
import { WEAPONS } from '../weapons/WeaponDefinitions.js';
import { audio } from '../audio/AudioManager.js';

// Intelligent Tactical AI Bot
// Supports 4 difficulties (easy, normal, hard, expert), waypoint navigation,
// enemy detection, line-of-sight & smoke awareness, strafing/cover, reloading,
// gunfire reaction, bomb planting (T) & bomb defusal (CT), and aim-training target mode.

export const DIFFICULTY_PRESETS = {
  easy:   { reaction: 0.72, accuracy: 0.13, fireIntervalMult: 1.9, moveSpeed: 3.6, sightRange: 38 },
  normal: { reaction: 0.44, accuracy: 0.08, fireIntervalMult: 1.35, moveSpeed: 4.4, sightRange: 48 },
  hard:   { reaction: 0.26, accuracy: 0.048, fireIntervalMult: 1.05, moveSpeed: 5.0, sightRange: 58 },
  expert: { reaction: 0.14, accuracy: 0.025, fireIntervalMult: 0.85, moveSpeed: 5.4, sightRange: 72 }
};

export class TacticalBot {
  constructor(id, name, team, weaponId, difficulty = 'normal', isTargetDummy = false) {
    this.id = id;
    this.name = name;
    this.team = team; // 'CT' or 'T'
    this.weaponDef = WEAPONS[weaponId] || WEAPONS.ak47;
    this.difficulty = difficulty;
    this.preset = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.normal;
    this.isTargetDummy = isTargetDummy;

    this.mesh = createCharacterMesh(team, this.weaponDef.id);
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.radius = 0.42;
    this.height = 1.72;

    this.health = 100;
    this.maxHealth = 100;
    this.isAlive = true;
    this.kills = 0;
    this.deaths = 0;

    this.ammo = this.weaponDef.magSize || 30;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.reactionTimer = 0;
    this.shootKick = 0;
    this.blindTimer = 0;

    this.waypointIndex = 0;
    this.targetPos = null;
    this.strafeDir = Math.random() > 0.5 ? 1 : -1;
    this.strafeTimer = 1.5;
    this.alertPos = null;
    this.alertTimer = 0;
    this.stuckTimer = 0;
    this.lastPos = new THREE.Vector3();
    this.isCrouching = false;
    this.grounded = true;
    this.respawnTimer = 0;
  }

  spawn(pos, yaw = 0) {
    this.position.copy(pos);
    this.lastPos.copy(pos);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.health = this.maxHealth;
    this.isAlive = true;
    this.ammo = this.weaponDef.magSize || 30;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.blindTimer = 0;
    this.alertPos = null;
    this.targetPos = null;
    this.mesh.position.copy(pos);
    this.mesh.rotation.y = yaw;
    this.mesh.visible = true;
  }

  getEyePosition() {
    return new THREE.Vector3(this.position.x, this.position.y + 1.56, this.position.z);
  }

  getHeadBox() {
    const y = this.position.y + (this.isCrouching ? 1.15 : 1.58);
    return new THREE.Box3(
      new THREE.Vector3(this.position.x - 0.22, y - 0.2, this.position.z - 0.22),
      new THREE.Vector3(this.position.x + 0.22, y + 0.22, this.position.z + 0.22)
    );
  }

  getBodyBox() {
    const top = this.position.y + (this.isCrouching ? 1.05 : 1.42);
    return new THREE.Box3(
      new THREE.Vector3(this.position.x - 0.36, this.position.y, this.position.z - 0.36),
      new THREE.Vector3(this.position.x + 0.36, top, this.position.z + 0.36)
    );
  }

  takeDamage(amount) {
    if (!this.isAlive) return false;
    this.health -= amount;
    if (this.health <= 0) {
      this.health = 0;
      this.isAlive = false;
      this.deaths++;
      return true;
    }
    return false;
  }

  hearGunfire(pos) {
    if (!this.isAlive || this.isTargetDummy) return;
    if (this.position.distanceTo(pos) < 42) {
      this.alertPos = pos.clone();
      this.alertTimer = 5.0;
    }
  }

  update(dt, context) {
    const { physics, particles, player, allBots, mapData, bombState, callbacks } = context;

    this.shootKick = Math.max(0, this.shootKick - dt * 6);

    if (!this.isAlive) {
      updateCharacterAnimation(this.mesh, { isAlive: false }, dt);
      return;
    }

    // Aim training dummy mode (moves left/right or stands still)
    if (this.isTargetDummy) {
      this.strafeTimer += dt;
      this.position.x += Math.sin(this.strafeTimer * 1.4) * dt * 1.6;
      this.mesh.position.copy(this.position);
      const toPlayer = new THREE.Vector3().subVectors(player.position, this.position);
      this.yaw = Math.atan2(-toPlayer.x, -toPlayer.z);
      this.mesh.rotation.y = this.yaw;
      updateCharacterAnimation(this.mesh, { isAlive: true, speed: 1.6 }, dt);
      return;
    }

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.blindTimer = Math.max(0, this.blindTimer - dt);
    this.alertTimer = Math.max(0, this.alertTimer - dt);

    // Reload handling
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.ammo = this.weaponDef.magSize || 30;
        this.isReloading = false;
      }
    }

    // Find closest visible enemy (player or opposing bot)
    let enemy = null;
    let enemyDist = this.preset.sightRange;
    const myEye = this.getEyePosition();

    if (this.blindTimer <= 0) {
      const candidates = [];
      if (player.isAlive && player.team !== this.team) {
        candidates.push({ isPlayer: true, entity: player, eye: player.getEyePosition(), pos: player.position });
      }
      for (const b of allBots) {
        if (b !== this && b.isAlive && b.team !== this.team) {
          candidates.push({ isPlayer: false, entity: b, eye: b.getEyePosition(), pos: b.position });
        }
      }

      for (const c of candidates) {
        const d = myEye.distanceTo(c.eye);
        if (d < enemyDist) {
          // Check smoke occlusion & solid cover
          const mid = myEye.clone().lerp(c.eye, 0.5);
          if (!particles.isInsideSmoke(mid) && physics.hasLineOfSight(myEye, c.eye)) {
            enemyDist = d;
            enemy = c;
          }
        }
      }
    }

    let moveDir = new THREE.Vector3();

    if (enemy) {
      // Combat behavior: face enemy, strafe/crouch, shoot
      const toEnemy = new THREE.Vector3().subVectors(enemy.pos, this.position);
      const targetYaw = Math.atan2(-toEnemy.x, -toEnemy.z);
      this.yaw = this._lerpAngle(this.yaw, targetYaw, Math.min(1, dt * 10));

      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeTimer = 0.8 + Math.random() * 1.4;
        this.strafeDir = -this.strafeDir;
        this.isCrouching = Math.random() < 0.28;
      }

      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      moveDir.addScaledVector(right, this.strafeDir * 0.75);
      if (enemyDist > 22) {
        const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        moveDir.addScaledVector(fwd, 0.65);
      } else if (enemyDist < 6) {
        const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        moveDir.addScaledVector(fwd, -0.5);
      }

      // Reaction delay before firing
      this.reactionTimer += dt;
      if (this.reactionTimer >= this.preset.reaction && !this.isReloading && this.fireCooldown <= 0) {
        this._shootAt(enemy, myEye, particles, player, callbacks);
      }
    } else {
      this.reactionTimer = Math.max(0, this.reactionTimer - dt * 1.5);
      this.isCrouching = false;

      // Objective-driven or Patrol Navigation
      this._chooseDestination(mapData, bombState);

      if (this.targetPos) {
        const toTarget = new THREE.Vector3().subVectors(this.targetPos, this.position);
        toTarget.y = 0;
        if (toTarget.length() < 2.2) {
          this.targetPos = null;
          // Bomb objective actions if at site
          if (bombState && bombState.enabled) {
            if (this.team === 'T' && !bombState.planted && callbacks?.onBotTryPlant) {
              callbacks.onBotTryPlant(this);
            } else if (this.team === 'CT' && bombState.planted && callbacks?.onBotTryDefuse) {
              callbacks.onBotTryDefuse(this);
            }
          }
        } else {
          toTarget.normalize();
          moveDir.copy(toTarget);
          const targetYaw = Math.atan2(-toTarget.x, -toTarget.z);
          this.yaw = this._lerpAngle(this.yaw, targetYaw, Math.min(1, dt * 6.5));
        }
      }
    }

    if (moveDir.lengthSq() > 0) moveDir.normalize();
    const speed = this.preset.moveSpeed * (this.isCrouching ? 0.55 : 1.0);
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, moveDir.x * speed, Math.min(1, dt * 9));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, moveDir.z * speed, Math.min(1, dt * 9));

    this.grounded = physics.moveEntity(this.position, this.velocity, this.radius, this.height, dt);

    // Unstick logic if blocked by corner
    this.stuckTimer += dt;
    if (this.stuckTimer > 0.9) {
      if (!enemy && this.position.distanceTo(this.lastPos) < 0.45) {
        this.targetPos = null;
        this.velocity.x += (Math.random() - 0.5) * 6;
        this.velocity.z += (Math.random() - 0.5) * 6;
      }
      this.lastPos.copy(this.position);
      this.stuckTimer = 0;
    }

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;

    updateCharacterAnimation(this.mesh, {
      isAlive: true,
      speed: Math.hypot(this.velocity.x, this.velocity.z),
      isCrouching: this.isCrouching,
      isJumping: !this.grounded,
      isReloading: this.isReloading,
      shootKick: this.shootKick
    }, dt);
  }

  _chooseDestination(mapData, bombState) {
    if (this.alertPos && this.alertTimer > 0) {
      this.targetPos = this.alertPos;
      return;
    }
    if (bombState && bombState.enabled) {
      if (bombState.planted && this.team === 'CT') {
        this.targetPos = bombState.position.clone();
        return;
      }
      if (!bombState.planted && this.team === 'T' && !this.targetPos) {
        const site = Math.random() > 0.5 ? mapData.bombSites[0] : mapData.bombSites[1];
        if (site) {
          this.targetPos = site.pos.clone();
          return;
        }
      }
    }
    if (!this.targetPos && mapData.waypoints && mapData.waypoints.length > 0) {
      const idx = Math.floor(Math.random() * mapData.waypoints.length);
      this.targetPos = mapData.waypoints[idx].clone();
    }
  }

  _shootAt(enemy, myEye, particles, player, callbacks) {
    if (this.ammo <= 0) {
      this.isReloading = true;
      this.reloadTimer = this.weaponDef.reloadTime || 2.0;
      return;
    }
    this.ammo--;
    this.fireCooldown = (60 / (this.weaponDef.fireRate || 450)) * this.preset.fireIntervalMult;
    this.shootKick = 1.0;

    const distToPlayer = this.position.distanceTo(player.position);
    audio.playShot(this.weaponDef, distToPlayer);

    const aimTarget = enemy.eye.clone();
    aimTarget.y -= 0.25; // Aim center mass
    const dir = aimTarget.sub(myEye).normalize();

    // Add difficulty-based spread
    const sp = this.preset.accuracy;
    dir.x += (Math.random() - 0.5) * sp;
    dir.y += (Math.random() - 0.5) * sp;
    dir.z += (Math.random() - 0.5) * sp;
    dir.normalize();

    const endPos = myEye.clone().addScaledVector(dir, myEye.distanceTo(enemy.eye));
    particles.spawnTracer(myEye.clone().add(new THREE.Vector3(0, -0.15, 0)), endPos, 0xffaa44);

    // Hit check
    const hitChance = Math.max(0.12, 1.0 - (sp * 5.2));
    if (Math.random() < hitChance) {
      const dmg = Math.round((this.weaponDef.damage || 24) * 0.45);
      if (enemy.isPlayer) {
        if (callbacks?.onPlayerDamaged) callbacks.onPlayerDamaged(dmg, this.name, this.weaponDef.name);
      } else {
        if (callbacks?.onBotHitByBot) callbacks.onBotHitByBot(this, enemy.entity, dmg, this.weaponDef);
      }
    }
  }

  _lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }
}
