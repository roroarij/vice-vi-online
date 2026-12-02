import { RadioStationId, VehicleKind, WeaponId } from '../types/game';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private currentRadio: RadioStationId = 'vice_fm';
  private inVehicle = false;
  private radioStep = 0;
  private radioTimer: number | null = null;
  private muted = false;

  public unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.35;
      this.masterGain.connect(this.ctx.destination);
      this.setupContinuousLoops();
      this.startRadioSequencer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.35, this.ctx.currentTime, 0.05);
    }
  }

  private setupContinuousLoops() {
    if (!this.ctx || !this.masterGain) return;

    // Engine Rumble Loop
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 27.5;

    this.engineOsc.connect(filter);
    this.engineSubOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
    this.engineSubOsc.start();

    // Police Siren Loop (distance-modulated)
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 680;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOsc.start();
  }

  public updateVehicleAndSiren(opts: {
    inVehicle: boolean;
    vehicleKind: VehicleKind | null;
    speed: number;
    drifting: boolean;
    sirenIntensity: number; // 0..1 based on nearest active police siren
    elapsed: number;
  }) {
    this.inVehicle = opts.inVehicle;
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineSubOsc || !this.sirenGain || !this.sirenOsc) {
      return;
    }

    const now = this.ctx.currentTime;
    if (opts.inVehicle && opts.vehicleKind) {
      const absSpeed = Math.abs(opts.speed);
      if (opts.vehicleKind === 'helicopter') {
        // Helicopter rotor pulse modulation
        const pulse = 0.08 + Math.abs(Math.sin(opts.elapsed * 36)) * 0.1;
        this.engineGain.gain.setTargetAtTime(pulse, now, 0.03);
        this.engineOsc.frequency.setTargetAtTime(46 + absSpeed * 0.4, now, 0.05);
        this.engineSubOsc.frequency.setTargetAtTime(24, now, 0.05);
      } else {
        // Multi-gear RPM curve
        const gearSpeed = absSpeed % 16;
        const baseFreq = opts.vehicleKind === 'supercar' ? 68 : opts.vehicleKind === 'muscle' ? 46 : 56;
        const rpmFreq = baseFreq + gearSpeed * 6.5 + absSpeed * 1.4;
        this.engineOsc.frequency.setTargetAtTime(rpmFreq, now, 0.06);
        this.engineSubOsc.frequency.setTargetAtTime(rpmFreq * 0.5, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.08 + Math.min(0.11, absSpeed * 0.0025), now, 0.06);
      }

      if (opts.drifting && Math.random() < 0.25) {
        this.playTireScreech();
      }
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
    }

    // Police Wail Siren
    if (opts.sirenIntensity > 0.02) {
      const wail = 660 + Math.sin(opts.elapsed * 4.6) * 260;
      this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.04);
      this.sirenGain.gain.setTargetAtTime(opts.sirenIntensity * 0.085, now, 0.06);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public setRadioStation(station: RadioStationId) {
    this.currentRadio = station;
  }

  private startRadioSequencer() {
    if (this.radioTimer !== null) return;
    // 120 BPM 16th-note step sequencer (125ms per step)
    this.radioTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.muted) return;
      if (!this.inVehicle || this.currentRadio === 'off') return;
      if (this.ctx.state !== 'running') return;

      const step = this.radioStep % 16;
      this.radioStep++;
      const now = this.ctx.currentTime;

      if (this.currentRadio === 'vice_fm') {
        // 80s/VI Outrun Synthwave (Am - F - C - G)
        const prog = [55, 55, 43.65, 43.65, 65.41, 65.41, 49, 49];
        const bar = Math.floor(this.radioStep / 16) % prog.length;
        const root = prog[bar];
        // Driving 8th bassline
        if (step % 2 === 0) {
          this.synthNote(root * (step % 4 === 2 ? 2 : 1), 'sawtooth', 0.11, 0.065, 650);
        }
        // Kick on 0, 4, 8, 12 + Snare on 4, 12
        if (step % 4 === 0) this.synthKick(now, 0.09);
        if (step === 4 || step === 12) this.synthNoiseHit(0.055, 0.11);
        // Neon Arp Lead
        const arp = [4, 7, 12, 7, 16, 12, 7, 4];
        if (step % 2 === 1) {
          const semi = arp[(step >> 1) % arp.length];
          const freq = root * 4 * Math.pow(2, semi / 12);
          this.synthNote(freq, 'square', 0.14, 0.032, 1800);
        }
      } else if (this.currentRadio === 'caliente') {
        // Dembow / Tropical Latin Club
        if (step % 4 === 0) this.synthKick(now, 0.1);
        if (step === 3 || step === 6 || step === 11 || step === 14) {
          this.synthNoiseHit(0.05, 0.07);
        }
        const bassNotes = [65.41, 65.41, 77.78, 73.42];
        const root = bassNotes[Math.floor(this.radioStep / 16) % bassNotes.length];
        if (step === 0 || step === 6 || step === 10) {
          this.synthNote(root, 'triangle', 0.22, 0.09, 420);
        }
        if (step === 2 || step === 8 || step === 14) {
          this.synthNote(root * 4 * 1.25, 'sine', 0.12, 0.045, 2200);
        }
      } else if (this.currentRadio === 'leonida_bass') {
        // Dark Miami 808 Bass & Trap Hi-hats
        if (step === 0 || step === 10) this.synthKick(now, 0.13);
        if (step === 8) this.synthNoiseHit(0.065, 0.13);
        if (step % 2 === 0 || step === 13 || step === 15) {
          this.synthNoiseHit(0.02, 0.03);
        }
        if (step === 0 || step === 6 || step === 12) {
          const darkScale = [36.71, 36.71, 41.2, 38.89];
          const f = darkScale[Math.floor(this.radioStep / 16) % darkScale.length];
          this.synthNote(f, 'sawtooth', 0.28, 0.08, 280);
        }
      } else if (this.currentRadio === 'ocean_chill') {
        // Dreamy Sunset Chillwave
        if (step === 0 || step === 8) this.synthKick(now, 0.06);
        if (step === 4 || step === 12) this.synthNoiseHit(0.03, 0.08);
        if (step === 0) {
          const chords = [
            [220, 261.63, 329.63, 392],
            [174.61, 220, 261.63, 349.23],
          ];
          const ch = chords[Math.floor(this.radioStep / 16) % chords.length];
          for (const f of ch) {
            this.synthNote(f, 'sine', 0.85, 0.025, 1100);
          }
        }
      }
    }, 125);
  }

  private synthNote(
    freq: number,
    type: OscillatorType,
    dur: number,
    vol: number,
    cutoff: number
  ) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = cutoff;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private synthKick(now: number, vol: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.11);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private synthNoiseHit(vol: number, dur: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1600;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
  }

  public playShot(weapon: WeaponId, volumeScale = 1) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (weapon === 'unarmed') {
      this.synthKick(now, 0.14 * volumeScale);
      return;
    }

    const dur = weapon === 'shotgun' ? 0.28 : weapon === 'rpg' ? 0.45 : 0.14;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value =
      weapon === 'shotgun' ? 520 : weapon === 'pistol' ? 1100 : weapon === 'rpg' ? 340 : 880;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  public playExplosion(volumeScale = 1) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.85;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.55 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  public playTireScreech() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920 + Math.random() * 180, now);
    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playHorn() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.synthNote(392, 'sawtooth', 0.24, 0.11, 1400);
    this.synthNote(493.88, 'sawtooth', 0.24, 0.11, 1400);
  }

  public playCashChime() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.synthNote(880, 'triangle', 0.12, 0.1, 3000);
    setTimeout(() => this.synthNote(1318.5, 'triangle', 0.25, 0.12, 3500), 90);
  }

  public playMissionFanfare() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      setTimeout(() => this.synthNote(n, 'sawtooth', 0.36, 0.11, 2200), idx * 130);
    });
  }

  public dispose() {
    if (this.radioTimer !== null) {
      clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
