import { storage } from '../core/Storage.js';

// Procedural Web Audio API Sound Engine
// Synthesizes realistic gunshots, reloads, footsteps, explosions, smoke, flashbang ring,
// hitmarkers, headshot dinks, bomb beeps, UI clicks, and dark tactical ambient menu music.

class AudioManager {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.menuMusicNodes = null;
    this.menuMusicPlaying = false;
    this.ambienceNode = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this._createNoiseBuffer();
  }

  _createNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  _sfxGain(mult = 1.0) {
    const s = storage.settings;
    return Math.max(0.0001, s.masterVolume * s.sfxVolume * mult);
  }

  _musicGain(mult = 1.0) {
    const s = storage.settings;
    return Math.max(0.0001, s.masterVolume * s.musicVolume * mult);
  }

  playShot(weaponProfile, distance = 0) {
    this.init();
    if (!this.ctx || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const atten = distance > 0 ? Math.max(0.05, 1 / (1 + distance * 0.08)) : 1.0;
    const vol = this._sfxGain(atten * (weaponProfile.suppressed ? 0.45 : 0.9));

    // Noise burst for gunfire crack
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = weaponProfile.suppressed ? 'bandpass' : 'lowpass';
    const baseFreq = weaponProfile.soundFreq || 1200;
    filter.frequency.setValueAtTime(baseFreq * (weaponProfile.suppressed ? 1.6 : 2.2), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, baseFreq * 0.25), now + (weaponProfile.soundDur || 0.16));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (weaponProfile.soundDur || 0.18));

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + (weaponProfile.soundDur || 0.2) + 0.05);

    // Low-end punch oscillator
    const osc = this.ctx.createOscillator();
    osc.type = weaponProfile.category === 'sniper' ? 'sawtooth' : 'triangle';
    const punchFreq = weaponProfile.punchFreq || 140;
    osc.frequency.setValueAtTime(punchFreq, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.11);

    const ogain = this.ctx.createGain();
    ogain.gain.setValueAtTime(vol * (weaponProfile.suppressed ? 0.3 : 0.85), now);
    ogain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(ogain);
    ogain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playKnifeSlash() {
    this.init();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(500, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._sfxGain(0.45), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.16);
  }

  playReload(duration = 1.8) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Mag out click
    this._click(now + 0.08, 650, 0.25);
    // Mag in clack
    this._click(now + duration * 0.55, 920, 0.32);
    // Bolt rack
    this._click(now + duration * 0.82, 1300, 0.28);
    this._click(now + duration * 0.89, 1050, 0.24);
  }

  playEmptyClick() {
    this.init();
    if (!this.ctx) return;
    this._click(this.ctx.currentTime, 1500, 0.22);
  }

  _click(time, freq, volMult = 0.25) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.4, time + 0.04);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._sfxGain(volMult), time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  playFootstep(surface = 'concrete', isSprint = false) {
    this.init();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const freqs = { sand: 420, concrete: 650, metal: 1200, snow: 900 };
    filter.frequency.setValueAtTime((freqs[surface] || 650) + (Math.random() - 0.5) * 120, now);
    filter.Q.value = surface === 'metal' ? 4 : 1.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._sfxGain(isSprint ? 0.22 : 0.13), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.08);
  }

  playHitmarker(isHeadshot = false) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = isHeadshot ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isHeadshot ? 1950 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 1250 : 620, now + 0.065);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._sfxGain(isHeadshot ? 0.5 : 0.32), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playExplosion(distance = 0) {
    this.init();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.15, 1 / (1 + distance * 0.04));
    const vol = this._sfxGain(atten * 1.1);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 0.9);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 1.05);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(90, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.65);
    const sgain = this.ctx.createGain();
    sgain.gain.setValueAtTime(vol * 0.9, now);
    sgain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    sub.connect(sgain);
    sgain.connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + 0.72);
  }

  playFlashbangRing() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3400, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._sfxGain(0.32), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 2.45);
  }

  playSmokeHiss() {
    this.init();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1400, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._sfxGain(0.28), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 1.35);
  }

  playBombBeep(urgent = false) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(urgent ? 2800 : 2200, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._sfxGain(0.24), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playRoundStart() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [330, 440, 554].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this._sfxGain(0.25), now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.27);
    });
  }

  playVictory(won = true) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = won ? [392, 493.88, 587.33, 783.99] : [311.13, 277.18, 246.94, 196];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this._sfxGain(0.22), now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.48);
    });
  }

  playUIClick() {
    this.init();
    if (!this.ctx) return;
    this._click(this.ctx.currentTime, 1100, 0.15);
  }

  startMenuMusic() {
    this.init();
    if (!this.ctx || this.menuMusicPlaying) return;
    this.menuMusicPlaying = true;
    const now = this.ctx.currentTime;

    // Dark tactical drone pad
    const master = this.ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(this._musicGain(0.22), now + 1.5);
    master.connect(this.ctx.destination);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55; // A1

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 82.41; // E2

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    // Subtle LFO on filter
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.18;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(master);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);

    this.menuMusicNodes = { osc1, osc2, lfo, master };
  }

  stopMenuMusic() {
    if (!this.menuMusicNodes || !this.ctx) return;
    const { osc1, osc2, lfo, master } = this.menuMusicNodes;
    const now = this.ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0.0001, now + 0.4);
      osc1.stop(now + 0.45);
      osc2.stop(now + 0.45);
      lfo.stop(now + 0.45);
    } catch {
      // Ignore already stopped
    }
    this.menuMusicNodes = null;
    this.menuMusicPlaying = false;
  }

  updateVolumes() {
    if (this.menuMusicNodes && this.ctx) {
      this.menuMusicNodes.master.gain.setValueAtTime(this._musicGain(0.22), this.ctx.currentTime);
    }
  }
}

export const audio = new AudioManager();
