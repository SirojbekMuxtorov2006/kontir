import * as THREE from 'three';
import { storage } from '../core/Storage.js';
import { audio } from '../audio/AudioManager.js';

// First-Person Tactical Player Controller
// Handles Pointer Lock mouse look, WASD movement, Sprint, Crouch, Jump,
// Recoil recovery, Head-bob, Footsteps, Health/Armor, and Interaction (Bomb plant/defuse).

export class PlayerController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.position = new THREE.Vector3(0, 0, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;

    this.radius = 0.42;
    this.standHeight = 1.72;
    this.crouchHeight = 1.15;
    this.currentEyeHeight = 1.62;

    this.grounded = false;
    this.isCrouching = false;
    this.isSprinting = false;
    this.isAiming = false;
    this.isAlive = true;

    this.health = 100;
    this.maxHealth = 100;
    this.armor = 100;
    this.maxArmor = 100;
    this.team = 'CT'; // 'CT' or 'T'
    this.money = 1600;
    this.kills = 0;
    this.deaths = 0;
    this.headshots = 0;
    this.score = 0;

    this.keys = new Set();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.pointerLocked = false;

    this.bobTimer = 0;
    this.stepTimer = 0;
    this.flashAmount = 0;
    this.damageFlash = 0;
    this.surfaceType = 'concrete';

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked || !this.isAlive) return;
      const sens = 0.0021 * storage.settings.mouseSensitivity * (this.isAiming ? 0.55 : 1.0);
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, this.pitch));
    });
    window.addEventListener('mousedown', (e) => {
      if (!this.pointerLocked) return;
      if (e.button === 0) this.mouseDownLeft = true;
      if (e.button === 2) {
        this.mouseDownRight = true;
        this.isAiming = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDownLeft = false;
      if (e.button === 2) {
        this.mouseDownRight = false;
        this.isAiming = false;
      }
    });
    window.addEventListener('contextmenu', (e) => {
      if (this.pointerLocked) e.preventDefault();
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.domElement;
      if (!this.pointerLocked) {
        this.mouseDownLeft = false;
        this.mouseDownRight = false;
        this.isAiming = false;
        this.keys.clear();
      }
    });
  }

  requestPointerLock() {
    if (this.domElement && this.domElement.requestPointerLock) {
      try {
        this.domElement.requestPointerLock();
      } catch {
        // Ignore if user cancelled
      }
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  spawn(pos, yaw = 0) {
    this.position.copy(pos);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.health = 100;
    this.armor = 100;
    this.isAlive = true;
    this.flashAmount = 0;
    this.damageFlash = 0;
  }

  applyRecoil(pitchKick, yawKick) {
    this.recoilPitch = Math.min(0.32, this.recoilPitch + pitchKick);
    this.recoilYaw += yawKick;
  }

  takeDamage(amount) {
    if (!this.isAlive) return false;
    let dmg = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.45);
      this.armor = Math.max(0, Math.round(this.armor - absorbed));
      dmg -= absorbed;
    }
    this.health = Math.max(0, Math.round(this.health - dmg));
    this.damageFlash = 0.55;
    if (this.health <= 0) {
      this.isAlive = false;
      this.deaths++;
      return true; // Died
    }
    return false;
  }

  isActionPressed(action) {
    const code = storage.settings.keyBindings[action];
    return this.keys.has(code);
  }

  getSpeed() {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  update(dt, physics, weaponSpeedMult = 1.0) {
    this.flashAmount = Math.max(0, this.flashAmount - dt * 0.45);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);

    // Smooth recoil recovery
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 11));
    this.recoilYaw = THREE.MathUtils.lerp(this.recoilYaw, 0, Math.min(1, dt * 11));

    if (!this.isAlive) {
      // Death camera drop
      this.currentEyeHeight = THREE.MathUtils.lerp(this.currentEyeHeight, 0.35, dt * 5);
      this.camera.position.set(this.position.x, this.position.y + this.currentEyeHeight, this.position.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(-0.25, this.yaw, 0.35);
      return;
    }

    const forwardInput = (this.isActionPressed('forward') ? 1 : 0) - (this.isActionPressed('backward') ? 1 : 0);
    const rightInput = (this.isActionPressed('right') ? 1 : 0) - (this.isActionPressed('left') ? 1 : 0);

    this.isCrouching = this.isActionPressed('crouch');
    this.isSprinting = this.isActionPressed('sprint') && forwardInput > 0 && !this.isCrouching && !this.isAiming;

    let targetSpeed = 5.6 * weaponSpeedMult;
    if (this.isCrouching) targetSpeed *= 0.52;
    else if (this.isSprinting) targetSpeed *= 1.38;
    else if (this.isAiming) targetSpeed *= 0.65;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const moveDir = new THREE.Vector3()
      .addScaledVector(forward, forwardInput)
      .addScaledVector(right, rightInput);
    if (moveDir.lengthSq() > 0) moveDir.normalize();

    const accel = this.grounded ? 16.0 : 4.2;
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, moveDir.x * targetSpeed, Math.min(1, dt * accel));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, moveDir.z * targetSpeed, Math.min(1, dt * accel));

    if (this.grounded && this.isActionPressed('jump')) {
      this.velocity.y = 8.4;
      this.grounded = false;
    }

    const height = this.isCrouching ? this.crouchHeight : this.standHeight;
    this.grounded = physics.moveEntity(this.position, this.velocity, this.radius, height, dt);

    // Footsteps & head bob
    const horizSpeed = this.getSpeed();
    if (this.grounded && horizSpeed > 1.2) {
      const bobFreq = this.isSprinting ? 13 : 9.2;
      this.bobTimer += dt * bobFreq;
      this.stepTimer += dt * (this.isSprinting ? 2.85 : 2.1);
      if (this.stepTimer >= 1.0) {
        this.stepTimer = 0;
        if (!this.isCrouching) {
          audio.playFootstep(this.surfaceType, this.isSprinting);
        }
      }
    } else {
      this.bobTimer = 0;
      this.stepTimer = 0.65;
    }

    const targetEye = this.isCrouching ? 1.05 : 1.62;
    this.currentEyeHeight = THREE.MathUtils.lerp(this.currentEyeHeight, targetEye, Math.min(1, dt * 12));

    const bobOffsetY = this.grounded && horizSpeed > 1.2 ? Math.sin(this.bobTimer) * (this.isSprinting ? 0.055 : 0.03) : 0;

    this.camera.position.set(
      this.position.x,
      this.position.y + this.currentEyeHeight + bobOffsetY,
      this.position.z
    );

    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw + this.recoilYaw;
    this.camera.rotation.x = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, this.pitch + this.recoilPitch));
    this.camera.rotation.z = 0;
  }

  getEyePosition() {
    return this.camera.position.clone();
  }

  getLookDirection() {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyQuaternion(this.camera.quaternion);
    return dir.normalize();
  }
}
