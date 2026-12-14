import * as THREE from 'three';

// Lightweight AABB Physics & Collision Engine for smooth 60 FPS tactical FPS movement,
// sliding wall collisions, jumping/stepping on crates, and fast line-of-sight raycasting.

export class PhysicsWorld {
  constructor() {
    this.colliders = []; // Array of THREE.Box3
    this.meshes = [];    // Static world meshes for raycasting
  }

  clear() {
    this.colliders = [];
    this.meshes = [];
  }

  addBoxCollider(mesh, box3 = null) {
    const box = box3 || new THREE.Box3().setFromObject(mesh);
    this.colliders.push(box);
    if (mesh) this.meshes.push(mesh);
  }

  // Resolve cylinder/AABB entity movement with smooth X/Z wall sliding and Y floor/ceiling resolution
  moveEntity(pos, vel, radius, height, dt) {
    const gravity = 24.0;
    vel.y -= gravity * dt;

    // Move X
    pos.x += vel.x * dt;
    this._resolveAxis(pos, radius, height, 'x', vel);

    // Move Z
    pos.z += vel.z * dt;
    this._resolveAxis(pos, radius, height, 'z', vel);

    // Move Y
    pos.y += vel.y * dt;
    let grounded = false;

    if (pos.y <= 0) {
      pos.y = 0;
      vel.y = 0;
      grounded = true;
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      if (
        pos.x + radius > b.min.x && pos.x - radius < b.max.x &&
        pos.z + radius > b.min.z && pos.z - radius < b.max.z
      ) {
        if (pos.y < b.max.y && pos.y + height > b.min.y) {
          if (vel.y <= 0 && pos.y >= b.max.y - 0.65) {
            pos.y = b.max.y;
            vel.y = 0;
            grounded = true;
          } else if (vel.y > 0 && pos.y + height <= b.min.y + 0.5) {
            pos.y = b.min.y - height;
            vel.y = 0;
          }
        }
      }
    }

    return grounded;
  }

  _resolveAxis(pos, radius, height, axis, vel) {
    const stepHeight = 0.52;
    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      if (pos.y + height <= b.min.y + 0.05 || pos.y >= b.max.y - 0.05) continue;

      if (
        pos.x + radius > b.min.x && pos.x - radius < b.max.x &&
        pos.z + radius > b.min.z && pos.z - radius < b.max.z
      ) {
        // Auto-step low ledges/stairs
        if (b.max.y - pos.y <= stepHeight && b.max.y > pos.y) {
          pos.y = b.max.y;
          continue;
        }
        if (axis === 'x') {
          if (vel.x > 0) pos.x = b.min.x - radius;
          else if (vel.x < 0) pos.x = b.max.x + radius;
          vel.x = 0;
        } else {
          if (vel.z > 0) pos.z = b.min.z - radius;
          else if (vel.z < 0) pos.z = b.max.z + radius;
          vel.z = 0;
        }
      }
    }
  }

  hasLineOfSight(from, to) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const dist = dir.length();
    if (dist < 0.01) return true;
    dir.normalize();
    const ray = new THREE.Ray(from, dir);
    const hitPoint = new THREE.Vector3();
    for (let i = 0; i < this.colliders.length; i++) {
      const hit = ray.intersectBox(this.colliders[i], hitPoint);
      if (hit && hit.distanceTo(from) < dist - 0.15) {
        return false;
      }
    }
    return true;
  }

  raycastWorld(origin, dir, maxDist = 200) {
    const ray = new THREE.Ray(origin, dir);
    const hitPoint = new THREE.Vector3();
    let bestDist = maxDist;
    let bestPoint = null;
    let bestNormal = new THREE.Vector3(0, 1, 0);

    // Check floor plane y = 0
    if (dir.y < -0.0001) {
      const t = -origin.y / dir.y;
      if (t > 0 && t < bestDist) {
        bestDist = t;
        bestPoint = origin.clone().addScaledVector(dir, t);
        bestNormal.set(0, 1, 0);
      }
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      const hit = ray.intersectBox(b, hitPoint);
      if (hit) {
        const d = hit.distanceTo(origin);
        if (d < bestDist) {
          bestDist = d;
          bestPoint = hit.clone();
          // Approximate face normal
          const eps = 0.02;
          if (Math.abs(hit.x - b.min.x) < eps) bestNormal.set(-1, 0, 0);
          else if (Math.abs(hit.x - b.max.x) < eps) bestNormal.set(1, 0, 0);
          else if (Math.abs(hit.y - b.min.y) < eps) bestNormal.set(0, -1, 0);
          else if (Math.abs(hit.y - b.max.y) < eps) bestNormal.set(0, 1, 0);
          else if (Math.abs(hit.z - b.min.z) < eps) bestNormal.set(0, 0, -1);
          else bestNormal.set(0, 0, 1);
        }
      }
    }

    if (!bestPoint) return null;
    return { point: bestPoint, distance: bestDist, normal: bestNormal };
  }
}
