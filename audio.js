/* Crystalline Web Audio SFX + Dual-Mood Procedural BGM (Chill & Urgent Countdown) for iOS Safari & Desktop */

const STORAGE_MUSIC_ON = 'bejeweled_music_on_v1';
const STORAGE_SFX_ON = 'bejeweled_sfx_on_v1';

// Helper: MIDI note number to frequency in Hz
function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class JewelAudio {
  constructor() {
    this.ctx = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.sfxGain = null;
    this.noiseBuffer = null;

    this.musicEnabled = localStorage.getItem(STORAGE_MUSIC_ON) !== '0';
    this.sfxEnabled = localStorage.getItem(STORAGE_SFX_ON) !== '0';
    this.unlocked = false;

    // BGM Sequencer State
    this.mood = 'none'; // 'none' | 'chill' | 'urgent'
    this.timerId = null;
    this.nextNoteTime = 0;
    this.step = 0;
    this.isHidden = false;

    const unlockHandler = () => this.unlock();
    window.addEventListener('pointerdown', unlockHandler, { passive: true });
    window.addEventListener('touchstart', unlockHandler, { passive: true });
    window.addEventListener('keydown', unlockHandler, { passive: true });

    document.addEventListener('visibilitychange', () => {
      this.isHidden = document.hidden;
      if (this.isHidden) {
        this.stopScheduler();
        if (this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      } else {
        if (this.ctx && (this.musicEnabled || this.sfxEnabled)) {
          this.ctx.resume().catch(() => {});
        }
        if (this.musicEnabled && this.mood !== 'none') {
          this.startScheduler();
        }
      }
    });
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Warm low-pass filtered music bus
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 3200;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.34 : 0;

      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.ctx.destination);

      // Crisp SFX bus
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 1 : 0;
      this.sfxGain.connect(this.ctx.destination);

      // Pre-generate short white noise buffer for hi-hat / percussion ticks
      const len = Math.floor(this.ctx.sampleRate * 0.12);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended' && !this.isHidden) {
      ctx.resume().catch(() => {});
    }

    if (!this.unlocked) {
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
        this.unlocked = true;
      } catch (_) {
        // ignore
      }
    }

    if (this.musicEnabled && this.mood !== 'none' && !this.timerId && !this.isHidden) {
      this.startScheduler();
    }
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    try { localStorage.setItem(STORAGE_MUSIC_ON, this.musicEnabled ? '1' : '0'); } catch (_) {}

    const ctx = this.ensureContext();
    if (ctx && this.musicGain) {
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.34 : 0, now, 0.04);
    }

    if (this.musicEnabled) {
      this.unlock();
      if (this.mood !== 'none') this.startScheduler();
    } else {
      this.stopScheduler();
    }
    return this.musicEnabled;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    try { localStorage.setItem(STORAGE_SFX_ON, this.sfxEnabled ? '1' : '0'); } catch (_) {}

    const ctx = this.ensureContext();
    if (ctx && this.sfxGain) {
      this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? 1 : 0, ctx.currentTime);
    }
    if (this.sfxEnabled) {
      this.unlock();
      this.select();
    }
    return this.sfxEnabled;
  }

  setMusicMood(newMood) {
    if (this.mood === newMood) return;
    const prevMood = this.mood;
    this.mood = newMood;

    if (newMood === 'none') {
      this.stopScheduler();
      return;
    }

    // Play subtle urgency alert chime when shifting into final 10s
    if (prevMood === 'chill' && newMood === 'urgent' && this.sfxEnabled) {
      this.urgentAlert();
    }

    this.step = 0;
    if (this.ctx && this.musicFilter) {
      const targetCutoff = newMood === 'urgent' ? 4600 : 2800;
      this.musicFilter.frequency.setTargetAtTime(targetCutoff, this.ctx.currentTime, 0.08);
    }

    if (this.musicEnabled && !this.isHidden) {
      this.ensureContext();
      this.stopScheduler();
      this.startScheduler();
    }
  }

  startScheduler() {
    if (this.timerId || !this.ctx || !this.musicEnabled || this.mood === 'none') return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.timerId = window.setInterval(() => this.schedulerTick(), 35);
  }

  stopScheduler() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  schedulerTick() {
    if (!this.ctx || !this.musicEnabled || this.mood === 'none' || this.isHidden) return;
    const lookahead = 0.14;
    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      if (this.mood === 'chill') {
        this.scheduleChillStep(this.step, this.nextNoteTime);
        // 94 BPM eighth-note step (~0.319s)
        this.nextNoteTime += 60 / 94 / 2;
        this.step = (this.step + 1) % 32;
      } else if (this.mood === 'urgent') {
        this.scheduleUrgentStep(this.step, this.nextNoteTime);
        // 156 BPM sixteenth-note step (~0.096s)
        this.nextNoteTime += 60 / 156 / 4;
        this.step = (this.step + 1) % 64;
      } else {
        break;
      }
    }
  }

  playMusicNote(freq, startTime, duration, { type = 'sine', volume = 0.12, attack = 0.015, slideTo = null } = {}) {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  playNoiseTick(startTime, duration = 0.035, volume = 0.08, highpass = 5500) {
    if (!this.ctx || !this.noiseBuffer || !this.musicFilter) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicFilter);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }

  /* Relaxed, dreamy jewel-lounge loop (Cmaj9 -> Am9 -> Fmaj7 -> G6) */
  scheduleChillStep(step, t) {
    const bar = Math.floor(step / 8); // 0..3
    const beatStep = step % 8;        // 0..7

    const chords = [
      { bass: 48, pad: [60, 64, 67, 71], arp: [72, 76, 79, 83, 86, 83, 79, 76] }, // Cmaj9
      { bass: 45, pad: [57, 60, 64, 67], arp: [72, 76, 79, 81, 84, 81, 79, 76] }, // Am7
      { bass: 41, pad: [53, 57, 60, 64], arp: [69, 72, 76, 79, 81, 79, 76, 72] }, // Fmaj7
      { bass: 43, pad: [55, 59, 62, 64], arp: [71, 74, 79, 81, 83, 79, 74, 71] }  // G6
    ];

    const c = chords[bar];

    // Warm lush pad chord at start of each bar
    if (beatStep === 0) {
      for (const midi of c.pad) {
        this.playMusicNote(midiToFreq(midi), t, 2.45, {
          type: 'sine',
          volume: 0.055,
          attack: 0.22
        });
      }
    }

    // Gentle warm bass pulse on beats 1 and 3.5
    if (beatStep === 0 || beatStep === 5) {
      this.playMusicNote(midiToFreq(c.bass), t, 0.72, {
        type: 'triangle',
        volume: 0.13,
        attack: 0.03
      });
    }

    // Sparkling harp / celesta melody with relaxed syncopation
    const playArp = beatStep !== 3 && !(bar % 2 === 1 && beatStep === 6);
    if (playArp) {
      const note = c.arp[beatStep];
      this.playMusicNote(midiToFreq(note), t, 0.48, {
        type: 'sine',
        volume: 0.085,
        attack: 0.012
      });
      // Delicate octave shimmer on downbeats
      if (beatStep === 0 || beatStep === 4) {
        this.playMusicNote(midiToFreq(note + 12), t, 0.3, {
          type: 'sine',
          volume: 0.03,
          attack: 0.01
        });
      }
    }

    // Very soft brushed shaker on off-beats
    if (beatStep === 2 || beatStep === 6) {
      this.playNoiseTick(t, 0.04, 0.025, 6500);
    }
  }

  /* Tense, fast-paced last-10-seconds Blitz countdown track (D minor driving pulse) */
  scheduleUrgentStep(step, t) {
    const bar = Math.floor(step / 16); // 0..3
    const sub = step % 16;             // 0..15

    // Dm -> Bb -> Gm -> A7 (classic dramatic urgency progression)
    const prog = [
      { bass: 38, arp: [62, 65, 69, 74] }, // Dm
      { bass: 46, arp: [62, 65, 70, 74] }, // Bb
      { bass: 43, arp: [62, 67, 70, 74] }, // Gm
      { bass: 45, arp: [61, 64, 69, 73] }  // A7
    ];
    const p = prog[bar];

    // Heartbeat kick drum on every quarter note (0, 4, 8, 12)
    if (sub % 4 === 0) {
      this.playMusicNote(135, t, 0.12, {
        type: 'sine',
        volume: 0.24,
        attack: 0.004,
        slideTo: 42
      });
    }

    // Driving eighth-note urgent bass pulse
    if (sub % 2 === 0) {
      const accent = sub % 4 === 0 ? 0.15 : 0.1;
      const octaveBump = sub % 4 === 2 ? 12 : 0;
      this.playMusicNote(midiToFreq(p.bass + octaveBump), t, 0.14, {
        type: 'sawtooth',
        volume: accent,
        attack: 0.006
      });
    }

    // Crisp ticking countdown hi-hat every eighth + snare-ish accent on 4 & 12
    if (sub % 2 === 0) {
      this.playNoiseTick(t, 0.03, sub % 4 === 2 ? 0.09 : 0.045, 7000);
    }
    if (sub === 4 || sub === 12) {
      this.playNoiseTick(t, 0.075, 0.11, 2400);
    }

    // Urgent rising 16th-note synth arpeggio
    const arpNote = p.arp[sub % 4] + (sub >= 8 ? 12 : 0);
    this.playMusicNote(midiToFreq(arpNote), t, 0.11, {
      type: 'triangle',
      volume: sub % 4 === 0 ? 0.12 : 0.08,
      attack: 0.005
    });
  }

  /* ==================== SFX ==================== */

  sfxTone({ freq = 523.25, freqEnd = null, type = 'sine', duration = 0.14, volume = 0.1, delay = 0 }) {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  select() {
    this.sfxTone({ freq: 620, freqEnd: 780, type: 'sine', duration: 0.055, volume: 0.08 });
  }

  swap() {
    this.sfxTone({ freq: 340, freqEnd: 510, type: 'triangle', duration: 0.07, volume: 0.07 });
  }

  invalid() {
    this.sfxTone({ freq: 210, freqEnd: 145, type: 'sawtooth', duration: 0.11, volume: 0.07 });
  }

  match(combo = 1) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    const idx = Math.min(scale.length - 1, Math.max(0, combo - 1));
    const root = scale[idx];
    this.sfxTone({ freq: root, type: 'triangle', duration: 0.2, volume: 0.11 });
    this.sfxTone({ freq: root * 1.25, type: 'sine', duration: 0.23, volume: 0.09, delay: 0.045 });
    this.sfxTone({ freq: root * 1.5, type: 'sine', duration: 0.25, volume: 0.075, delay: 0.09 });
  }

  flameBlast() {
    this.sfxTone({ freq: 190, freqEnd: 46, type: 'sawtooth', duration: 0.28, volume: 0.15 });
    this.sfxTone({ freq: 440, freqEnd: 110, type: 'triangle', duration: 0.23, volume: 0.11, delay: 0.02 });
  }

  starLaser() {
    this.sfxTone({ freq: 1280, freqEnd: 320, type: 'sawtooth', duration: 0.27, volume: 0.1 });
    this.sfxTone({ freq: 880, freqEnd: 1760, type: 'sine', duration: 0.23, volume: 0.1, delay: 0.04 });
  }

  hypercube() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((n, i) => {
      this.sfxTone({ freq: n, type: 'sine', duration: 0.26, volume: 0.095, delay: i * 0.045 });
    });
  }

  specialCreate() {
    this.sfxTone({ freq: 784, freqEnd: 1568, type: 'sine', duration: 0.24, volume: 0.095 });
  }

  urgentAlert() {
    this.sfxTone({ freq: 880, type: 'triangle', duration: 0.1, volume: 0.11, delay: 0 });
    this.sfxTone({ freq: 1174.66, type: 'triangle', duration: 0.14, volume: 0.12, delay: 0.11 });
  }

  hint() {
    this.sfxTone({ freq: 880, freqEnd: 1174, type: 'sine', duration: 0.12, volume: 0.07 });
  }

  shuffle() {
    [392, 494, 587, 784].forEach((f, i) => {
      this.sfxTone({ freq: f, type: 'triangle', duration: 0.08, volume: 0.075, delay: i * 0.04 });
    });
  }

  levelUp() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((f, i) => {
      this.sfxTone({ freq: f, type: 'triangle', duration: 0.25, volume: 0.1, delay: i * 0.075 });
    });
  }

  gameOver() {
    const notes = [440, 392, 349.23, 293.66];
    notes.forEach((f, i) => {
      this.sfxTone({ freq: f, type: 'triangle', duration: 0.25, volume: 0.095, delay: i * 0.13 });
    });
  }
}

window.JewelAudio = JewelAudio;
