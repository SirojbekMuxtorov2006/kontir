import * as THREE from 'three';
import { textures } from '../core/ProceduralTextures.js';

// All 5 Original Playable 3D Tactical Maps with Three-Lane Competitive Design,
// Bomb Sites A & B, Cover Crates, Tunnels/Passages, Guard Towers, and Day/Night Lighting.

export const MAPS = [
  {
    id: 'desert_strike',
    name: 'DESERT STRIKE',
    subtitle: 'Arid Three-Lane Compound',
    surface: 'sand',
    theme: 'desert',
    description: 'Sun-baked sandstone streets, central mid connector, tunnel flanks, and two fortified bomb sites.'
  },
  {
    id: 'urban_warfare',
    name: 'URBAN WARFARE',
    subtitle: 'Metropolitan Downtown',
    surface: 'concrete',
    theme: 'urban',
    description: 'Modern asphalt avenues, apartment blocks, elevated walkways, and tight street-level chokepoints.'
  },
  {
    id: 'industrial_zone',
    name: 'INDUSTRIAL ZONE',
    subtitle: 'Cargo Depot & Foundry',
    surface: 'metal',
    theme: 'industrial',
    description: 'Stacked shipping containers, heavy factory warehouses, and steel loading bays.'
  },
  {
    id: 'military_base',
    name: 'MILITARY BASE',
    subtitle: 'Fortified Outpost',
    surface: 'concrete',
    theme: 'military',
    description: 'Armored barracks, elevated guard towers, sandbag barricades, and open combat courtyards.'
  },
  {
    id: 'snow_operations',
    name: 'SNOW OPERATIONS',
    subtitle: 'Arctic Research Station',
    surface: 'snow',
    theme: 'snow',
    description: 'Frozen winter outpost with falling snow particles, icy bunkers, and low-visibility flanks.'
  }
];

export class MapBuilder {
  constructor(scene, physics, particles) {
    this.scene = scene;
    this.physics = physics;
    this.particles = particles;
    this.mapGroup = new THREE.Group();
    this.lights = [];
    this.scene.add(this.mapGroup);
  }

  clear() {
    while (this.mapGroup.children.length > 0) {
      this.mapGroup.remove(this.mapGroup.children[0]);
    }
    for (const l of this.lights) this.scene.remove(l);
    this.lights = [];
    this.physics.clear();
  }

  build(mapId, timeOfDay = 'day', shadowQuality = 'high') {
    this.clear();
    const mapMeta = MAPS.find(m => m.id === mapId) || MAPS[0];
    const half = 44; // 88m x 88m playable arena
    const isNight = timeOfDay === 'night';

    // Lighting & Sky
    this._setupLighting(mapMeta.theme, isNight, shadowQuality);

    // Minimap wall rectangles for 2D radar rendering
    const minimapWalls = [];

    const addBlock = (x, y, z, w, h, d, matType, rx = 1, ry = 1, tint = null, addCollider = true) => {
      const mat = textures.getMaterial(matType, rx, ry, tint);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y + h / 2, z);
      mesh.castShadow = shadowQuality !== 'off';
      mesh.receiveShadow = true;
      this.mapGroup.add(mesh);
      if (addCollider) {
        this.physics.addBoxCollider(mesh);
        if (y < 2.2) {
          minimapWalls.push({ x: x - w / 2, z: z - d / 2, w, d });
        }
      }
      return mesh;
    };

    // Ground Floor
    const floorMatType = {
      desert: 'sand',
      urban: 'asphalt',
      industrial: 'concrete',
      military: 'concrete',
      snow: 'snow'
    }[mapMeta.theme] || 'concrete';

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(half * 2 + 8, half * 2 + 8),
      textures.getMaterial(floorMatType, 18, 18)
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.mapGroup.add(floor);

    // Outer Perimeter Walls
    const wallType = {
      desert: 'sandstone',
      urban: 'building_window',
      industrial: 'metal',
      military: 'military',
      snow: 'ice_wall'
    }[mapMeta.theme];

    const wallH = mapMeta.theme === 'urban' ? 14 : 8;
    addBlock(0, 0, -half, half * 2, wallH, 2, wallType, 10, 2);
    addBlock(0, 0, half, half * 2, wallH, 2, wallType, 10, 2);
    addBlock(-half, 0, 0, 2, wallH, half * 2, wallType, 10, 2);
    addBlock(half, 0, 0, 2, wallH, half * 2, wallType, 10, 2);

    // Build Map-Specific Architecture
    if (mapId === 'desert_strike') {
      this._buildDesertStrike(addBlock);
    } else if (mapId === 'urban_warfare') {
      this._buildUrbanWarfare(addBlock);
    } else if (mapId === 'industrial_zone') {
      this._buildIndustrialZone(addBlock);
    } else if (mapId === 'military_base') {
      this._buildMilitaryBase(addBlock);
    } else {
      this._buildSnowOperations(addBlock);
      this.particles.enableSnow(half);
    }

    // Bomb Sites A & B
    const bombSites = [
      { id: 'A', pos: new THREE.Vector3(-25, 0, -18), radius: 5.5 },
      { id: 'B', pos: new THREE.Vector3(25, 0, -16), radius: 5.5 }
    ];

    for (const site of bombSites) {
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(5.5, 5.5),
        textures.getMaterial(site.id === 'A' ? 'bombsite_a' : 'bombsite_b', 1, 1)
      );
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(site.pos.x, 0.03, site.pos.z);
      this.mapGroup.add(decal);

      // Subtle tactical light at bomb sites (brighter at night)
      const siteLight = new THREE.PointLight(site.id === 'A' ? 0xff7744 : 0x44aaff, isNight ? 3.5 : 0.9, 18);
      siteLight.position.set(site.pos.x, 4.5, site.pos.z);
      this.scene.add(siteLight);
      this.lights.push(siteLight);
    }

    // Spawn Points & Waypoints
    const ctSpawns = [
      new THREE.Vector3(-8, 0, -35),
      new THREE.Vector3(-3, 0, -35),
      new THREE.Vector3(2, 0, -35),
      new THREE.Vector3(7, 0, -35),
      new THREE.Vector3(0, 0, -31)
    ];

    const tSpawns = [
      new THREE.Vector3(-8, 0, 35),
      new THREE.Vector3(-3, 0, 35),
      new THREE.Vector3(2, 0, 35),
      new THREE.Vector3(7, 0, 35),
      new THREE.Vector3(0, 0, 31)
    ];

    const waypoints = [
      new THREE.Vector3(-25, 0, -18), // Site A
      new THREE.Vector3(25, 0, -16),  // Site B
      new THREE.Vector3(0, 0, 0),     // Mid
      new THREE.Vector3(-26, 0, 8),   // Left lane
      new THREE.Vector3(26, 0, 8),    // Right lane
      new THREE.Vector3(-12, 0, -8),  // Mid-A connector
      new THREE.Vector3(12, 0, -8),   // Mid-B connector
      new THREE.Vector3(0, 0, 18),    // T Mid
      new THREE.Vector3(0, 0, -20),   // CT Mid
      new THREE.Vector3(-32, 0, 24),  // Left T flank
      new THREE.Vector3(32, 0, 24)    // Right T flank
    ];

    return {
      meta: mapMeta,
      bounds: half,
      ctSpawns,
      tSpawns,
      bombSites,
      waypoints,
      minimapWalls
    };
  }

  _buildDesertStrike(addBlock) {
    // Central sandstone buildings forming 3 lanes (A Long, Mid, B Tunnel)
    addBlock(-12, 0, 4, 12, 6, 16, 'sandstone', 3, 2);
    addBlock(12, 0, 4, 12, 6, 16, 'sandstone', 3, 2);
    // Arch/bridge over Mid
    addBlock(0, 4.4, 4, 12, 1.8, 5, 'sandstone', 2, 1, null, true);

    // B-Tunnel enclosed roof & walls on right side
    addBlock(32, 0, 12, 2, 4.8, 16, 'sandstone', 3, 1);
    addBlock(26, 4.4, 12, 14, 0.8, 14, 'sandstone', 2, 2, null, true);

    // Site A sandstone buildings & crates
    addBlock(-34, 0, -10, 10, 6.5, 10, 'sandstone', 2, 2);
    addBlock(-22, 0, -15, 2.2, 2.2, 2.2, 'crate', 1, 1);
    addBlock(-22, 0, -12.6, 1.8, 1.4, 1.8, 'crate', 1, 1);
    addBlock(-28, 0, -23, 2.4, 2.4, 2.4, 'crate', 1, 1);

    // Site B cover & low walls
    addBlock(20, 0, -18, 2.2, 2.2, 2.2, 'crate', 1, 1);
    addBlock(28, 0, -22, 6, 2.2, 1.4, 'sandstone', 2, 1);
    addBlock(34, 0, -10, 8, 6, 10, 'sandstone', 2, 2);

    // Mid & spawn tactical cover
    addBlock(0, 0, -14, 5, 2.2, 1.5, 'sandstone', 2, 1);
    addBlock(-14, 0, 24, 6, 2.6, 2, 'sandstone', 2, 1);
    addBlock(14, 0, 24, 6, 2.6, 2, 'sandstone', 2, 1);
    addBlock(0, 0, 22, 2.2, 1.8, 2.2, 'crate', 1, 1);
    addBlock(-15, 0, -26, 2.2, 2.0, 2.2, 'crate', 1, 1);
    addBlock(15, 0, -26, 2.2, 2.0, 2.2, 'crate', 1, 1);
  }

  _buildUrbanWarfare(addBlock) {
    // Tall city apartment buildings
    addBlock(-13, 0, 6, 11, 11, 14, 'building_window', 2, 3, '#525b66');
    addBlock(13, 0, 6, 11, 12, 14, 'building_window', 2, 3, '#5c5450');
    addBlock(-33, 0, -4, 9, 10, 12, 'brick', 2, 3);
    addBlock(33, 0, -4, 9, 10, 12, 'brick', 2, 3);

    // Underground / covered metro passage roof in mid
    addBlock(0, 4.2, 6, 15, 1.0, 10, 'concrete', 3, 2);

    // Street concrete barriers & vehicles/crates
    addBlock(0, 0, -10, 7, 1.5, 1.2, 'concrete', 2, 1);
    addBlock(-24, 0, -14, 4.5, 1.8, 2.2, 'metal', 1, 1, '#3b526b');
    addBlock(24, 0, -12, 4.5, 1.8, 2.2, 'metal', 1, 1, '#6b3b3b');
    addBlock(-16, 0, -24, 6, 1.4, 1.2, 'concrete', 2, 1);
    addBlock(16, 0, -24, 6, 1.4, 1.2, 'concrete', 2, 1);
    addBlock(0, 0, 22, 5.5, 1.6, 2.4, 'metal', 1, 1, '#445544');
    addBlock(-26, 0, 18, 2.4, 2.2, 2.4, 'crate', 1, 1);
    addBlock(26, 0, 18, 2.4, 2.2, 2.4, 'crate', 1, 1);
  }

  _buildIndustrialZone(addBlock) {
    // Shipping containers (blue, red, green, orange)
    addBlock(-14, 0, 4, 4, 3.2, 11, 'metal', 2, 1, '#2d537a');
    addBlock(-14, 3.2, 4, 4, 3.2, 11, 'metal', 2, 1, '#8a352d');
    addBlock(14, 0, 4, 4, 3.2, 11, 'metal', 2, 1, '#2f6e49');
    addBlock(14, 3.2, 4, 4, 3.2, 11, 'metal', 2, 1, '#9c6827');

    // Warehouse structures
    addBlock(-32, 0, 8, 10, 7, 14, 'metal', 3, 2, '#4a525a');
    addBlock(32, 0, 8, 10, 7, 14, 'metal', 3, 2, '#4a525a');

    // Site A & B containers & crates
    addBlock(-25, 0, -12, 9, 3.2, 3.6, 'metal', 2, 1, '#8a352d');
    addBlock(25, 0, -10, 9, 3.2, 3.6, 'metal', 2, 1, '#2d537a');
    addBlock(0, 0, -8, 3.6, 3.0, 8, 'metal', 2, 1, '#9c6827');

    // Cargo crates
    addBlock(-8, 0, -24, 2.4, 2.4, 2.4, 'crate', 1, 1);
    addBlock(8, 0, -24, 2.4, 2.4, 2.4, 'crate', 1, 1);
    addBlock(0, 0, 20, 3.2, 2.2, 3.2, 'crate', 1, 1);
    addBlock(-20, 0, 24, 3.0, 2.4, 3.0, 'crate', 1, 1);
    addBlock(20, 0, 24, 3.0, 2.4, 3.0, 'crate', 1, 1);
  }

  _buildMilitaryBase(addBlock) {
    // Barracks buildings
    addBlock(-15, 0, 6, 12, 5.5, 14, 'military', 3, 1);
    addBlock(15, 0, 6, 12, 5.5, 14, 'military', 3, 1);

    // Guard towers (elevated platforms + stairs)
    const buildTower = (tx, tz) => {
      addBlock(tx, 0, tz, 5.5, 3.2, 5.5, 'concrete', 2, 1);
      addBlock(tx, 3.2, tz - 2.4, 5.5, 1.1, 0.4, 'military', 2, 1);
      addBlock(tx, 3.2, tz + 2.4, 5.5, 1.1, 0.4, 'military', 2, 1);
      // Steppable stairs
      for (let s = 0; s < 6; s++) {
        addBlock(tx + 3.4 + s * 0.7, 0, tz, 0.8, 3.2 - s * 0.48, 2.2, 'concrete', 1, 1);
      }
    };
    buildTower(-33, -24);
    buildTower(28, 20);

    // Concrete blast walls & tactical cover
    addBlock(0, 0, -10, 8, 2.2, 1.6, 'military', 2, 1);
    addBlock(-24, 0, -13, 6, 2.0, 1.4, 'military', 2, 1);
    addBlock(24, 0, -11, 6, 2.0, 1.4, 'military', 2, 1);
    addBlock(0, 0, 18, 6, 2.0, 1.6, 'military', 2, 1);
    addBlock(-12, 0, -25, 2.4, 2.2, 2.4, 'crate', 1, 1);
    addBlock(12, 0, -25, 2.4, 2.2, 2.4, 'crate', 1, 1);
  }

  _buildSnowOperations(addBlock) {
    // Arctic research bunkers & frozen walls
    addBlock(-13, 0, 5, 11, 6, 15, 'ice_wall', 3, 2);
    addBlock(13, 0, 5, 11, 6, 15, 'ice_wall', 3, 2);
    addBlock(-33, 0, -6, 9, 6.5, 12, 'ice_wall', 2, 2);
    addBlock(33, 0, -6, 9, 6.5, 12, 'ice_wall', 2, 2);

    // Covered snow tunnel roof
    addBlock(0, 4.5, 5, 15, 1.0, 7, 'ice_wall', 3, 1);

    // Supply crates & ice barricades
    addBlock(0, 0, -12, 6, 2.0, 1.6, 'ice_wall', 2, 1);
    addBlock(-24, 0, -14, 2.4, 2.2, 2.4, 'crate', 1, 1);
    addBlock(-21, 0, -14, 2.0, 1.5, 2.0, 'crate', 1, 1);
    addBlock(24, 0, -13, 2.4, 2.2, 2.4, 'crate', 1, 1);
    addBlock(27, 0, -20, 5.5, 2.0, 1.5, 'ice_wall', 2, 1);
    addBlock(0, 0, 21, 3.0, 2.2, 3.0, 'crate', 1, 1);
    addBlock(-16, 0, 23, 5, 2.0, 1.5, 'ice_wall', 2, 1);
    addBlock(16, 0, 23, 5, 2.0, 1.5, 'ice_wall', 2, 1);
  }

  _setupLighting(theme, isNight, shadowQuality) {
    const skyColors = {
      desert: isNight ? 0x0c1324 : 0xc9dff0,
      urban: isNight ? 0x0a0e18 : 0x9bb5cc,
      industrial: isNight ? 0x0d1117 : 0x8ea0ad,
      military: isNight ? 0x0c1414 : 0xa5bac7,
      snow: isNight ? 0x0b1626 : 0xc7d9e8
    };
    const sky = skyColors[theme] || 0x9bb5cc;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.FogExp2(sky, isNight ? 0.017 : (theme === 'snow' ? 0.014 : 0.0085));

    const hemi = new THREE.HemisphereLight(
      isNight ? 0x3b5882 : 0xddeeff,
      isNight ? 0x111520 : 0x5c5346,
      isNight ? 0.55 : 0.95
    );
    this.scene.add(hemi);
    this.lights.push(hemi);

    const sun = new THREE.DirectionalLight(
      isNight ? 0x88b4ff : (theme === 'desert' ? 0xfff0d4 : 0xffffff),
      isNight ? 0.7 : 1.55
    );
    sun.position.set(35, 58, 28);
    if (shadowQuality !== 'off') {
      sun.castShadow = true;
      const mapSize = shadowQuality === 'low' ? 512 : shadowQuality === 'medium' ? 1024 : 2048;
      sun.shadow.mapSize.set(mapSize, mapSize);
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 140;
      const d = 52;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
    }
    this.scene.add(sun);
    this.lights.push(sun);
  }
}
