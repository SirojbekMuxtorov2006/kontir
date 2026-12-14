import * as THREE from 'three';
import { WEAPONS } from './WeaponDefinitions.js';
import { buildWeaponModel } from './WeaponModelBuilder.js';
import { audio } from '../audio/AudioManager.js';
import { storage } from '../core/Storage.js';

// First-Person Weapon & Grenade System
// Manages weapon slots (1: Primary, 2: Secondary, 3: Knife, 4: Grenade),
// shooting, raycast ballistics, headshot detection, recoil, reload, ADS/scope, and thrown grenades.

export class WeaponSystem {
  constructor(scene, camera, particles) {
    this.scene = scene;
    this.camera = camera;
    this.particles = particles;

    this.viewRoot = new THREE.Group();
    this.camera.add(this.viewRoot);

    this.slots = {
      1: null, // Primary
      2: null, // Secondary
      3: null, // Knife
      4: null  // Grenade
    };
    this.activeSlot = 1;
    this.currentModel = null;

    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.isReloading = false;
    this.muzzleTimer = 0;
    this.recoilZ = 0;
    this.recoilRotX = 0;
    this.equipAnim = 0;
    this.knifeSwing = 0;
    this.semiAutoLock = false;
    this.swayTime = 0;

    this.grenades = []; // Active thrown grenade projectiles
    this.basePos = new THREE.Vector3(0.24, -0.22, -0.44);
    this.adsPos = new THREE.Vector3(0.0, -0.125, -0.34);

    this.resetLoadout();
  }

  resetLoadout(primaryId = null, secondaryId = null, grenadeId = null) {
    const pId = primaryId || storage.profile.equippedPrimary || 'ak47';
    const sId = secondaryId || storage.profile.equippedSecondary || 'usp';
    const gId = grenadeId || storage.profile.equippedGrenade || 'he';

    this.slots[1] = this._createSlotState(pId);
    this.slots[2] = this._createSlotState(sId);
    this.slots[3] = this._createSlotState('knife');
    this.slots[4] = this._createSlotState(gId, 2); // 2 grenades per round

    this.equipSlot(1, true);
  }

  _createSlotState(weaponId, countOverride = null) {
    const def = WEAPONS[weaponId];
    if (!def) return null;
    return {
      def,
      ammo: countOverride !== null ? countOverride : (def.magSize || 1),
      reserve: def.reserveAmmo || 0
    };
  }

  giveWeapon(weaponId) {
    const def = WEAPONS[weaponId];
    if (!def) return;
    if (def.slot === 4) {
      this.slots[4] = this._createSlotState(weaponId, 2);
      this.equipSlot(4);
    } else {
      this.slots[def.slot] = this._createSlotState(weaponId);
      this.equipSlot(def.slot);
    }
  }

  getActive() {
    return this.slots[this.activeSlot];
  }

  equipSlot(slotNum, silent = false) {
    if (!this.slots[slotNum]) return;
    if (slotNum === 4 && this.slots[4].ammo <= 0) return;

    this.activeSlot = slotNum;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.equipAnim = 1.0;

    if (this.currentModel) {
      this.viewRoot.remove(this.currentModel);
    }
    const skinId = storage.profile.selectedSkin || 'tactical_dark';
    this.currentModel = buildWeaponModel(this.slots[slotNum].def, skinId, true);
    this.viewRoot.add(this.currentModel);
    if (!silent) audio.playUIClick();
  }

  startReload() {
    const active = this.getActive();
    if (!active || this.isReloading) return;
    const def = active.def;
    if (def.category === 'melee' || def.category === 'grenade') return;
    if (active.ammo >= def.magSize || active.reserve <= 0) return;

    this.isReloading = true;
    this.reloadTimer = def.reloadTime;
    audio.playReload(def.reloadTime);
  }

  throwGrenade(player, grenadeTypeOverride = null) {
    const slot4 = this.slots[4];
    if (!slot4 || slot4.ammo <= 0) return false;
    const def = grenadeTypeOverride ? WEAPONS[grenadeTypeOverride] : slot4.def;
    slot4.ammo--;

    const origin = player.getEyePosition();
    const dir = player.getLookDirection();
    const vel = dir.clone().multiplyScalar(17.5).add(new THREE.Vector3(0, 3.8, 0));

    const colorMap = { he: 0x3b4f34, smoke: 0x8a9299, flash: 0x345580, molotov: 0xd95826 };
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 8),
      new THREE.MeshStandardMaterial({ color: colorMap[def.grenadeType] || 0x444444, roughness: 0.45 })
    );
    mesh.position.copy(origin).addScaledVector(dir, 0.5);
    this.scene.add(mesh);

    this.grenades.push({
      mesh,
      vel,
      type: def.grenadeType,
      def,
      fuse: def.fuse,
      owner: 'player'
    });

    audio.playKnifeSlash();
    if (this.activeSlot === 4 && slot4.ammo <= 0) {
      this.equipSlot(1);
    }
    return true;
  }

  clearGrenades() {
    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.grenades = [];
  }

  update(dt, player, physics, bots, callbacks) {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.equipAnim = Math.max(0, this.equipAnim - dt * 3.8);
    this.knifeSwing = Math.max(0, this.knifeSwing - dt * 4.5);

    if (!player.mouseDownLeft) {
      this.semiAutoLock = false;
    }

    // Muzzle flash timer
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0 && this.currentModel) {
        this.currentModel.userData.flashMesh.visible = false;
        this.currentModel.userData.flashLight.intensity = 0;
      }
    }

    const active = this.getActive();
    if (!active) return;
    const def = active.def;

    // Reloading progress
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const needed = def.magSize - active.ammo;
        const load = Math.min(needed, active.reserve);
        active.ammo += load;
        active.reserve -= load;
        this.isReloading = false;
      }
    }

    // Firing input
    if (player.isAlive && player.pointerLocked && player.mouseDownLeft && !this.isReloading && this.equipAnim < 0.25) {
      if (def.category === 'grenade') {
        if (!this.semiAutoLock) {
          this.semiAutoLock = true;
          this.throwGrenade(player);
        }
      } else if (this.fireCooldown <= 0 && (def.automatic || !this.semiAutoLock)) {
        if (!def.automatic) this.semiAutoLock = true;
        this._fire(player, physics, bots, callbacks);
      }
    }

    // Update FOV for ADS / Scope
    const baseFov = storage.settings.fov || 75;
    let targetFov = baseFov;
    const isScopedSniper = Boolean(def.sniperOverlay && player.isAiming && !this.isReloading);
    if (player.isAiming && !this.isReloading && def.category !== 'melee' && def.category !== 'grenade') {
      targetFov = def.hasScope ? (def.scopeFov || 40) : baseFov * 0.78;
    }
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 14));
    this.camera.updateProjectionMatrix();

    // Hide 3D viewmodel when zoomed in with full sniper scope overlay
    this.viewRoot.visible = player.isAlive && !isScopedSniper;

    // Viewmodel positioning, sway, recoil & reload animation
    this.recoilZ = THREE.MathUtils.lerp(this.recoilZ, 0, Math.min(1, dt * 14));
    this.recoilRotX = THREE.MathUtils.lerp(this.recoilRotX, 0, Math.min(1, dt * 14));

    const speed = player.getSpeed();
    this.swayTime += dt * (speed > 0.8 ? 8.5 : 2.0);
    const swayAmt = speed > 0.8 ? (player.isAiming ? 0.002 : 0.012) : 0.0025;

    const targetPos = (player.isAiming && !this.isReloading && def.category !== 'melee' && def.category !== 'grenade')
      ? this.adsPos
      : this.basePos;

    this.viewRoot.position.lerp(targetPos, Math.min(1, dt * 14));
    this.viewRoot.position.x += Math.cos(this.swayTime) * swayAmt;
    this.viewRoot.position.y += Math.sin(this.swayTime * 2) * swayAmt * 0.65 - this.equipAnim * 0.25;
    this.viewRoot.position.z += this.recoilZ - this.knifeSwing * 0.22;

    let rotX = this.recoilRotX - this.equipAnim * 0.6;
    let rotZ = 0;
    if (this.isReloading) {
      rotX -= 0.55;
      rotZ = 0.35;
    }
    if (this.knifeSwing > 0) {
      rotX -= this.knifeSwing * 0.75;
      rotZ -= this.knifeSwing * 0.55;
    }
    this.viewRoot.rotation.set(rotX, 0, rotZ);

    // Update thrown grenades
    this._updateGrenades(dt, player, physics, bots, callbacks);
  }

  _fire(player, physics, bots, callbacks) {
    const active = this.getActive();
    const def = active.def;

    if (def.category === 'melee') {
      this.fireCooldown = 60 / def.fireRate;
      this.knifeSwing = 1.0;
      audio.playKnifeSlash();
      this._performRaycastShot(player, physics, bots, def, callbacks, 0);
      return;
    }

    if (active.ammo <= 0) {
      audio.playEmptyClick();
      this.fireCooldown = 0.25;
      this.startReload();
      return;
    }

    active.ammo--;
    this.fireCooldown = 60 / def.fireRate;

    // Audio & recoil
    audio.playShot(def, 0);
    const yawKick = (Math.random() - 0.5) * def.recoilYaw * 2;
    const pitchKick = def.recoilPitch * (player.isCrouching ? 0.68 : 1.0);
    player.applyRecoil(pitchKick, yawKick);

    this.recoilZ = Math.min(0.11, this.recoilZ + 0.045);
    this.recoilRotX = Math.min(0.25, this.recoilRotX + 0.09);

    // Muzzle flash & shell casing
    if (this.currentModel) {
      const { muzzle, flashMesh, flashLight } = this.currentModel.userData;
      if (!def.suppressed) {
        flashMesh.visible = true;
        flashMesh.rotation.z = Math.random() * Math.PI;
        flashLight.intensity = 3.2;
        this.muzzleTimer = 0.045;
      }
      const worldMuzzle = new THREE.Vector3();
      muzzle.getWorldPosition(worldMuzzle);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      this.particles.spawnShellCasing(worldMuzzle.clone().addScaledVector(right, 0.08), right, up);
    }

    // Alert nearby bots to gunfire
    if (callbacks?.onPlayerShot) callbacks.onPlayerShot(player.position, def);

    // Spread calculation
    let spread = (def.hipSpread && !player.isAiming) ? def.hipSpread : def.spread;
    if (player.isAiming) spread *= 0.35;
    if (player.isCrouching) spread *= 0.65;
    if (!player.grounded) spread *= 2.8;
    else spread += player.getSpeed() * 0.0025;

    const pellets = def.pellets || 1;
    for (let i = 0; i < pellets; i++) {
      this._performRaycastShot(player, physics, bots, def, callbacks, spread);
    }

    if (active.ammo === 0 && active.reserve > 0) {
      this.startReload();
    }
  }

  _performRaycastShot(player, physics, bots, def, callbacks, spread) {
    const origin = player.getEyePosition();
    const dir = player.getLookDirection();
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * spread;
      dir.y += (Math.random() - 0.5) * spread;
      dir.z += (Math.random() - 0.5) * spread;
      dir.normalize();
    }

    const worldHit = physics.raycastWorld(origin, dir, def.range);
    let maxDist = worldHit ? worldHit.distance : def.range;

    // Check hits against enemy bots (and aim-training targets)
    let hitBot = null;
    let isHeadshot = false;
    let hitPoint = null;
    const ray = new THREE.Ray(origin, dir);
    const tmpPoint = new THREE.Vector3();

    for (const bot of bots) {
      if (!bot.isAlive) continue;
      if (bot.team === player.team && !callbacks?.friendlyFire) continue;

      // Head hitbox first
      const headBox = bot.getHeadBox();
      const headHit = ray.intersectBox(headBox, tmpPoint);
      if (headHit) {
        const d = headHit.distanceTo(origin);
        if (d < maxDist) {
          maxDist = d;
          hitBot = bot;
          isHeadshot = true;
          hitPoint = headHit.clone();
          continue;
        }
      }

      // Body hitbox
      const bodyBox = bot.getBodyBox();
      const bodyHit = ray.intersectBox(bodyBox, tmpPoint);
      if (bodyHit) {
        const d = bodyHit.distanceTo(origin);
        if (d < maxDist) {
          maxDist = d;
          hitBot = bot;
          isHeadshot = false;
          hitPoint = bodyHit.clone();
        }
      }
    }

    // Tracer from muzzle to hit point
    if (def.category !== 'melee' && this.currentModel) {
      const muzzlePos = new THREE.Vector3();
      this.currentModel.userData.muzzle.getWorldPosition(muzzlePos);
      const endPos = hitPoint || (worldHit ? worldHit.point : origin.clone().addScaledVector(dir, def.range));
      this.particles.spawnTracer(muzzlePos, endPos);
    }

    if (hitBot) {
      const dmg = Math.round(def.damage * (isHeadshot ? def.headMult : 1.0));
      this.particles.spawnImpact(hitPoint, dir.clone().negate(), true);
      audio.playHitmarker(isHeadshot);
      if (callbacks?.onBotHit) callbacks.onBotHit(hitBot, dmg, isHeadshot, def);
    } else if (worldHit) {
      this.particles.spawnImpact(worldHit.point, worldHit.normal, false);
    }
  }

  _updateGrenades(dt, player, physics, bots, callbacks) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 19.5 * dt;

      const nextPos = g.mesh.position.clone().addScaledVector(g.vel, dt);
      // Floor bounce
      if (nextPos.y < 0.1) {
        nextPos.y = 0.1;
        g.vel.y *= -0.45;
        g.vel.x *= 0.65;
        g.vel.z *= 0.65;
        if (g.type === 'molotov') g.fuse = 0; // Shatter on impact
      }
      // Simple wall bounce
      for (const b of physics.colliders) {
        if (b.containsPoint(nextPos)) {
          g.vel.x *= -0.5;
          g.vel.z *= -0.5;
          nextPos.copy(g.mesh.position);
          break;
        }
      }
      g.mesh.position.copy(nextPos);
      g.mesh.rotation.x += dt * 7;
      g.mesh.rotation.z += dt * 5;

      if (g.fuse <= 0) {
        this._detonateGrenade(g, player, bots, callbacks);
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }
  }

  _detonateGrenade(g, player, bots, callbacks) {
    const pos = g.mesh.position.clone();
    const playerDist = pos.distanceTo(player.position);

    if (g.type === 'he') {
      this.particles.spawnExplosion(pos);
      audio.playExplosion(playerDist);
      // Area damage to bots
      for (const bot of bots) {
        if (!bot.isAlive) continue;
        const d = bot.position.distanceTo(pos);
        if (d < g.def.radius) {
          const dmg = Math.round(g.def.damage * (1 - d / g.def.radius));
          if (callbacks?.onBotHit) callbacks.onBotHit(bot, dmg, false, g.def);
        }
      }
      // Self damage
      if (playerDist < g.def.radius) {
        const dmg = Math.round(g.def.damage * 0.6 * (1 - playerDist / g.def.radius));
        if (callbacks?.onPlayerDamaged) callbacks.onPlayerDamaged(dmg, 'HE Grenade');
      }
    } else if (g.type === 'smoke') {
      this.particles.spawnSmokeCloud(pos, 14);
      audio.playSmokeHiss();
    } else if (g.type === 'flash') {
      audio.playFlashbangRing();
      if (playerDist < g.def.radius) {
        const lookDir = player.getLookDirection();
        const toFlash = pos.clone().sub(player.getEyePosition()).normalize();
        if (lookDir.dot(toFlash) > 0.25) {
          player.flashAmount = Math.min(1.0, 1.15 - playerDist / g.def.radius);
        }
      }
      for (const bot of bots) {
        if (bot.isAlive && bot.position.distanceTo(pos) < g.def.radius) {
          bot.blindTimer = 3.5;
        }
      }
    } else if (g.type === 'molotov') {
      this.particles.spawnFireZone(pos, 8.0, g.owner);
      audio.playExplosion(playerDist + 8);
    }
  }
}
