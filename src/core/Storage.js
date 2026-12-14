// LocalStorage persistence for settings, profile, progression, inventory, and key bindings

const STORAGE_KEY = 'vanguard_tactical_fps_v1';

export const DEFAULT_SETTINGS = {
  graphicsQuality: 'high', // low, medium, high, ultra
  resolutionScale: 1.0,    // 0.5, 0.75, 1.0
  shadowQuality: 'high',   // off, low, medium, high
  mouseSensitivity: 1.0,   // 0.2 - 3.0
  masterVolume: 0.7,
  sfxVolume: 0.85,
  musicVolume: 0.35,
  showFps: true,
  timeOfDay: 'day',        // day, night
  fov: 75,
  crosshair: {
    color: '#00ff88',
    size: 8,
    thickness: 2,
    gap: 4,
    dot: true,
    dynamic: true
  },
  keyBindings: {
    forward: 'KeyW',
    backward: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    jump: 'Space',
    sprint: 'ShiftLeft',
    crouch: 'ControlLeft',
    reload: 'KeyR',
    interact: 'KeyE',
    grenade: 'KeyG',
    slot1: 'Digit1',
    slot2: 'Digit2',
    slot3: 'Digit3',
    slot4: 'Digit4',
    scoreboard: 'Tab',
    buyMenu: 'KeyB'
  }
};

export const DEFAULT_PROFILE = {
  callsign: 'OPERATOR-01',
  xp: 0,
  level: 1,
  rank: 'Silver I',
  kills: 0,
  deaths: 0,
  headshots: 0,
  wins: 0,
  matches: 0,
  bombsPlanted: 0,
  bombsDefused: 0,
  unlockedStage: 1, // 1..6 (all maps/weapons playable in free modes, stages unlock progressively + bonus skins/weapons)
  completedStages: [],
  equippedPrimary: 'ak47',
  equippedSecondary: 'usp',
  equippedGrenade: 'he',
  selectedSkin: 'tactical_dark',
  unlockedSkins: ['tactical_dark', 'desert_tan', 'arctic_white']
};

const RANKS = [
  { xp: 0, name: 'Silver I' },
  { xp: 500, name: 'Silver Elite' },
  { xp: 1200, name: 'Gold Nova I' },
  { xp: 2500, name: 'Gold Nova Master' },
  { xp: 4500, name: 'Master Guardian' },
  { xp: 7500, name: 'Distinguished Master' },
  { xp: 12000, name: 'Legendary Eagle' },
  { xp: 20000, name: 'Supreme Master' },
  { xp: 35000, name: 'Global Vanguard' }
];

class StorageManager {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          settings: structuredClone(DEFAULT_SETTINGS),
          profile: structuredClone(DEFAULT_PROFILE)
        };
      }
      const parsed = JSON.parse(raw);
      return {
        settings: {
          ...structuredClone(DEFAULT_SETTINGS),
          ...(parsed.settings || {}),
          crosshair: {
            ...DEFAULT_SETTINGS.crosshair,
            ...(parsed.settings?.crosshair || {})
          },
          keyBindings: {
            ...DEFAULT_SETTINGS.keyBindings,
            ...(parsed.settings?.keyBindings || {})
          }
        },
        profile: {
          ...structuredClone(DEFAULT_PROFILE),
          ...(parsed.profile || {})
        }
      };
    } catch {
      return {
        settings: structuredClone(DEFAULT_SETTINGS),
        profile: structuredClone(DEFAULT_PROFILE)
      };
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors
    }
  }

  get settings() {
    return this.data.settings;
  }

  get profile() {
    return this.data.profile;
  }

  updateSettings(partial) {
    Object.assign(this.data.settings, partial);
    this.save();
  }

  updateCrosshair(partial) {
    Object.assign(this.data.settings.crosshair, partial);
    this.save();
  }

  updateKeyBinding(action, code) {
    this.data.settings.keyBindings[action] = code;
    this.save();
  }

  addXP(amount) {
    const p = this.data.profile;
    p.xp += amount;
    p.level = Math.floor(1 + Math.sqrt(p.xp / 120));
    for (let i = RANKS.length - 1; i >= 0; i--) {
      if (p.xp >= RANKS[i].xp) {
        p.rank = RANKS[i].name;
        break;
      }
    }
    if (p.xp >= 1500 && !p.unlockedSkins.includes('crimson_carbon')) {
      p.unlockedSkins.push('crimson_carbon');
    }
    if (p.xp >= 4000 && !p.unlockedSkins.includes('gold_plated')) {
      p.unlockedSkins.push('gold_plated');
    }
    if (p.xp >= 8000 && !p.unlockedSkins.includes('cobalt_steel')) {
      p.unlockedSkins.push('cobalt_steel');
    }
    this.save();
  }

  recordKill(isHeadshot) {
    this.data.profile.kills++;
    if (isHeadshot) this.data.profile.headshots++;
    this.addXP(isHeadshot ? 35 : 20);
  }

  recordDeath() {
    this.data.profile.deaths++;
    this.save();
  }

  recordMatch(won) {
    this.data.profile.matches++;
    if (won) {
      this.data.profile.wins++;
      this.addXP(200);
    } else {
      this.addXP(60);
    }
    this.save();
  }

  completeStage(stageNumber) {
    const p = this.data.profile;
    if (!p.completedStages.includes(stageNumber)) {
      p.completedStages.push(stageNumber);
    }
    if (stageNumber >= p.unlockedStage && stageNumber < 6) {
      p.unlockedStage = stageNumber + 1;
    }
    this.addXP(150 * stageNumber);
    this.save();
  }

  resetSettings() {
    this.data.settings = structuredClone(DEFAULT_SETTINGS);
    this.save();
  }
}

export const storage = new StorageManager();
