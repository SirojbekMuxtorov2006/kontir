import * as THREE from 'three';
import { buildWeaponModel } from '../weapons/WeaponModelBuilder.js';
import { WEAPONS } from '../weapons/WeaponDefinitions.js';

// Articulated Full-Body 3D Tactical Character Model
// Supports TEAM A (Counter-Terrorists) and TEAM B (Terrorists),
// full body hierarchy (head, visor/balaclava, torso, vest, arms, gloves, legs, boots, weapon),
// and smooth procedural animations: idle, walk, run, jump, crouch, shoot, reload, death.

export function createCharacterMesh(team = 'CT', weaponId = 'm4a1') {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const isCT = team === 'CT';

  const uniformMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x26384d : 0x5c503c,
    roughness: 0.82,
    metalness: 0.08
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x19232e : 0x363228,
    roughness: 0.72,
    metalness: 0.15
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x202d3d : 0x454032,
    roughness: 0.85
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0xd9a982 : 0xc7926b,
    roughness: 0.75
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x17181a,
    roughness: 0.65,
    metalness: 0.2
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x1f2226,
    roughness: 0.8
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x1e2c3a : 0x3b2a22,
    roughness: 0.55,
    metalness: 0.25
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x2b6cb0 : 0x1a1a1a,
    roughness: 0.2,
    metalness: 0.85
  });
  const badgeMat = new THREE.MeshBasicMaterial({
    color: isCT ? 0x38bdf8 : 0xf59e0b
  });

  // Pelvis / Hips
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), pantsMat);
  pelvis.position.y = 0.86;
  pelvis.castShadow = true;
  body.add(pelvis);

  // Torso + Tactical Armor Vest
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.94;
  body.add(torsoGroup);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.26), uniformMat);
  torso.position.y = 0.26;
  torso.castShadow = true;
  torsoGroup.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.31), vestMat);
  vest.position.y = 0.27;
  vest.castShadow = true;
  torsoGroup.add(vest);

  // Tactical pouches & team shoulder patch
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.06), bootMat);
  pouch.position.set(0, 0.14, -0.17);
  torsoGroup.add(pouch);

  const patchL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.08), badgeMat);
  patchL.position.set(-0.25, 0.42, 0);
  torsoGroup.add(patchL);
  const patchR = patchL.clone();
  patchR.position.x = 0.25;
  torsoGroup.add(patchR);

  // Head + Helmet / Balaclava + Face details
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.09, 8), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.26, 0.24), isCT ? skinMat : helmetMat);
  head.position.y = 0.19;
  head.castShadow = true;
  headGroup.add(head);

  if (isCT) {
    // Tactical Ballistic Helmet + Goggles
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.27), helmetMat);
    helmet.position.set(0, 0.27, 0.01);
    headGroup.add(helmet);
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.05), visorMat);
    goggles.position.set(0, 0.22, -0.12);
    headGroup.add(goggles);
    // Lower face mask
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.05), bootMat);
    mask.position.set(0, 0.11, -0.11);
    headGroup.add(mask);
  } else {
    // Terrorist Balaclava eye-slit + tactical headband
    const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.03), skinMat);
    eyeSlit.position.set(0, 0.21, -0.115);
    headGroup.add(eyeSlit);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.26), badgeMat);
    band.position.set(0, 0.28, 0);
    headGroup.add(band);
  }

  // Arms (pivoted at shoulders)
  const makeArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.3, 0.45, 0);
    torsoGroup.add(pivot);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.3, 0.14), uniformMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    pivot.add(upper);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.12), uniformMat);
    forearm.position.set(0, -0.38, -0.04);
    forearm.rotation.x = 0.25;
    forearm.castShadow = true;
    pivot.add(forearm);

    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.11), gloveMat);
    glove.position.set(0, -0.52, -0.09);
    pivot.add(glove);

    return pivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs (pivoted at hips)
  const makeLeg = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.12, 0.82, 0);
    body.add(pivot);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.17), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    pivot.add(thigh);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.15), pantsMat);
    shin.position.y = -0.56;
    shin.castShadow = true;
    pivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.24), bootMat);
    boot.position.set(0, -0.75, -0.04);
    boot.castShadow = true;
    pivot.add(boot);

    return pivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Attach 3D weapon to right hand
  const weaponDef = WEAPONS[weaponId] || WEAPONS.ak47;
  const weaponMesh = buildWeaponModel(weaponDef, isCT ? 'tactical_dark' : 'desert_tan', false);
  weaponMesh.position.set(-0.08, -0.48, -0.22);
  weaponMesh.rotation.set(Math.PI / 2 - 0.1, 0, 0);
  weaponMesh.scale.setScalar(0.95);
  rightArm.add(weaponMesh);

  // Default aiming arm pose
  rightArm.rotation.x = 1.25;
  leftArm.rotation.x = 1.15;
  leftArm.rotation.z = -0.35;

  root.userData = {
    body,
    torsoGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponMesh,
    animTime: Math.random() * 10,
    deathProgress: 0
  };

  return root;
}

export function updateCharacterAnimation(mesh, state, dt) {
  const u = mesh.userData;
  if (!u) return;

  if (!state.isAlive) {
    u.deathProgress = Math.min(1, u.deathProgress + dt * 3.5);
    u.body.rotation.x = -u.deathProgress * (Math.PI / 2);
    u.body.position.y = u.deathProgress * 0.12;
    return;
  }

  u.deathProgress = 0;
  u.body.rotation.x = 0;

  const speed = state.speed || 0;
  const isCrouching = Boolean(state.isCrouching);
  const isJumping = Boolean(state.isJumping);
  const isReloading = Boolean(state.isReloading);
  const shootKick = state.shootKick || 0;

  u.body.position.y = THREE.MathUtils.lerp(u.body.position.y, isCrouching ? -0.32 : 0, Math.min(1, dt * 10));

  if (speed > 0.4 && !isJumping) {
    const freq = speed > 4.5 ? 11.5 : 7.5;
    u.animTime += dt * freq;
    const amp = speed > 4.5 ? 0.68 : 0.45;
    u.leftLeg.rotation.x = Math.sin(u.animTime) * amp;
    u.rightLeg.rotation.x = -Math.sin(u.animTime) * amp;
    u.torsoGroup.position.y = 0.94 + Math.abs(Math.cos(u.animTime)) * 0.035;
  } else if (isJumping) {
    u.leftLeg.rotation.x = 0.45;
    u.rightLeg.rotation.x = -0.3;
  } else {
    u.animTime += dt * 2.2;
    u.leftLeg.rotation.x = THREE.MathUtils.lerp(u.leftLeg.rotation.x, 0, dt * 8);
    u.rightLeg.rotation.x = THREE.MathUtils.lerp(u.rightLeg.rotation.x, 0, dt * 8);
    u.torsoGroup.position.y = 0.94 + Math.sin(u.animTime) * 0.012;
  }

  // Arms: aim, shoot recoil, or reload
  if (isReloading) {
    u.rightArm.rotation.x = 0.75 + Math.sin(u.animTime * 4) * 0.15;
    u.leftArm.rotation.x = 0.85 + Math.cos(u.animTime * 4) * 0.25;
  } else {
    u.rightArm.rotation.x = 1.32 + shootKick * 0.35;
    u.leftArm.rotation.x = 1.2 + shootKick * 0.2;
  }
}
