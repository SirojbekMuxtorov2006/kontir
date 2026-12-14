import { storage } from '../core/Storage.js';
import { MAPS } from '../maps/MapBuilder.js';
import { WEAPONS, WEAPON_LIST, WEAPON_SKINS } from '../weapons/WeaponDefinitions.js';
import { GAME_MODES, PROGRESSION_STAGES } from '../gameModes/GameModeDefinitions.js';
import { audio } from '../audio/AudioManager.js';

// Complete Interactive UI & HUD Manager
// Connects all Main Menu tabs (PLAY, COMPETITIVE, DEATHMATCH, PRACTICE, WEAPONS, INVENTORY,
// SETTINGS, PROFILE, EXIT), Live HUD, 2D Minimap, Kill Feed, Buy Menu, Scoreboard, and Pause/Match-Over screens.

export class UIManager {
  constructor() {
    this.engine = null;
    this.activeTab = 'play';
    this.selectedMode = 'competitive';
    this.selectedMap = 'desert_strike';
    this.selectedDifficulty = 'normal';
    this.selectedTeam = 'CT';
    this.selectedStage = null;
    this.buyOpen = false;
    this.bannerTimeout = null;
    this.rebindingAction = null;

    // Cache DOM refs
    this.elMainMenu = document.getElementById('main-menu');
    this.elMenuPanel = document.getElementById('menu-panel');
    this.elHud = document.getElementById('hud');
    this.elMinimap = document.getElementById('minimap-canvas');
    this.minimapCtx = this.elMinimap.getContext('2d');
    this.elScoreboard = document.getElementById('scoreboard-overlay');
    this.elBuy = document.getElementById('buy-overlay');
    this.elPause = document.getElementById('pause-overlay');
    this.elMatchOver = document.getElementById('matchover-overlay');

    this._bindGlobalUI();
  }

  attachEngine(engine) {
    this.engine = engine;
    this._updateTopbarProfile();
    this.applyCrosshairStyle();
    this.renderTab('play');
  }

  _bindGlobalUI() {
    // Top navigation bar
    document.querySelectorAll('#menu-nav .nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        audio.playUIClick();
        const tab = btn.dataset.tab;
        this.renderTab(tab);
      });
    });

    // Audio toggle pill
    const audioBtn = document.getElementById('menu-audio-btn');
    audioBtn.addEventListener('click', () => {
      if (audio.menuMusicPlaying) {
        audio.stopMenuMusic();
        audioBtn.textContent = '🔇 AUDIO MUTED';
      } else {
        audio.startMenuMusic();
        audioBtn.textContent = '🔊 TACTICAL AUDIO';
      }
    });

    // Click canvas to re-acquire Pointer Lock during gameplay
    document.getElementById('game-canvas').addEventListener('click', () => {
      if (this.engine && this.engine.state === 'playing' && !this.buyOpen) {
        this.engine.player.requestPointerLock();
      }
    });

    // Pause menu buttons
    document.getElementById('btn-resume').addEventListener('click', () => this.engine?.resumeGame());
    document.getElementById('btn-pause-buy').addEventListener('click', () => {
      this.engine?.resumeGame();
      this.toggleBuyMenu(true);
    });
    document.getElementById('btn-pause-restart').addEventListener('click', () => {
      this.showPauseMenu(false);
      if (this.engine?.matchConfig) {
        this.engine.startMatch({
          modeId: this.engine.matchConfig.id,
          mapId: this.engine.matchConfig.mapId,
          difficulty: this.engine.matchConfig.difficulty,
          team: this.engine.matchConfig.playerTeam,
          stageNumber: this.engine.matchConfig.stageDef?.stage || null
        });
      }
    });
    document.getElementById('btn-pause-menu').addEventListener('click', () => {
      this.showPauseMenu(false);
      this.engine?.returnToMenu();
    });

    // Buy menu close
    document.getElementById('buy-close-btn').addEventListener('click', () => this.toggleBuyMenu(false));

    // Match over buttons
    document.getElementById('btn-mo-replay').addEventListener('click', () => {
      this.elMatchOver.classList.add('hidden');
      if (this.engine?.matchConfig) {
        this.engine.startMatch({
          modeId: this.engine.matchConfig.id,
          mapId: this.engine.matchConfig.mapId,
          difficulty: this.engine.matchConfig.difficulty,
          team: this.engine.matchConfig.playerTeam,
          stageNumber: this.engine.matchConfig.stageDef?.stage || null
        });
      }
    });
    document.getElementById('btn-mo-menu').addEventListener('click', () => {
      this.elMatchOver.classList.add('hidden');
      this.engine?.returnToMenu();
    });

    // Scoreboard hold TAB & Key rebinding listener
    window.addEventListener('keydown', (e) => {
      if (this.rebindingAction) {
        e.preventDefault();
        storage.updateKeyBinding(this.rebindingAction, e.code);
        this.rebindingAction = null;
        this.renderTab('settings');
        return;
      }
      if (this.engine?.state === 'playing' && e.code === storage.settings.keyBindings.scoreboard) {
        e.preventDefault();
        this.elScoreboard.classList.remove('hidden');
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === storage.settings.keyBindings.scoreboard) {
        this.elScoreboard.classList.add('hidden');
      }
    });
  }

  _updateTopbarProfile() {
    document.getElementById('tp-rank').textContent = `${storage.profile.rank} • LVL ${storage.profile.level}`;
    document.getElementById('tp-name').textContent = storage.profile.callsign;
  }

  showMainMenu() {
    this.elHud.classList.add('hidden');
    this.elPause.classList.add('hidden');
    this.elBuy.classList.add('hidden');
    this.elScoreboard.classList.add('hidden');
    this.elMatchOver.classList.add('hidden');
    this.elMainMenu.classList.remove('hidden');
    this.buyOpen = false;
    this._updateTopbarProfile();
    this.renderTab(this.activeTab);
  }

  _launchMatch(overrides = {}) {
    this.elMainMenu.classList.add('hidden');
    this.elHud.classList.remove('hidden');
    document.getElementById('kill-feed').innerHTML = '';
    this.applyCrosshairStyle();
    this.engine.startMatch({
      modeId: overrides.modeId || this.selectedMode,
      mapId: overrides.mapId || this.selectedMap,
      difficulty: overrides.difficulty || this.selectedDifficulty,
      team: overrides.team || this.selectedTeam,
      stageNumber: overrides.stageNumber ?? null
    });
  }

  renderTab(tab) {
    this.activeTab = tab;
    document.querySelectorAll('#menu-nav .nav-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });

    if (tab === 'play') this._renderPlayTab();
    else if (tab === 'competitive') this._renderModePresetTab('competitive', 'COMPETITIVE 5V5', 'Tactical bomb defusal. First to 8 rounds wins.');
    else if (tab === 'deathmatch') this._renderDeathmatchTab();
    else if (tab === 'practice') this._renderPracticeTab();
    else if (tab === 'weapons') this._renderWeaponsTab();
    else if (tab === 'inventory') this._renderInventoryTab();
    else if (tab === 'settings') this._renderSettingsTab();
    else if (tab === 'profile') this._renderProfileTab();
    else if (tab === 'exit') this._renderExitTab();
  }

  _renderMapSelectorHtml() {
    return `
      <div class="section-label">SELECT OPERATION MAP (5 PLAYABLE 3D MAPS)</div>
      <div class="grid-3">
        ${MAPS.map(m => `
          <div class="card ${this.selectedMap === m.id ? 'selected' : ''}" data-map="${m.id}">
            <div class="card-title">${m.name}</div>
            <div class="card-sub">${m.subtitle}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  _renderTeamAndDiffHtml() {
    return `
      <div class="section-label">TEAM & AI DIFFICULTY</div>
      <div class="grid-2">
        <div class="card ${this.selectedTeam === 'CT' ? 'selected' : ''}" data-team="CT">
          <div class="card-title ct-text">COUNTER-TERRORISTS</div>
          <div class="card-sub">Defend bomb sites & defuse C4</div>
        </div>
        <div class="card ${this.selectedTeam === 'T' ? 'selected' : ''}" data-team="T">
          <div class="card-title t-text">TERRORISTS</div>
          <div class="card-sub">Breach sites & plant C4</div>
        </div>
      </div>
      <div class="grid-2" style="margin-top:8px; grid-template-columns: repeat(4, 1fr);">
        ${['easy', 'normal', 'hard', 'expert'].map(d => `
          <div class="card ${this.selectedDifficulty === d ? 'selected' : ''}" data-diff="${d}" style="text-align:center">
            <div class="card-title">${d.toUpperCase()}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  _bindSelectorEvents() {
    this.elMenuPanel.querySelectorAll('[data-mode]').forEach(el => {
      el.addEventListener('click', () => {
        audio.playUIClick();
        this.selectedMode = el.dataset.mode;
        this.renderTab(this.activeTab);
      });
    });
    this.elMenuPanel.querySelectorAll('[data-map]').forEach(el => {
      el.addEventListener('click', () => {
        audio.playUIClick();
        this.selectedMap = el.dataset.map;
        this.renderTab(this.activeTab);
      });
    });
    this.elMenuPanel.querySelectorAll('[data-team]').forEach(el => {
      el.addEventListener('click', () => {
        audio.playUIClick();
        this.selectedTeam = el.dataset.team;
        this.renderTab(this.activeTab);
      });
    });
    this.elMenuPanel.querySelectorAll('[data-diff]').forEach(el => {
      el.addEventListener('click', () => {
        audio.playUIClick();
        this.selectedDifficulty = el.dataset.diff;
        this.renderTab(this.activeTab);
      });
    });
  }

  _renderPlayTab() {
    const unlocked = storage.profile.unlockedStage || 1;
    const completed = storage.profile.completedStages || [];
    const modes = Object.values(GAME_MODES);

    this.elMenuPanel.innerHTML = `
      <div class="panel-title">DEPLOY TO COMBAT</div>
      <div class="panel-desc">Choose any of 8 tactical modes, 5 original 3D maps, or progress through 6 campaign stages.</div>

      <div class="section-label">GAME MODE (8 MODES)</div>
      <div class="grid-2">
        ${modes.map(m => `
          <div class="card ${this.selectedMode === m.id ? 'selected' : ''}" data-mode="${m.id}">
            <div class="card-title">${m.name}</div>
            <div class="card-sub">${m.description}</div>
          </div>
        `).join('')}
      </div>

      ${this._renderMapSelectorHtml()}
      ${this._renderTeamAndDiffHtml()}

      <button class="btn-primary" id="btn-deploy-now">DEPLOY NOW</button>

      <div class="section-label" style="margin-top:20px;">PROGRESSION STAGES (6 CAMPAIGN OPERATIONS)</div>
      <div class="grid-2">
        ${PROGRESSION_STAGES.map(st => {
          const isUnlocked = st.stage <= unlocked;
          const isDone = completed.includes(st.stage);
          return `
            <div class="card ${isUnlocked ? '' : 'locked'}" data-stage="${st.stage}">
              <div class="card-title">${st.name}</div>
              <div class="card-sub">${st.objective}</div>
              <div class="card-tag ${isDone ? 'done' : ''}">${isDone ? '✓ COMPLETED' : (isUnlocked ? st.reward : '🔒 LOCKED')}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    this._bindSelectorEvents();
    document.getElementById('btn-deploy-now').addEventListener('click', () => this._launchMatch());
    this.elMenuPanel.querySelectorAll('[data-stage]').forEach(el => {
      el.addEventListener('click', () => {
        const stNum = Number(el.dataset.stage);
        if (stNum > unlocked) return;
        audio.playUIClick();
        const st = PROGRESSION_STAGES.find(s => s.stage === stNum);
        this._launchMatch({ modeId: st.modeId, mapId: st.mapId, difficulty: st.difficulty, stageNumber: stNum });
      });
    });
  }

  _renderModePresetTab(modeId, title, desc) {
    this.selectedMode = modeId;
    this.elMenuPanel.innerHTML = `
      <div class="panel-title">${title}</div>
      <div class="panel-desc">${desc}</div>
      ${this._renderMapSelectorHtml()}
      ${this._renderTeamAndDiffHtml()}
      <button class="btn-primary" id="btn-launch-preset">START ${title}</button>
    `;
    this._bindSelectorEvents();
    document.getElementById('btn-launch-preset').addEventListener('click', () => this._launchMatch({ modeId }));
  }

  _renderDeathmatchTab() {
    if (this.selectedMode !== 'deathmatch' && this.selectedMode !== 'tdm') {
      this.selectedMode = 'deathmatch';
    }
    this.elMenuPanel.innerHTML = `
      <div class="panel-title">DEATHMATCH ARENA</div>
      <div class="panel-desc">High-intensity respawn combat to sharpen gunplay and map control.</div>
      <div class="section-label">SELECT VARIANT</div>
      <div class="grid-2">
        <div class="card ${this.selectedMode === 'deathmatch' ? 'selected' : ''}" data-mode="deathmatch">
          <div class="card-title">Free-For-All Deathmatch</div>
          <div class="card-sub">Solo respawn combat. First to 25 kills wins.</div>
        </div>
        <div class="card ${this.selectedMode === 'tdm' ? 'selected' : ''}" data-mode="tdm">
          <div class="card-title">Team Deathmatch (5v5)</div>
          <div class="card-sub">Squad respawn warfare. First team to 35 kills wins.</div>
        </div>
      </div>
      ${this._renderMapSelectorHtml()}
      ${this._renderTeamAndDiffHtml()}
      <button class="btn-primary" id="btn-launch-dm">ENTER DEATHMATCH</button>
    `;
    this._bindSelectorEvents();
    document.getElementById('btn-launch-dm').addEventListener('click', () => this._launchMatch());
  }

  _renderPracticeTab() {
    const practiceModes = ['practice', 'aim_training', 'survival', 'offline_bots', 'bomb_defusal'];
    if (!practiceModes.includes(this.selectedMode)) this.selectedMode = 'aim_training';
    this.elMenuPanel.innerHTML = `
      <div class="panel-title">TRAINING & TACTICAL DRILLS</div>
      <div class="panel-desc">Practice aim flicks, test every weapon, or endure Survival waves.</div>
      <div class="section-label">TRAINING MODE</div>
      <div class="grid-2">
        ${practiceModes.map(id => {
          const m = GAME_MODES[id];
          return `
            <div class="card ${this.selectedMode === id ? 'selected' : ''}" data-mode="${id}">
              <div class="card-title">${m.name}</div>
              <div class="card-sub">${m.description}</div>
            </div>
          `;
        }).join('')}
      </div>
      ${this._renderMapSelectorHtml()}
      ${this._renderTeamAndDiffHtml()}
      <button class="btn-primary" id="btn-launch-prac">START SESSION</button>
    `;
    this._bindSelectorEvents();
    document.getElementById('btn-launch-prac').addEventListener('click', () => this._launchMatch());
  }

  _renderWeaponsTab() {
    const p = storage.profile;
    this.elMenuPanel.innerHTML = `
      <div class="panel-title">TACTICAL ARSENAL (18 WEAPONS)</div>
      <div class="panel-desc">Click any weapon to inspect it in the 3D showcase and equip it to your starting loadout.</div>
      <div class="grid-2">
        ${WEAPON_LIST.map(w => {
          const equipped = w.id === p.equippedPrimary || w.id === p.equippedSecondary || w.id === p.equippedGrenade;
          const dmgPct = Math.min(100, Math.round(((w.damage || 30) / 115) * 100));
          const rofPct = Math.min(100, Math.round(((w.fireRate || 200) / 850) * 100));
          return `
            <div class="card ${equipped ? 'selected' : ''}" data-wep="${w.id}">
              <div class="card-title">${w.name} <span style="color:var(--muted);font-size:10px">[${w.category.toUpperCase()}]</span></div>
              <div class="card-sub">${w.desc}</div>
              <div class="card-sub" style="margin-top:6px;">DMG ${w.damage || 0} • MAG ${w.magSize || 1} • $${w.cost}</div>
              <div class="stat-bar"><div class="stat-fill" style="width:${dmgPct}%"></div></div>
              <div class="stat-bar"><div class="stat-fill" style="width:${rofPct}%;background:var(--ct-color)"></div></div>
              ${equipped ? '<div class="card-tag done">EQUIPPED</div>' : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;

    this.elMenuPanel.querySelectorAll('[data-wep]').forEach(el => {
      el.addEventListener('click', () => {
        audio.playUIClick();
        const w = WEAPONS[el.dataset.wep];
        if (!w) return;
        if (w.slot === 1) storage.profile.equippedPrimary = w.id;
        else if (w.slot === 2) storage.profile.equippedSecondary = w.id;
        else if (w.slot === 4) storage.profile.equippedGrenade = w.id;
        storage.save();
        this.engine.refreshMenuShowcaseWeapon(w.id);
        this.renderTab('weapons');
      });
    });
  }

  _renderInventoryTab() {
    const p = storage.profile;
    this.elMenuPanel.innerHTML = `
      <div class="panel-title">ARMORY INVENTORY & SKINS</div>
      <div class="panel-desc">Customize weapon finishes. Earn XP in matches to unlock rare tactical finishes.</div>

      <div class="section-label">CURRENT LOADOUT</div>
      <div class="grid-3">
        <div class="card"><div class="card-sub">PRIMARY</div><div class="card-title">${WEAPONS[p.equippedPrimary]?.name}</div></div>
        <div class="card"><div class="card-sub">SIDEARM</div><div class="card-title">${WEAPONS[p.equippedSecondary]?.name}</div></div>
        <div class="card"><div class="card-sub">UTILITY</div><div class="card-title">${WEAPONS[p.equippedGrenade]?.name}</div></div>
      </div>

      <div class="section-label">WEAPON FINISHES</div>
      <div class="grid-2">
        ${Object.entries(WEAPON_SKINS).map(([id, sk]) => {
          const unlocked = p.unlockedSkins.includes(id);
          const selected = p.selectedSkin === id;
          const hex = '#' + sk.primary.toString(16).padStart(6, '0');
          return `
            <div class="card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-skin="${id}">
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="width:26px;height:26px;border-radius:4px;background:${hex};border:1px solid rgba(255,255,255,0.3)"></span>
                <div>
                  <div class="card-title">${sk.name}</div>
                  <div class="card-sub">${unlocked ? (selected ? 'ACTIVE FINISH' : 'Click to equip') : 'Unlock via XP'}</div>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    this.elMenuPanel.querySelectorAll('[data-skin]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.dataset.skin;
        if (!p.unlockedSkins.includes(id)) return;
        audio.playUIClick();
        storage.profile.selectedSkin = id;
        storage.save();
        this.engine.refreshMenuShowcaseWeapon(null, id);
        this.renderTab('inventory');
      });
    });
  }

  _renderSettingsTab() {
    const s = storage.settings;
    const ch = s.crosshair;
    const kb = s.keyBindings;

    this.elMenuPanel.innerHTML = `
      <div class="panel-title">SYSTEM SETTINGS</div>
      <div class="panel-desc">All preferences are saved automatically to LocalStorage.</div>

      <div class="section-label">VIDEO & GRAPHICS</div>
      <div class="setting-row"><span>Graphics Quality</span>
        <select id="set-gfx">
          ${['low', 'medium', 'high', 'ultra'].map(v => `<option value="${v}" ${s.graphicsQuality === v ? 'selected' : ''}>${v.toUpperCase()}</option>`).join('')}
        </select>
      </div>
      <div class="setting-row"><span>Resolution Scale</span>
        <select id="set-res">
          ${[0.5, 0.75, 1.0].map(v => `<option value="${v}" ${s.resolutionScale === v ? 'selected' : ''}>${Math.round(v * 100)}%</option>`).join('')}
        </select>
      </div>
      <div class="setting-row"><span>Shadow Quality</span>
        <select id="set-shadow">
          ${['off', 'low', 'medium', 'high'].map(v => `<option value="${v}" ${s.shadowQuality === v ? 'selected' : ''}>${v.toUpperCase()}</option>`).join('')}
        </select>
      </div>
      <div class="setting-row"><span>Map Lighting (Day / Night)</span>
        <select id="set-tod">
          <option value="day" ${s.timeOfDay === 'day' ? 'selected' : ''}>DAYLIGHT</option>
          <option value="night" ${s.timeOfDay === 'night' ? 'selected' : ''}>NIGHT OPS</option>
        </select>
      </div>
      <div class="setting-row"><span>Show FPS Counter</span>
        <input type="checkbox" id="set-fps" ${s.showFps ? 'checked' : ''} />
      </div>
      <div class="setting-row"><span>Fullscreen Mode</span>
        <button class="btn-secondary" id="btn-fullscreen">TOGGLE FULLSCREEN</button>
      </div>

      <div class="section-label">CONTROLS & AUDIO</div>
      <div class="setting-row"><span>Mouse Sensitivity (${s.mouseSensitivity.toFixed(2)})</span>
        <input type="range" id="set-sens" min="0.2" max="3.0" step="0.05" value="${s.mouseSensitivity}" />
      </div>
      <div class="setting-row"><span>Master Volume (${Math.round(s.masterVolume * 100)}%)</span>
        <input type="range" id="set-vol-master" min="0" max="1" step="0.05" value="${s.masterVolume}" />
      </div>
      <div class="setting-row"><span>SFX Volume (${Math.round(s.sfxVolume * 100)}%)</span>
        <input type="range" id="set-vol-sfx" min="0" max="1" step="0.05" value="${s.sfxVolume}" />
      </div>
      <div class="setting-row"><span>Music Volume (${Math.round(s.musicVolume * 100)}%)</span>
        <input type="range" id="set-vol-music" min="0" max="1" step="0.05" value="${s.musicVolume}" />
      </div>

      <div class="section-label">CROSSHAIR CUSTOMIZATION</div>
      <div class="setting-row"><span>Crosshair Color</span>
        <input type="color" id="set-ch-color" value="${ch.color}" />
      </div>
      <div class="setting-row"><span>Crosshair Size (${ch.size}px)</span>
        <input type="range" id="set-ch-size" min="3" max="18" step="1" value="${ch.size}" />
      </div>
      <div class="setting-row"><span>Crosshair Gap (${ch.gap}px)</span>
        <input type="range" id="set-ch-gap" min="0" max="12" step="1" value="${ch.gap}" />
      </div>
      <div class="setting-row"><span>Center Dot</span>
        <input type="checkbox" id="set-ch-dot" ${ch.dot ? 'checked' : ''} />
      </div>

      <div class="section-label">KEY BINDINGS (CLICK TO REBIND)</div>
      <div class="grid-2">
        ${Object.entries(kb).map(([act, code]) => `
          <div class="setting-row" style="padding:4px 8px;background:rgba(255,255,255,0.03);border-radius:4px;">
            <span>${act.toUpperCase()}</span>
            <button class="btn-secondary" data-rebind="${act}">${this.rebindingAction === act ? 'PRESS KEY...' : code}</button>
          </div>
        `).join('')}
      </div>

      <button class="btn-secondary" id="btn-reset-settings" style="margin-top:14px;width:100%;">RESET DEFAULTS</button>
    `;

    const bind = (id, fn) => document.getElementById(id).addEventListener('change', fn);
    bind('set-gfx', e => { storage.updateSettings({ graphicsQuality: e.target.value }); this.engine.applyGraphicsSettings(); });
    bind('set-res', e => { storage.updateSettings({ resolutionScale: Number(e.target.value) }); this.engine.applyGraphicsSettings(); });
    bind('set-shadow', e => { storage.updateSettings({ shadowQuality: e.target.value }); this.engine.applyGraphicsSettings(); });
    bind('set-tod', e => storage.updateSettings({ timeOfDay: e.target.value }));
    bind('set-fps', e => storage.updateSettings({ showFps: e.target.checked }));
    bind('set-sens', e => { storage.updateSettings({ mouseSensitivity: Number(e.target.value) }); this.renderTab('settings'); });
    bind('set-vol-master', e => { storage.updateSettings({ masterVolume: Number(e.target.value) }); audio.updateVolumes(); this.renderTab('settings'); });
    bind('set-vol-sfx', e => { storage.updateSettings({ sfxVolume: Number(e.target.value) }); this.renderTab('settings'); });
    bind('set-vol-music', e => { storage.updateSettings({ musicVolume: Number(e.target.value) }); audio.updateVolumes(); this.renderTab('settings'); });
    bind('set-ch-color', e => { storage.updateCrosshair({ color: e.target.value }); this.applyCrosshairStyle(); });
    bind('set-ch-size', e => { storage.updateCrosshair({ size: Number(e.target.value) }); this.applyCrosshairStyle(); this.renderTab('settings'); });
    bind('set-ch-gap', e => { storage.updateCrosshair({ gap: Number(e.target.value) }); this.applyCrosshairStyle(); this.renderTab('settings'); });
    bind('set-ch-dot', e => { storage.updateCrosshair({ dot: e.target.checked }); this.applyCrosshairStyle(); });

    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    });
    document.getElementById('btn-reset-settings').addEventListener('click', () => {
      storage.resetSettings();
      this.engine.applyGraphicsSettings();
      this.applyCrosshairStyle();
      this.renderTab('settings');
    });
    this.elMenuPanel.querySelectorAll('[data-rebind]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.rebindingAction = btn.dataset.rebind;
        this.renderTab('settings');
      });
    });
  }

  _renderProfileTab() {
    const p = storage.profile;
    const kd = p.deaths > 0 ? (p.kills / p.deaths).toFixed(2) : p.kills.toFixed(2);
    const hsRate = p.kills > 0 ? Math.round((p.headshots / p.kills) * 100) : 0;

    this.elMenuPanel.innerHTML = `
      <div class="panel-title">OPERATOR PROFILE</div>
      <div class="panel-desc">Track your competitive rank, combat statistics, and campaign progress.</div>

      <div class="setting-row">
        <span>Operator Callsign</span>
        <div style="display:flex;gap:6px;">
          <input type="text" id="input-callsign" value="${p.callsign}" maxlength="16" />
          <button class="btn-secondary" id="btn-save-callsign">SAVE</button>
        </div>
      </div>

      <div class="grid-3" style="margin-top:14px;">
        <div class="card"><div class="card-sub">RANK</div><div class="card-title" style="color:var(--accent)">${p.rank}</div></div>
        <div class="card"><div class="card-sub">LEVEL / XP</div><div class="card-title">LVL ${p.level} (${p.xp} XP)</div></div>
        <div class="card"><div class="card-sub">K/D RATIO</div><div class="card-title">${kd}</div></div>
        <div class="card"><div class="card-sub">TOTAL KILLS</div><div class="card-title">${p.kills}</div></div>
        <div class="card"><div class="card-sub">HEADSHOT %</div><div class="card-title">${hsRate}%</div></div>
        <div class="card"><div class="card-sub">MATCH WINS</div><div class="card-title">${p.wins} / ${p.matches}</div></div>
        <div class="card"><div class="card-sub">BOMBS PLANTED</div><div class="card-title">${p.bombsPlanted}</div></div>
        <div class="card"><div class="card-sub">BOMBS DEFUSED</div><div class="card-title">${p.bombsDefused}</div></div>
        <div class="card"><div class="card-sub">STAGES CLEARED</div><div class="card-title">${p.completedStages.length} / 6</div></div>
      </div>
    `;

    document.getElementById('btn-save-callsign').addEventListener('click', () => {
      const val = document.getElementById('input-callsign').value.trim().toUpperCase();
      if (val) {
        storage.profile.callsign = val;
        storage.save();
        this._updateTopbarProfile();
        audio.playUIClick();
      }
    });
  }

  _renderExitTab() {
    this.elMenuPanel.innerHTML = `
      <div class="panel-title">EXIT VANGUARD: TACTICAL OPS</div>
      <div class="panel-desc">Your settings, rank, unlocked stages, and loadout are safely stored in LocalStorage.</div>
      <div style="display:flex;gap:10px;margin-top:16px;">
        <button class="btn-danger" id="btn-confirm-exit" style="flex:1">CONFIRM EXIT</button>
        <button class="btn-secondary" id="btn-cancel-exit" style="flex:1">CANCEL</button>
      </div>
    `;
    document.getElementById('btn-cancel-exit').addEventListener('click', () => this.renderTab('play'));
    document.getElementById('btn-confirm-exit').addEventListener('click', () => {
      audio.stopMenuMusic();
      this.elMenuPanel.innerHTML = `
        <div class="panel-title">SESSION TERMINATED</div>
        <div class="panel-desc">Thank you for playing VANGUARD: TACTICAL OPS. You may close this browser tab or relaunch below.</div>
        <button class="btn-primary" id="btn-relaunch">RELAUNCH GAME</button>
      `;
      document.getElementById('btn-relaunch').addEventListener('click', () => this.renderTab('play'));
    });
  }

  // ==================== IN-GAME HUD UPDATES ====================

  applyCrosshairStyle(dynamicGap = 0) {
    const ch = storage.settings.crosshair;
    const gap = ch.gap + dynamicGap;
    const len = ch.size;
    const th = ch.thickness;

    const top = document.querySelector('.ch-top');
    const bottom = document.querySelector('.ch-bottom');
    const left = document.querySelector('.ch-left');
    const right = document.querySelector('.ch-right');
    const dot = document.querySelector('.ch-dot');

    [top, bottom, left, right, dot].forEach(el => { if (el) el.style.background = ch.color; });
    top.style.cssText = `background:${ch.color};width:${th}px;height:${len}px;left:${-th / 2}px;top:${-(gap + len)}px;`;
    bottom.style.cssText = `background:${ch.color};width:${th}px;height:${len}px;left:${-th / 2}px;top:${gap}px;`;
    left.style.cssText = `background:${ch.color};height:${th}px;width:${len}px;top:${-th / 2}px;left:${-(gap + len)}px;`;
    right.style.cssText = `background:${ch.color};height:${th}px;width:${len}px;top:${-th / 2}px;left:${gap}px;`;
    dot.style.display = ch.dot ? 'block' : 'none';
  }

  updateHUD(h) {
    document.getElementById('fps-counter').classList.toggle('hidden', !storage.settings.showFps);
    document.getElementById('fps-counter').textContent = `${h.fps} FPS`;

    document.getElementById('hud-hp').textContent = h.health;
    document.getElementById('hud-hp-bar').style.width = `${h.health}%`;
    document.getElementById('hud-armor').textContent = h.armor;
    document.getElementById('hud-armor-bar').style.width = `${h.armor}%`;
    document.getElementById('hud-money').textContent = h.money;

    document.getElementById('hud-ct-score').textContent = h.ctScore;
    document.getElementById('hud-t-score').textContent = h.tScore;
    document.getElementById('hud-ct-alive').textContent = h.ctAlive;
    document.getElementById('hud-t-alive').textContent = h.tAlive;

    const mins = Math.floor(h.roundTimer / 60);
    const secs = Math.floor(h.roundTimer % 60);
    document.getElementById('hud-timer').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    document.getElementById('hud-round').textContent = h.waveNumber ? `WAVE ${h.waveNumber}` : `R${h.roundNumber}`;
    document.getElementById('hud-mode-label').textContent = h.modeName;

    // Weapon & Ammo
    document.getElementById('hud-weapon-name').textContent = h.weaponName;
    document.getElementById('hud-ammo').textContent = h.weaponCategory === 'melee' ? '∞' : h.ammo;
    document.getElementById('hud-reserve').textContent = h.weaponCategory === 'melee' ? '' : h.reserve;
    document.getElementById('hud-reloading').classList.toggle('hidden', !h.isReloading);

    // Weapon slots list
    document.getElementById('hud-slots').innerHTML = [1, 2, 3, 4]
      .filter(n => h.slots[n])
      .map(n => `<div class="slot-pill ${h.activeSlot === n ? 'active' : ''}">[${n}] ${h.slots[n]}</div>`)
      .join('');

    // Bomb status & interact bar
    const bombEl = document.getElementById('bomb-status');
    bombEl.classList.toggle('hidden', !h.bombPlanted);
    if (h.bombPlanted) document.getElementById('bomb-site-id').textContent = h.bombSite || 'A';

    const intEl = document.getElementById('interact-prompt');
    if (h.interactPrompt) {
      intEl.classList.remove('hidden');
      document.getElementById('interact-text').textContent = h.interactPrompt;
      document.getElementById('interact-bar').style.width = `${Math.round(h.bombProgress * 100)}%`;
    } else {
      intEl.classList.add('hidden');
    }

    // Overlays & Scope
    document.getElementById('damage-vignette').style.opacity = h.damageFlash.toFixed(2);
    document.getElementById('flash-overlay').style.opacity = h.flashAmount.toFixed(2);
    document.getElementById('sniper-scope').classList.toggle('hidden', !h.isScoped);
    document.getElementById('crosshair').classList.toggle('hidden', h.isScoped);

    if (storage.settings.crosshair.dynamic && !h.isScoped) {
      this.applyCrosshairStyle(Math.min(14, Math.round(h.speed * 1.4)));
    }

    const hm = document.getElementById('hitmarker');
    hm.classList.toggle('hidden', !h.hitmarker);
    hm.classList.toggle('head', h.hitmarkerHead);

    // Pointer lock hint
    document.getElementById('lock-hint').classList.toggle(
      'hidden',
      this.engine.player.pointerLocked || this.buyOpen || this.engine.state !== 'playing'
    );

    // Scoreboard table
    if (!this.elScoreboard.classList.contains('hidden')) {
      document.getElementById('sb-ct').textContent = h.ctScore;
      document.getElementById('sb-t').textContent = h.tScore;
      const renderRows = (team) => h.scoreboard
        .filter(r => r.team === team)
        .sort((a, b) => b.kills - a.kills)
        .map(r => `<tr><td>${r.name}</td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.alive ? 'ALIVE' : 'DEAD'}</td></tr>`)
        .join('');
      document.getElementById('sb-ct-body').innerHTML = renderRows('CT');
      document.getElementById('sb-t-body').innerHTML = renderRows('T');
    }

    this._renderMinimap(h.minimap, h.team);
  }

  _renderMinimap(mm, playerTeam) {
    const ctx = this.minimapCtx;
    const size = this.elMinimap.width;
    const scale = size / (mm.bounds * 2);
    const toX = x => (x + mm.bounds) * scale;
    const toY = z => (z + mm.bounds) * scale;

    ctx.fillStyle = '#0c131d';
    ctx.fillRect(0, 0, size, size);

    // Walls
    ctx.fillStyle = '#2d3b4e';
    for (const w of mm.walls) {
      ctx.fillRect(toX(w.x), toY(w.z), Math.max(2, w.w * scale), Math.max(2, w.d * scale));
    }

    // Bomb sites
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const s of mm.bombSites) {
      ctx.fillStyle = 'rgba(239,68,68,0.28)';
      ctx.beginPath();
      ctx.arc(toX(s.pos.x), toY(s.pos.z), s.radius * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f87171';
      ctx.fillText(s.id, toX(s.pos.x), toY(s.pos.z));
    }

    // Bots
    for (const b of mm.bots) {
      ctx.fillStyle = b.team === playerTeam ? '#38bdf8' : '#ef4444';
      ctx.beginPath();
      ctx.arc(toX(b.pos.x), toY(b.pos.z), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player arrow
    const px = toX(mm.playerPos.x);
    const py = toY(mm.playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-mm.playerYaw);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(4, 4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  addKillFeed(killer, victim, weaponName, isHeadshot, isPlayer) {
    const feed = document.getElementById('kill-feed');
    const div = document.createElement('div');
    div.className = 'kf-item';
    div.innerHTML = `
      <span style="color:${isPlayer ? 'var(--accent)' : 'var(--text)'};font-weight:700">${killer}</span>
      <span style="color:var(--muted)">[${weaponName}]</span>
      ${isHeadshot ? '<span class="kf-hs">⌖ HS</span>' : ''}
      <span style="color:#fca5a5">${victim}</span>
    `;
    feed.prepend(div);
    while (feed.children.length > 5) feed.lastChild.remove();
    setTimeout(() => div.remove(), 5500);
  }

  showBanner(title, sub) {
    const b = document.getElementById('round-banner');
    document.getElementById('rb-title').textContent = title;
    document.getElementById('rb-sub').textContent = sub;
    b.classList.remove('hidden');
    clearTimeout(this.bannerTimeout);
    this.bannerTimeout = setTimeout(() => b.classList.add('hidden'), 3200);
  }

  showPauseMenu(show) {
    this.elPause.classList.toggle('hidden', !show);
  }

  toggleBuyMenu(forceState = null) {
    this.buyOpen = forceState !== null ? forceState : !this.buyOpen;
    this.elBuy.classList.toggle('hidden', !this.buyOpen);
    if (this.buyOpen) {
      this.engine.player.exitPointerLock();
      this._renderBuyGrid();
    } else {
      this.engine.player.requestPointerLock();
    }
  }

  _renderBuyGrid() {
    document.getElementById('buy-money-val').textContent = this.engine.player.money;
    const grid = document.getElementById('buy-grid');
    grid.innerHTML = WEAPON_LIST.filter(w => w.id !== 'knife').map(w => {
      const canAfford = this.engine.matchConfig?.id === 'practice' || this.engine.player.money >= w.cost;
      return `
        <div class="card ${canAfford ? '' : 'locked'}" data-buy="${w.id}">
          <div class="card-title">${w.name}</div>
          <div class="card-sub">${w.category.toUpperCase()} • DMG ${w.damage || 0}</div>
          <div class="card-tag">${this.engine.matchConfig?.id === 'practice' ? 'FREE' : '$' + w.cost}</div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('[data-buy]').forEach(el => {
      el.addEventListener('click', () => {
        if (this.engine.buyWeapon(el.dataset.buy)) {
          this.toggleBuyMenu(false);
        }
      });
    });
  }

  showMatchOver(summary) {
    const resEl = document.getElementById('mo-result');
    resEl.textContent = summary.won ? 'VICTORY' : 'DEFEAT';
    resEl.classList.toggle('defeat', !summary.won);
    document.getElementById('mo-reason').textContent = summary.reason;
    document.getElementById('mo-stats').innerHTML = `
      <div><div class="card-sub">KILLS</div><div class="card-title">${summary.kills}</div></div>
      <div><div class="card-sub">DEATHS</div><div class="card-title">${summary.deaths}</div></div>
      <div><div class="card-sub">HEADSHOTS</div><div class="card-title">${summary.headshots}</div></div>
    `;
    const rewEl = document.getElementById('mo-stage-reward');
    if (summary.stageCompleted) {
      rewEl.textContent = `STAGE ${summary.stageCompleted.stage} CLEARED! ${summary.stageCompleted.reward}`;
      rewEl.classList.remove('hidden');
    } else {
      rewEl.classList.add('hidden');
    }
    this.elMatchOver.classList.remove('hidden');
  }
}
