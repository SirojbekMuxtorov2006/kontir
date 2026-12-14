import * as THREE from 'three';
import { storage } from './Storage.js';
import { ParticleSystem } from './ParticleSystem.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { PlayerController } from '../player/PlayerController.js';
import { WeaponSystem } from '../weapons/WeaponSystem.js';
import { MapBuilder } from '../maps/MapBuilder.js';
import { TacticalBot } from '../ai/BotAI.js';
import { createCharacterMesh, updateCharacterAnimation } from '../enemies/CharacterModel.js';
import { buildWeaponModel } from '../weapons/WeaponModelBuilder.js';
import { WEAPONS } from '../weapons/WeaponDefinitions.js';
import { GAME_MODES, PROGRESSION_STAGES } from '../gameModes/GameModeDefinitions.js';
import { audio } from '../audio/AudioManager.js';

const BOT_NAMES_CT = ['Viper', 'Aegis', 'Ghost', 'Striker', 'Nomad', 'Falcon', 'Sentinel', 'Warden'];
const BOT_NAMES_T  = ['Reaper', 'Jackal', 'Cobra', 'Phantom', 'Scorpion', 'Havoc', 'Banshee', 'Kodiak'];
const BOT_WEAPONS_CT = ['m4a1', 'aug', 'smg', 'usp', 'shotgun', 'awp'];
const BOT_WEAPONS_T  = ['ak47', 'sg553', 'smg', 'deagle', 'shotgun', 'scout'];

export class GameEngine {
  constructor(canvas, uiCallbacks) {
    this.canvas = canvas;
    this.ui = uiCallbacks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    // Gameplay Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 320);
    this.scene.add(this.camera);

    // Main Menu 3D Showcase Scene (Animated Character + Weapon Display + Cinematic Camera)
    this.menuScene = new THREE.Scene();
    this.menuCamera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
    this._setupMenuShowcase();

    this.physics = new PhysicsWorld();
    this.particles = new ParticleSystem(this.scene);
    this.mapBuilder = new MapBuilder(this.scene, this.physics, this.particles);
    this.player = new PlayerController(this.camera, canvas);
    this.weapons = new WeaponSystem(this.scene, this.camera, this.particles);

    this.state = 'menu'; // 'menu', 'playing', 'paused', 'match_over'
    this.bots = [];
    this.mapData = null;

    // Match & Round State
    this.matchConfig = null;
    this.ctScore = 0;
    this.tScore = 0;
    this.roundNumber = 1;
    this.roundTimer = 90;
    this.roundEndCooldown = 0;
    this.waveNumber = 1;
    this.playerRespawnTimer = 0;

    // Bomb State
    this.bomb = {
      enabled: false,
      planted: false,
      site: null,
      position: new THREE.Vector3(),
      timer: 35,
      beepTimer: 0,
      plantProgress: 0,
      defuseProgress: 0,
      mesh: null
    };

    // Performance & FPS tracking
    this.clock = new THREE.Clock();
    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.currentFps = 60;
    this.hudTimer = 0;
    this.hitmarkerTimer = 0;
    this.hitmarkerHead = false;

    this.applyGraphicsSettings();
    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('keydown', (e) => this._onKeyDown(e));

    this._animate();
  }

  _setupMenuShowcase() {
    this.menuScene.background = new THREE.Color(0x0b0f17);
    this.menuScene.fog = new THREE.FogExp2(0x0b0f17, 0.065);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(6, 6.5, 0.3, 32),
      new THREE.MeshStandardMaterial({ color: 0x161d29, metalness: 0.65, roughness: 0.35 })
    );
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    this.menuScene.add(floor);

    // Neon tactical ring on pedestal
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.22, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    this.menuScene.add(ring);

    // Dramatic rim lighting
    const keyLight = new THREE.SpotLight(0xfff1dc, 28, 25, Math.PI / 4, 0.4);
    keyLight.position.set(3.5, 5.5, 4.5);
    keyLight.castShadow = true;
    this.menuScene.add(keyLight);

    const rimBlue = new THREE.PointLight(0x38bdf8, 12, 14);
    rimBlue.position.set(-3.5, 2.8, -2.5);
    this.menuScene.add(rimBlue);

    const rimAmber = new THREE.PointLight(0xf59e0b, 10, 14);
    rimAmber.position.set(3.0, 1.5, -2.5);
    this.menuScene.add(rimAmber);

    const amb = new THREE.AmbientLight(0x334155, 0.8);
    this.menuScene.add(amb);

    // Animated 3D Operator Character
    this.menuOperator = createCharacterMesh('CT', storage.profile.equippedPrimary || 'ak47');
    this.menuOperator.position.set(0.75, 0, 0);
    this.menuOperator.rotation.y = -0.45;
    this.menuScene.add(this.menuOperator);

    // Floating 3D Weapon Showcase on left
    this.menuWeaponGroup = new THREE.Group();
    this.menuWeaponGroup.position.set(-0.95, 1.15, 0.9);
    this.menuScene.add(this.menuWeaponGroup);
    this.refreshMenuShowcaseWeapon();

    this.menuCamera.position.set(0, 1.65, 4.4);
    this.menuCamera.lookAt(0, 1.1, 0);
  }

  refreshMenuShowcaseWeapon(weaponId = null, skinId = null) {
    while (this.menuWeaponGroup.children.length > 0) {
      this.menuWeaponGroup.remove(this.menuWeaponGroup.children[0]);
    }
    const wId = weaponId || storage.profile.equippedPrimary || 'ak47';
    const sId = skinId || storage.profile.selectedSkin || 'tactical_dark';
    const def = WEAPONS[wId] || WEAPONS.ak47;
    const model = buildWeaponModel(def, sId, false);
    model.scale.setScalar(1.55);
    this.menuWeaponGroup.add(model);
  }

  applyGraphicsSettings() {
    const s = storage.settings;
    const dpr = Math.min(window.devicePixelRatio || 1, s.graphicsQuality === 'low' ? 1 : 2) * (s.resolutionScale || 1);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = s.shadowQuality !== 'off';
    this.camera.fov = s.fov || 75;
    this.camera.updateProjectionMatrix();
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.menuCamera.aspect = w / h;
    this.menuCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _onKeyDown(e) {
    if (this.state !== 'playing') return;
    const kb = storage.settings.keyBindings;

    if (e.code === kb.slot1) this.weapons.equipSlot(1);
    else if (e.code === kb.slot2) this.weapons.equipSlot(2);
    else if (e.code === kb.slot3) this.weapons.equipSlot(3);
    else if (e.code === kb.slot4) this.weapons.equipSlot(4);
    else if (e.code === kb.reload) this.weapons.startReload();
    else if (e.code === kb.grenade) this.weapons.throwGrenade(this.player);
    else if (e.code === kb.buyMenu) {
      this.ui.toggleBuyMenu();
    } else if (e.code === 'Escape') {
      this.pauseGame();
    }
  }

  startMatch({ modeId = 'competitive', mapId = 'desert_strike', difficulty = 'normal', team = 'CT', stageNumber = null }) {
    audio.stopMenuMusic();
    audio.init();

    const baseMode = GAME_MODES[modeId] || GAME_MODES.competitive;
    const stageDef = stageNumber ? PROGRESSION_STAGES.find(s => s.stage === stageNumber) : null;

    this.matchConfig = {
      ...baseMode,
      mapId: stageDef ? stageDef.mapId : mapId,
      difficulty: stageDef ? stageDef.difficulty : difficulty,
      playerTeam: team,
      stageDef,
      killLimit: stageDef?.killLimit || baseMode.killLimit || 25,
      roundsToWin: stageDef?.roundsToWin || baseMode.roundsToWin || 6
    };

    this.ctScore = 0;
    this.tScore = 0;
    this.roundNumber = 1;
    this.waveNumber = 1;
    this.player.team = team;
    this.player.kills = 0;
    this.player.deaths = 0;
    this.player.headshots = 0;
    this.player.score = 0;
    this.player.money = 3200;

    // Build 3D Map
    this.particles.clear();
    this.weapons.clearGrenades();
    this.mapData = this.mapBuilder.build(
      this.matchConfig.mapId,
      storage.settings.timeOfDay || 'day',
      storage.settings.shadowQuality || 'high'
    );
    this.player.surfaceType = this.mapData.meta.surface;

    this.state = 'playing';
    this._startRound();
    this.player.requestPointerLock();
  }

  _clearBots() {
    for (const b of this.bots) this.scene.remove(b.mesh);
    this.bots = [];
  }

  _clearBombMesh() {
    if (this.bomb.mesh) {
      this.scene.remove(this.bomb.mesh);
      this.bomb.mesh = null;
    }
  }

  _startRound() {
    this._clearBots();
    this._clearBombMesh();
    this.weapons.clearGrenades();

    this.roundTimer = this.matchConfig.roundTime;
    this.roundEndCooldown = 0;
    this.playerRespawnTimer = 0;

    this.bomb.enabled = Boolean(this.matchConfig.bombEnabled);
    this.bomb.planted = false;
    this.bomb.site = null;
    this.bomb.timer = 35;
    this.bomb.plantProgress = 0;
    this.bomb.defuseProgress = 0;

    // Spawn Player
    const spawns = this.player.team === 'CT' ? this.mapData.ctSpawns : this.mapData.tSpawns;
    const pSpawn = spawns[0].clone();
    const pYaw = this.player.team === 'CT' ? Math.PI : 0;
    this.player.spawn(pSpawn, pYaw);
    this.weapons.resetLoadout();

    // Spawn Bots according to Game Mode
    if (this.matchConfig.aimTraining) {
      for (let i = 0; i < (this.matchConfig.botCount || 6); i++) {
        const bot = new TacticalBot(`target_${i}`, `Target ${i + 1}`, 'T', 'glock', 'easy', true);
        const pos = new THREE.Vector3(-14 + i * 5.5, 0, -10 - (i % 2) * 8);
        bot.spawn(pos, 0);
        this.scene.add(bot.mesh);
        this.bots.push(bot);
      }
    } else if (this.matchConfig.waveMode) {
      this._spawnSurvivalWave(this.waveNumber);
    } else if (this.matchConfig.ffa) {
      const count = this.matchConfig.botCount || 8;
      for (let i = 0; i < count; i++) {
        const enemyTeam = this.player.team === 'CT' ? 'T' : 'CT';
        const wPool = enemyTeam === 'T' ? BOT_WEAPONS_T : BOT_WEAPONS_CT;
        const bot = new TacticalBot(
          `ffa_${i}`,
          BOT_NAMES_T[i % BOT_NAMES_T.length],
          enemyTeam,
          wPool[i % wPool.length],
          this.matchConfig.difficulty
        );
        const wp = this.mapData.waypoints[i % this.mapData.waypoints.length];
        bot.spawn(wp.clone(), Math.random() * Math.PI * 2);
        this.scene.add(bot.mesh);
        this.bots.push(bot);
      }
    } else {
      // Team-based (Competitive 5v5, Bomb Defusal, TDM, Practice, Offline Bot Match)
      const teamSize = this.matchConfig.teamSize || 5;
      // Friendly bots
      const friendlyTeam = this.player.team;
      const friendlySpawns = friendlyTeam === 'CT' ? this.mapData.ctSpawns : this.mapData.tSpawns;
      const fNames = friendlyTeam === 'CT' ? BOT_NAMES_CT : BOT_NAMES_T;
      const fWeapons = friendlyTeam === 'CT' ? BOT_WEAPONS_CT : BOT_WEAPONS_T;
      for (let i = 1; i < teamSize; i++) {
        const bot = new TacticalBot(
          `ally_${i}`,
          fNames[i % fNames.length],
          friendlyTeam,
          fWeapons[i % fWeapons.length],
          this.matchConfig.difficulty
        );
        bot.spawn(friendlySpawns[i % friendlySpawns.length].clone(), friendlyTeam === 'CT' ? Math.PI : 0);
        this.scene.add(bot.mesh);
        this.bots.push(bot);
      }
      // Enemy bots
      const enemyTeam = friendlyTeam === 'CT' ? 'T' : 'CT';
      const enemySpawns = enemyTeam === 'CT' ? this.mapData.ctSpawns : this.mapData.tSpawns;
      const eNames = enemyTeam === 'CT' ? BOT_NAMES_CT : BOT_NAMES_T;
      const eWeapons = enemyTeam === 'CT' ? BOT_WEAPONS_CT : BOT_WEAPONS_T;
      for (let i = 0; i < teamSize; i++) {
        const bot = new TacticalBot(
          `enemy_${i}`,
          eNames[i % eNames.length],
          enemyTeam,
          eWeapons[i % eWeapons.length],
          this.matchConfig.difficulty
        );
        bot.spawn(enemySpawns[i % enemySpawns.length].clone(), enemyTeam === 'CT' ? Math.PI : 0);
        this.scene.add(bot.mesh);
        this.bots.push(bot);
      }
    }

    audio.playRoundStart();
    this.ui.showBanner(
      this.matchConfig.waveMode ? `WAVE ${this.waveNumber}` : `ROUND ${this.roundNumber}`,
      this.matchConfig.stageDef ? this.matchConfig.stageDef.objective : this.matchConfig.name
    );
  }

  _spawnSurvivalWave(wave) {
    this._clearBots();
    const count = 3 + wave * 2;
    const diffOrder = ['easy', 'normal', 'hard', 'expert'];
    const diff = diffOrder[Math.min(3, Math.floor((wave - 1) / 1))];
    for (let i = 0; i < count; i++) {
      const bot = new TacticalBot(
        `wave_${wave}_${i}`,
        `Raider ${i + 1}`,
        'T',
        BOT_WEAPONS_T[i % BOT_WEAPONS_T.length],
        diff
      );
      const sp = this.mapData.tSpawns[i % this.mapData.tSpawns.length].clone();
      sp.x += (Math.random() - 0.5) * 6;
      bot.spawn(sp, 0);
      this.scene.add(bot.mesh);
      this.bots.push(bot);
    }
  }

  _plantBomb(pos, siteId, planterName) {
    if (this.bomb.planted) return;
    this.bomb.planted = true;
    this.bomb.site = siteId;
    this.bomb.position.copy(pos);
    this.bomb.position.y = 0.08;
    this.bomb.timer = 35;
    this.bomb.beepTimer = 0;

    const c4 = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x2d3528, roughness: 0.7 })
    );
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.04, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xff2222 })
    );
    led.position.y = 0.08;
    c4.add(led);
    c4.position.copy(this.bomb.position);
    this.scene.add(c4);
    this.bomb.mesh = c4;

    audio.playBombBeep(true);
    this.ui.showBanner(`BOMB PLANTED AT SITE ${siteId}`, `Planted by ${planterName} — 35s to detonation`);
  }

  _endRound(winnerTeam, reason) {
    if (this.roundEndCooldown > 0) return;
    if (winnerTeam === 'CT') this.ctScore++;
    else if (winnerTeam === 'T') this.tScore++;

    const playerWonRound = winnerTeam === this.player.team;
    this.player.money += playerWonRound ? 2800 : 1600;
    audio.playVictory(playerWonRound);

    // Check match victory
    const targetRounds = this.matchConfig.roundsToWin || 6;
    if (this.ctScore >= targetRounds || this.tScore >= targetRounds) {
      this._finishMatch(this.ctScore >= targetRounds ? 'CT' : 'T', reason);
      return;
    }

    this.roundNumber++;
    this.roundEndCooldown = 3.5;
    this.ui.showBanner(`${winnerTeam === 'CT' ? 'COUNTER-TERRORISTS' : 'TERRORISTS'} WIN`, reason);
  }

  _finishMatch(winnerTeam, reason) {
    this.state = 'match_over';
    this.player.exitPointerLock();
    const playerWon = winnerTeam === this.player.team || winnerTeam === 'PLAYER';
    storage.recordMatch(playerWon);

    if (playerWon && this.matchConfig.stageDef) {
      storage.completeStage(this.matchConfig.stageDef.stage);
    }

    this.ui.showMatchOver({
      won: playerWon,
      reason,
      ctScore: this.ctScore,
      tScore: this.tScore,
      kills: this.player.kills,
      deaths: this.player.deaths,
      headshots: this.player.headshots,
      stageCompleted: playerWon && this.matchConfig.stageDef ? this.matchConfig.stageDef : null
    });
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.player.exitPointerLock();
    this.ui.showPauseMenu(true);
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.ui.showPauseMenu(false);
    this.player.requestPointerLock();
  }

  returnToMenu() {
    this.state = 'menu';
    this.player.exitPointerLock();
    this._clearBots();
    this._clearBombMesh();
    this.particles.clear();
    this.weapons.clearGrenades();
    this.ui.showMainMenu();
  }

  buyWeapon(weaponId) {
    const def = WEAPONS[weaponId];
    if (!def) return false;
    if (this.matchConfig?.id !== 'practice' && this.player.money < def.cost) {
      return false;
    }
    if (this.matchConfig?.id !== 'practice') {
      this.player.money -= def.cost;
    }
    this.weapons.giveWeapon(weaponId);
    audio.playUIClick();
    return true;
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const dt = Math.min(0.05, this.clock.getDelta());

    // FPS counter
    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    if (this.state === 'menu') {
      const t = this.clock.elapsedTime;
      this.menuCamera.position.x = Math.sin(t * 0.25) * 0.65;
      this.menuCamera.position.y = 1.55 + Math.sin(t * 0.4) * 0.08;
      this.menuCamera.lookAt(0, 1.05, 0);
      if (this.menuOperator) {
        updateCharacterAnimation(this.menuOperator, { isAlive: true, speed: 0 }, dt);
        this.menuOperator.rotation.y = -0.45 + Math.sin(t * 0.5) * 0.14;
      }
      if (this.menuWeaponGroup) {
        this.menuWeaponGroup.rotation.y = t * 0.65;
        this.menuWeaponGroup.position.y = 1.15 + Math.sin(t * 1.6) * 0.06;
      }
      this.renderer.render(this.menuScene, this.menuCamera);
      return;
    }

    if (this.state === 'playing') {
      this._updateGameplay(dt);
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateGameplay(dt) {
    this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);

    // Round transition cooldown
    if (this.roundEndCooldown > 0) {
      this.roundEndCooldown -= dt;
      if (this.roundEndCooldown <= 0) {
        this._startRound();
        return;
      }
    }

    // Player update
    const activeWep = this.weapons.getActive();
    const speedMult = activeWep?.def?.moveSpeedMult || 1.0;
    this.player.update(dt, this.physics, speedMult);

    // Respawn player in respawn modes
    if (!this.player.isAlive && this.matchConfig.respawn) {
      this.playerRespawnTimer -= dt;
      if (this.playerRespawnTimer <= 0) {
        const spawns = this.player.team === 'CT' ? this.mapData.ctSpawns : this.mapData.tSpawns;
        const sp = spawns[Math.floor(Math.random() * spawns.length)].clone();
        this.player.spawn(sp, Math.random() * Math.PI * 2);
        this.weapons.resetLoadout();
      }
    }

    const callbacks = {
      onPlayerShot: (pos) => {
        for (const b of this.bots) b.hearGunfire(pos);
      },
      onBotHit: (bot, dmg, isHeadshot, def) => {
        this.hitmarkerTimer = 0.16;
        this.hitmarkerHead = isHeadshot;
        const died = bot.takeDamage(dmg);
        if (died) {
          this.player.kills++;
          this.player.money += 300;
          if (isHeadshot) this.player.headshots++;
          storage.recordKill(isHeadshot);
          this.ui.addKillFeed(storage.profile.callsign, bot.name, def.name, isHeadshot, true);

          if (this.matchConfig.respawn) {
            bot.respawnTimer = this.matchConfig.aimTraining ? 1.2 : 3.0;
          }
          if (this.matchConfig.ffa || this.matchConfig.aimTraining) {
            if (this.player.kills >= this.matchConfig.killLimit) {
              this._finishMatch('PLAYER', `Reached ${this.matchConfig.killLimit} eliminations!`);
            }
          } else if (this.matchConfig.id === 'tdm') {
            if (this.player.team === 'CT') this.ctScore++;
            else this.tScore++;
            if (this.ctScore >= this.matchConfig.killLimit || this.tScore >= this.matchConfig.killLimit) {
              this._finishMatch(this.ctScore >= this.matchConfig.killLimit ? 'CT' : 'T', 'Kill limit reached!');
            }
          }
        }
      },
      onPlayerDamaged: (dmg, attackerName, weaponName = 'Rifle') => {
        const died = this.player.takeDamage(dmg);
        if (died) {
          storage.recordDeath();
          this.ui.addKillFeed(attackerName, storage.profile.callsign, weaponName, false, false);
          if (this.matchConfig.respawn) {
            this.playerRespawnTimer = 2.5;
          } else if (this.matchConfig.waveMode) {
            this._finishMatch('T', `Eliminated on Wave ${this.waveNumber}`);
          }
        }
      },
      onBotHitByBot: (attacker, victim, dmg, def) => {
        const died = victim.takeDamage(dmg);
        if (died) {
          attacker.kills++;
          this.ui.addKillFeed(attacker.name, victim.name, def.name, false, false);
          if (this.matchConfig.respawn) victim.respawnTimer = 3.0;
          if (this.matchConfig.id === 'tdm') {
            if (attacker.team === 'CT') this.ctScore++;
            else this.tScore++;
          }
        }
      },
      onBotTryPlant: (bot) => {
        if (!this.bomb.planted && this.bomb.enabled) {
          const site = this.mapData.bombSites.find(s => bot.position.distanceTo(s.pos) < s.radius + 1.5);
          if (site) this._plantBomb(bot.position, site.id, bot.name);
        }
      },
      onBotTryDefuse: (bot) => {
        if (this.bomb.planted && bot.position.distanceTo(this.bomb.position) < 3.0) {
          this.bomb.planted = false;
          this._clearBombMesh();
          this._endRound('CT', `Bomb defused by ${bot.name}!`);
        }
      }
    };

    // Weapons update
    this.weapons.update(dt, this.player, this.physics, this.bots, callbacks);

    // Particles & Molotov fire damage
    this.particles.update(dt, (firePos, radius) => {
      if (this.player.isAlive && this.player.position.distanceTo(firePos) < radius) {
        callbacks.onPlayerDamaged(8, 'Molotov', 'Fire');
      }
      for (const b of this.bots) {
        if (b.isAlive && b.position.distanceTo(firePos) < radius) {
          callbacks.onBotHit(b, 14, false, WEAPONS.molotov);
        }
      }
    });

    // Update Bots
    for (const bot of this.bots) {
      if (!bot.isAlive && this.matchConfig.respawn) {
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          if (bot.isTargetDummy) {
            bot.spawn(new THREE.Vector3(-16 + Math.random() * 32, 0, -8 - Math.random() * 14), 0);
          } else {
            const spawns = bot.team === 'CT' ? this.mapData.ctSpawns : this.mapData.tSpawns;
            bot.spawn(spawns[Math.floor(Math.random() * spawns.length)].clone(), Math.random() * Math.PI * 2);
          }
        }
      }
      bot.update(dt, {
        physics: this.physics,
        particles: this.particles,
        player: this.player,
        allBots: this.bots,
        mapData: this.mapData,
        bombState: this.bomb,
        callbacks
      });
    }

    // Player Bomb Plant / Defuse Interaction (Hold E)
    this._updateBombLogic(dt);

    // Check Round / Wave Win Conditions
    this._checkRoundConditions(dt);

    // Update HUD at ~20Hz for smooth performance
    this.hudTimer += dt;
    if (this.hudTimer >= 0.05) {
      this.hudTimer = 0;
      this.ui.updateHUD(this.getHUDState());
    }
  }

  _updateBombLogic(dt) {
    if (!this.bomb.enabled) return;

    if (this.bomb.planted) {
      this.bomb.timer -= dt;
      this.bomb.beepTimer -= dt;
      const interval = this.bomb.timer < 8 ? 0.28 : (this.bomb.timer < 15 ? 0.55 : 1.0);
      if (this.bomb.beepTimer <= 0) {
        this.bomb.beepTimer = interval;
        audio.playBombBeep(this.bomb.timer < 10);
      }

      // CT Player defuse with E
      if (this.player.isAlive && this.player.team === 'CT' && this.player.position.distanceTo(this.bomb.position) < 3.2 && this.player.isActionPressed('interact')) {
        this.bomb.defuseProgress += dt / 3.5;
        if (this.bomb.defuseProgress >= 1.0) {
          this.bomb.planted = false;
          this.bomb.defuseProgress = 0;
          this._clearBombMesh();
          storage.profile.bombsDefused++;
          storage.addXP(100);
          this._endRound('CT', 'Bomb defused!');
        }
      } else {
        this.bomb.defuseProgress = 0;
      }

      if (this.bomb.timer <= 0) {
        this.particles.spawnExplosion(this.bomb.position);
        audio.playExplosion(0);
        this.bomb.planted = false;
        this._clearBombMesh();
        this._endRound('T', 'Bomb detonated!');
      }
    } else if (this.player.isAlive && this.player.team === 'T') {
      const nearSite = this.mapData.bombSites.find(s => this.player.position.distanceTo(s.pos) < s.radius);
      if (nearSite && this.player.isActionPressed('interact')) {
        this.bomb.plantProgress += dt / 2.5;
        if (this.bomb.plantProgress >= 1.0) {
          this.bomb.plantProgress = 0;
          storage.profile.bombsPlanted++;
          storage.addXP(75);
          this._plantBomb(this.player.position, nearSite.id, storage.profile.callsign);
        }
      } else {
        this.bomb.plantProgress = 0;
      }
    }
  }

  _checkRoundConditions(dt) {
    if (this.roundEndCooldown > 0) return;

    if (!this.bomb.planted) {
      this.roundTimer = Math.max(0, this.roundTimer - dt);
    }

    if (this.matchConfig.waveMode) {
      const aliveEnemies = this.bots.filter(b => b.isAlive).length;
      if (aliveEnemies === 0) {
        if (this.matchConfig.stageDef?.targetWaves && this.waveNumber >= this.matchConfig.stageDef.targetWaves) {
          this._finishMatch('PLAYER', `Survived all ${this.waveNumber} waves!`);
          return;
        }
        this.waveNumber++;
        this.player.health = Math.min(100, this.player.health + 35);
        this.player.armor = 100;
        this._spawnSurvivalWave(this.waveNumber);
        audio.playRoundStart();
        this.ui.showBanner(`WAVE ${this.waveNumber}`, 'Hostile reinforcements incoming!');
      }
      return;
    }

    if (this.matchConfig.respawn) {
      if (this.roundTimer <= 0) {
        const won = this.matchConfig.ffa ? true : (this.player.team === 'CT' ? this.ctScore >= this.tScore : this.tScore >= this.ctScore);
        this._finishMatch(won ? this.player.team : (this.player.team === 'CT' ? 'T' : 'CT'), 'Time limit reached');
      }
      return;
    }

    // Elimination check for round-based modes
    const ctAlive = (this.player.team === 'CT' && this.player.isAlive ? 1 : 0) + this.bots.filter(b => b.team === 'CT' && b.isAlive).length;
    const tAlive = (this.player.team === 'T' && this.player.isAlive ? 1 : 0) + this.bots.filter(b => b.team === 'T' && b.isAlive).length;

    if (ctAlive === 0) {
      this._endRound('T', 'Counter-Terrorists eliminated');
    } else if (tAlive === 0 && !this.bomb.planted) {
      this._endRound('CT', 'Terrorists eliminated');
    } else if (this.roundTimer <= 0 && !this.bomb.planted) {
      this._endRound('CT', 'Round time expired');
    }
  }

  getHUDState() {
    const active = this.weapons.getActive();
    const def = active?.def;
    const isScoped = Boolean(def?.sniperOverlay && this.player.isAiming && !this.weapons.isReloading);

    let interactPrompt = '';
    if (this.bomb.enabled && this.player.isAlive) {
      if (this.bomb.planted && this.player.team === 'CT' && this.player.position.distanceTo(this.bomb.position) < 3.2) {
        interactPrompt = 'HOLD [E] TO DEFUSE BOMB';
      } else if (!this.bomb.planted && this.player.team === 'T') {
        const site = this.mapData?.bombSites.find(s => this.player.position.distanceTo(s.pos) < s.radius);
        if (site) interactPrompt = `HOLD [E] TO PLANT BOMB AT SITE ${site.id}`;
      }
    }

    return {
      health: this.player.health,
      armor: this.player.armor,
      money: this.player.money,
      team: this.player.team,
      isAlive: this.player.isAlive,
      ammo: active ? active.ammo : 0,
      reserve: active ? active.reserve : 0,
      weaponName: def ? def.name : '',
      weaponCategory: def ? def.category : '',
      activeSlot: this.weapons.activeSlot,
      slots: {
        1: this.weapons.slots[1]?.def?.name || '',
        2: this.weapons.slots[2]?.def?.name || '',
        3: this.weapons.slots[3]?.def?.name || '',
        4: this.weapons.slots[4] ? `${this.weapons.slots[4].def.name} (${this.weapons.slots[4].ammo})` : ''
      },
      isReloading: this.weapons.isReloading,
      isScoped,
      ctScore: this.ctScore,
      tScore: this.tScore,
      roundNumber: this.roundNumber,
      roundTimer: this.bomb.planted ? this.bomb.timer : this.roundTimer,
      bombPlanted: this.bomb.planted,
      bombSite: this.bomb.site,
      bombProgress: Math.max(this.bomb.plantProgress, this.bomb.defuseProgress),
      interactPrompt,
      ctAlive: (this.player.team === 'CT' && this.player.isAlive ? 1 : 0) + this.bots.filter(b => b.team === 'CT' && b.isAlive).length,
      tAlive: (this.player.team === 'T' && this.player.isAlive ? 1 : 0) + this.bots.filter(b => b.team === 'T' && b.isAlive).length,
      flashAmount: this.player.flashAmount,
      damageFlash: this.player.damageFlash,
      hitmarker: this.hitmarkerTimer > 0,
      hitmarkerHead: this.hitmarkerHead,
      fps: this.currentFps,
      speed: this.player.getSpeed(),
      modeName: this.matchConfig?.short || '',
      waveNumber: this.matchConfig?.waveMode ? this.waveNumber : null,
      playerKills: this.player.kills,
      killLimit: this.matchConfig?.killLimit,
      scoreboard: [
        { name: storage.profile.callsign + ' (YOU)', team: this.player.team, kills: this.player.kills, deaths: this.player.deaths, alive: this.player.isAlive },
        ...this.bots.map(b => ({ name: b.name, team: b.team, kills: b.kills, deaths: b.deaths, alive: b.isAlive }))
      ],
      minimap: {
        bounds: this.mapData?.bounds || 44,
        walls: this.mapData?.minimapWalls || [],
        bombSites: this.mapData?.bombSites || [],
        playerPos: this.player.position,
        playerYaw: this.player.yaw,
        bots: this.bots.filter(b => b.isAlive).map(b => ({ pos: b.position, team: b.team }))
      }
    };
  }
}
