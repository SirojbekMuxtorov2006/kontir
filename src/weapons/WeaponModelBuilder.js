import * as THREE from 'three';
import { WEAPON_SKINS } from './WeaponDefinitions.js';

// Procedural High-Detail 3D Weapon Model Builder
// Creates distinct, recognizable tactical 3D weapon geometries with PBR materials,
// muzzle attachment points, rails, sights, magazines, scopes, and tactical gloves.

export function buildWeaponModel(weaponDef, skinId = 'tactical_dark', includeHands = true) {
  const skin = WEAPON_SKINS[skinId] || WEAPON_SKINS.tactical_dark;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: skin.primary,
    metalness: skin.metalness,
    roughness: skin.roughness
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.accent,
    metalness: 0.7,
    roughness: 0.35
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d22,
    metalness: 0.85,
    roughness: 0.28
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: skin.wood,
    metalness: 0.1,
    roughness: 0.72
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x33aaff,
    metalness: 0.9,
    roughness: 0.1,
    emissive: 0x0a2540
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x24282e,
    roughness: 0.88,
    metalness: 0.05
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x2c3947,
    roughness: 0.85
  });

  const addBox = (w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
  };

  const addCyl = (rt, rb, len, x, y, z, mat, rx = Math.PI / 2, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, 10), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
  };

  let muzzleZ = -0.5;
  const t = weaponDef.modelType;

  if (t.startsWith('pistol_')) {
    // Slide & frame
    const slideLen = t === 'pistol_deagle' ? 0.32 : 0.25;
    addBox(0.042, 0.048, slideLen, 0, 0.03, -0.06, bodyMat);
    addBox(0.036, 0.03, slideLen * 0.85, 0, -0.005, -0.04, accentMat);
    // Grip
    addBox(0.036, 0.13, 0.055, 0, -0.065, 0.04, darkMetalMat, 0.22);
    // Iron sights
    addBox(0.012, 0.012, 0.014, 0, 0.058, 0.05, darkMetalMat);
    addBox(0.008, 0.012, 0.01, 0, 0.058, -0.06 - slideLen / 2 + 0.015, accentMat);
    // Barrel
    addCyl(0.01, 0.01, 0.08, 0, 0.03, -0.06 - slideLen / 2 - 0.02, darkMetalMat);
    muzzleZ = -0.06 - slideLen / 2 - 0.06;

    if (t === 'pistol_usp') {
      // Suppressor
      addCyl(0.018, 0.018, 0.19, 0, 0.03, muzzleZ - 0.08, darkMetalMat);
      muzzleZ -= 0.18;
    } else if (t === 'pistol_revolver') {
      // Revolving cylinder
      addCyl(0.026, 0.026, 0.06, 0, 0.025, -0.02, darkMetalMat);
      addCyl(0.011, 0.011, 0.2, 0, 0.038, -0.15, bodyMat);
      muzzleZ = -0.26;
    }
  } else if (t === 'rifle_ak') {
    // Receiver
    addBox(0.052, 0.072, 0.32, 0, 0.01, -0.02, bodyMat);
    // Wooden stock
    addBox(0.044, 0.085, 0.24, 0, -0.015, 0.24, woodMat, -0.08);
    // Wooden handguard
    addBox(0.048, 0.058, 0.22, 0, 0.012, -0.27, woodMat);
    // Gas tube & barrel
    addCyl(0.012, 0.012, 0.42, 0, 0.02, -0.45, darkMetalMat);
    addCyl(0.01, 0.01, 0.2, 0, 0.045, -0.27, darkMetalMat);
    // Curved banana magazine
    addBox(0.034, 0.16, 0.062, 0, -0.10, -0.08, accentMat, -0.28);
    // Pistol grip
    addBox(0.036, 0.11, 0.048, 0, -0.075, 0.09, woodMat, 0.28);
    // Front sight post
    addBox(0.012, 0.045, 0.015, 0, 0.045, -0.61, darkMetalMat);
    muzzleZ = -0.68;
  } else if (t === 'rifle_m4' || t === 'rifle_sg') {
    // Upper/lower receiver
    addBox(0.054, 0.075, 0.3, 0, 0.01, -0.02, bodyMat);
    // Collapsible stock
    addBox(0.042, 0.09, 0.22, 0, 0.0, 0.23, accentMat);
    // Rail handguard
    addBox(0.05, 0.06, 0.26, 0, 0.015, -0.29, accentMat);
    // Barrel & flash hider
    addCyl(0.012, 0.012, 0.38, 0, 0.018, -0.48, darkMetalMat);
    addCyl(0.017, 0.015, 0.06, 0, 0.018, -0.66, darkMetalMat);
    // Magazine
    addBox(0.032, 0.16, 0.06, 0, -0.10, -0.09, darkMetalMat, -0.12);
    // Grip
    addBox(0.035, 0.11, 0.048, 0, -0.075, 0.07, darkMetalMat, 0.25);
    // Top rail & holographic/ACOG optic
    addBox(0.024, 0.014, 0.38, 0, 0.052, -0.08, darkMetalMat);
    if (t === 'rifle_sg') {
      addCyl(0.022, 0.02, 0.16, 0, 0.08, -0.03, darkMetalMat);
      addCyl(0.018, 0.018, 0.01, 0, 0.08, -0.11, lensMat);
    } else {
      addBox(0.032, 0.036, 0.08, 0, 0.075, -0.02, darkMetalMat);
    }
    muzzleZ = -0.7;
  } else if (t === 'rifle_aug') {
    // Bullpup body
    addBox(0.058, 0.095, 0.56, 0, 0.005, 0.0, bodyMat);
    // Rear magazine (bullpup)
    addBox(0.034, 0.14, 0.06, 0, -0.09, 0.18, darkMetalMat, -0.08);
    // Forward grip
    addBox(0.032, 0.1, 0.036, 0, -0.075, -0.22, darkMetalMat, -0.15);
    // Pistol grip
    addBox(0.036, 0.1, 0.048, 0, -0.075, -0.02, accentMat, 0.2);
    // Barrel
    addCyl(0.012, 0.012, 0.28, 0, 0.02, -0.4, darkMetalMat);
    // Integrated scope
    addCyl(0.02, 0.02, 0.2, 0, 0.085, -0.08, darkMetalMat);
    addCyl(0.016, 0.016, 0.01, 0, 0.085, -0.18, lensMat);
    muzzleZ = -0.56;
  } else if (t === 'sniper_awp' || t === 'sniper_scout') {
    const isAwp = t === 'sniper_awp';
    // Chassis & thumbhole stock
    addBox(0.056, 0.08, 0.52, 0, 0.0, 0.02, bodyMat);
    addBox(0.048, 0.095, 0.24, 0, -0.01, 0.32, bodyMat);
    // Heavy free-floating barrel
    addCyl(isAwp ? 0.018 : 0.013, isAwp ? 0.016 : 0.012, 0.62, 0, 0.025, -0.52, darkMetalMat);
    // Muzzle brake
    if (isAwp) addBox(0.038, 0.034, 0.08, 0, 0.025, -0.84, darkMetalMat);
    // Long sniper scope
    addCyl(0.026, 0.02, 0.34, 0, 0.09, -0.08, darkMetalMat);
    addCyl(0.023, 0.023, 0.012, 0, 0.09, -0.25, lensMat);
    // Scope mounts
    addBox(0.022, 0.035, 0.022, 0, 0.055, -0.02, accentMat);
    addBox(0.022, 0.035, 0.022, 0, 0.055, -0.15, accentMat);
    // Box mag
    addBox(0.036, 0.1, 0.08, 0, -0.075, -0.04, darkMetalMat);
    muzzleZ = isAwp ? -0.9 : -0.82;
  } else if (t === 'shotgun') {
    // Receiver
    addBox(0.056, 0.075, 0.3, 0, 0.01, 0.0, bodyMat);
    // Stock
    addBox(0.046, 0.09, 0.26, 0, -0.02, 0.25, woodMat, -0.14);
    // Barrel + underbarrel tube
    addCyl(0.017, 0.017, 0.54, 0, 0.03, -0.4, darkMetalMat);
    addCyl(0.015, 0.015, 0.48, 0, -0.005, -0.37, accentMat);
    // Pump forend
    addBox(0.054, 0.056, 0.19, 0, -0.005, -0.34, woodMat);
    muzzleZ = -0.68;
  } else if (t === 'smg') {
    // Compact receiver
    addBox(0.05, 0.075, 0.32, 0, 0.015, -0.06, bodyMat);
    // Wire stock
    addBox(0.04, 0.06, 0.16, 0, 0.01, 0.17, accentMat);
    // Short barrel
    addCyl(0.012, 0.012, 0.14, 0, 0.02, -0.28, darkMetalMat);
    // Stick mag
    addBox(0.028, 0.17, 0.04, 0, -0.10, -0.08, darkMetalMat, -0.05);
    // Foregrip
    addBox(0.028, 0.08, 0.03, 0, -0.06, -0.2, darkMetalMat);
    // Red dot sight
    addBox(0.03, 0.032, 0.06, 0, 0.07, -0.05, darkMetalMat);
    muzzleZ = -0.36;
  } else if (t === 'lmg') {
    // Heavy receiver
    addBox(0.085, 0.095, 0.42, 0, 0.02, -0.02, bodyMat);
    // Box ammo drum
    addBox(0.11, 0.13, 0.12, -0.03, -0.085, -0.08, accentMat);
    // Shrouded barrel
    addBox(0.068, 0.068, 0.28, 0, 0.025, -0.36, accentMat);
    addCyl(0.017, 0.017, 0.38, 0, 0.025, -0.58, darkMetalMat);
    // Stock & carry handle
    addBox(0.055, 0.1, 0.24, 0, 0.0, 0.28, darkMetalMat);
    addBox(0.03, 0.022, 0.18, 0, 0.09, -0.12, darkMetalMat);
    muzzleZ = -0.78;
  } else if (t === 'knife') {
    // Tactical curved blade + handle
    addBox(0.028, 0.042, 0.13, 0, -0.02, 0.04, darkMetalMat, 0.2);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xcfd6de, metalness: 0.92, roughness: 0.18 });
    addBox(0.008, 0.036, 0.22, 0, 0.0, -0.12, bladeMat, 0.08);
    addBox(0.008, 0.024, 0.09, 0, -0.015, -0.24, bladeMat, 0.38);
    muzzleZ = -0.3;
  } else if (t.startsWith('grenade_')) {
    const colorMap = {
      grenade_he: 0x3b4f34,
      grenade_smoke: 0x6c757d,
      grenade_flash: 0x2b3e58,
      grenade_molotov: 0xa64b2a
    };
    const gMat = new THREE.MeshStandardMaterial({ color: colorMap[t] || 0x444444, roughness: 0.5, metalness: 0.4 });
    if (t === 'grenade_he') {
      const sph = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), gMat);
      group.add(sph);
    } else {
      addCyl(0.04, 0.042, 0.14, 0, 0, 0, gMat, 0);
    }
    addBox(0.025, 0.035, 0.025, 0, 0.075, 0, darkMetalMat);
    if (t === 'grenade_molotov') {
      addBox(0.02, 0.07, 0.02, 0, 0.11, 0, new THREE.MeshBasicMaterial({ color: 0xff8822 }));
    }
    muzzleZ = -0.15;
  }

  // Tactical first-person gloved hands & sleeves
  if (includeHands) {
    // Right hand on grip
    addBox(0.068, 0.07, 0.085, 0.01, -0.075, 0.07, gloveMat);
    addBox(0.078, 0.078, 0.28, 0.06, -0.14, 0.24, sleeveMat, 0.25, -0.2);

    // Left support hand (for rifles/snipers/shotgun/smg/lmg)
    if (weaponDef.slot === 1) {
      addBox(0.068, 0.065, 0.09, -0.015, -0.035, -0.24, gloveMat);
      addBox(0.078, 0.078, 0.34, -0.13, -0.14, -0.04, sleeveMat, 0.22, 0.42);
    }
  }

  // Muzzle flash anchor
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.025, muzzleZ);
  group.add(muzzle);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffdd77,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const flashMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), flashMat);
  flashMesh.scale.set(1.2, 1.2, 2.2);
  flashMesh.visible = false;
  muzzle.add(flashMesh);

  const flashLight = new THREE.PointLight(0xffbb55, 0, 9);
  muzzle.add(flashLight);

  group.userData = { muzzle, flashMesh, flashLight };
  return group;
}
