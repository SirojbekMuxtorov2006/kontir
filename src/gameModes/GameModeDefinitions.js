// All 8 Playable Game Modes & 6 Progression Stages

export const GAME_MODES = {
  competitive: {
    id: 'competitive',
    name: 'Competitive 5v5',
    short: '5V5 COMP',
    description: 'Classic 5v5 bomb defusal. First to 8 rounds wins. Tactical economy & team play.',
    teamSize: 5,
    roundsToWin: 8,
    roundTime: 105,
    bombEnabled: true,
    respawn: false,
    ffa: false
  },
  deathmatch: {
    id: 'deathmatch',
    name: 'Deathmatch',
    short: 'FFA DM',
    description: 'Free-for-all combat with instant respawns. First to 25 kills wins.',
    teamSize: 0,
    botCount: 8,
    killLimit: 25,
    roundTime: 300,
    bombEnabled: false,
    respawn: true,
    ffa: true
  },
  tdm: {
    id: 'tdm',
    name: 'Team Deathmatch',
    short: 'TDM',
    description: '5v5 fast-paced team warfare with instant respawns. First team to 35 kills wins.',
    teamSize: 5,
    killLimit: 35,
    roundTime: 300,
    bombEnabled: false,
    respawn: true,
    ffa: false
  },
  bomb_defusal: {
    id: 'bomb_defusal',
    name: 'Bomb Defusal',
    short: 'DEFUSAL',
    description: 'Plant or defuse the C4 at Site A or Site B. First to 5 rounds wins.',
    teamSize: 4,
    roundsToWin: 5,
    roundTime: 90,
    bombEnabled: true,
    respawn: false,
    ffa: false
  },
  practice: {
    id: 'practice',
    name: 'Practice Mode',
    short: 'PRACTICE',
    description: 'Open tactical sandbox with easy bots, unlimited respawns, and instant weapon switching.',
    teamSize: 3,
    killLimit: 999,
    roundTime: 600,
    bombEnabled: false,
    respawn: true,
    ffa: false
  },
  offline_bots: {
    id: 'offline_bots',
    name: 'Offline Bot Match',
    short: 'BOT MATCH',
    description: 'Customizable 5v5 offline tactical match against intelligent AI squads.',
    teamSize: 5,
    roundsToWin: 6,
    roundTime: 95,
    bombEnabled: true,
    respawn: false,
    ffa: false
  },
  aim_training: {
    id: 'aim_training',
    name: 'Aim Training',
    short: 'AIM LAB',
    description: 'Sharpen flick shots and headshot precision against moving tactical targets. Hit 30 targets!',
    botCount: 6,
    killLimit: 30,
    roundTime: 180,
    bombEnabled: false,
    respawn: true,
    aimTraining: true
  },
  survival: {
    id: 'survival',
    name: 'Survival Mode',
    short: 'SURVIVAL',
    description: 'Endure escalating enemy waves solo. Each wave spawns tougher, better-armed operatives.',
    waveMode: true,
    roundTime: 600,
    bombEnabled: false,
    respawn: false,
    ffa: false
  }
};

export const PROGRESSION_STAGES = [
  {
    stage: 1,
    name: 'Stage 1: Beginner Training',
    mapId: 'desert_strike',
    modeId: 'aim_training',
    difficulty: 'easy',
    objective: 'Eliminate 15 training targets on Desert Strike.',
    killLimit: 15,
    reward: '+150 XP • Unlocks Stage 2'
  },
  {
    stage: 2,
    name: 'Stage 2: Basic Combat',
    mapId: 'desert_strike',
    modeId: 'tdm',
    difficulty: 'easy',
    objective: 'Win a Team Deathmatch (12 kills) on Desert Strike.',
    killLimit: 12,
    reward: '+300 XP • Unlocks Stage 3'
  },
  {
    stage: 3,
    name: 'Stage 3: Advanced Combat',
    mapId: 'urban_warfare',
    modeId: 'deathmatch',
    difficulty: 'normal',
    objective: 'Reach 15 eliminations in Urban Warfare Deathmatch.',
    killLimit: 15,
    reward: '+450 XP • Unlocks Stage 4'
  },
  {
    stage: 4,
    name: 'Stage 4: Tactical Combat',
    mapId: 'industrial_zone',
    modeId: 'bomb_defusal',
    difficulty: 'normal',
    objective: 'Win 3 rounds of Bomb Defusal in Industrial Zone.',
    roundsToWin: 3,
    reward: '+600 XP • Unlocks Stage 5'
  },
  {
    stage: 5,
    name: 'Stage 5: Professional Combat',
    mapId: 'military_base',
    modeId: 'competitive',
    difficulty: 'hard',
    objective: 'Win 4 rounds of Competitive 5v5 at Military Base.',
    roundsToWin: 4,
    reward: '+750 XP • Unlocks Stage 6'
  },
  {
    stage: 6,
    name: 'Stage 6: Elite Challenge',
    mapId: 'snow_operations',
    modeId: 'survival',
    difficulty: 'expert',
    objective: 'Survive 3 escalating waves on Snow Operations (Expert AI).',
    targetWaves: 3,
    reward: '+900 XP • Elite Vanguard Honors'
  }
];
