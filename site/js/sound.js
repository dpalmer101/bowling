const ENDS_ROLL = new Set(['hit', 'gutter', 'pit']);
const hertz = note => 440 * 2 ** ((note - 69) / 12);

// Every sound is generated, so there are no audio files. Themes choose the tones and tunes.
export class Sound {
  constructor() {
    this.on = true;
    this.audio = null;
  }

  // Browsers only allow sound after a tap or key press, so this is called from those.
  unlock() {
    if (!this.on || this.paused) return;
    try {
      if (!this.audio) this.build();
    } catch {
      this.on = false; // no Web Audio here, so play silently
      return;
    }
    if (this.audio.state !== 'running') this.audio.resume().catch(() => {});
  }

  build() {
    const audio = this.audio = new AudioContext();
    const squash = audio.createDynamicsCompressor();
    this.out = audio.createGain();
    this.out.connect(squash).connect(audio.destination);
    this.out.gain.value = this.on ? 0.7 : 0;
    this.hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const samples = this.hiss.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  setPaused(paused) {
    this.paused = paused;
    if (!this.audio) return;
    if (paused) this.audio.suspend();
    else this.unlock();
  }

  setTheme({ sound }) { this.tones = sound; }

  setOn(on) {
    this.on = on;
    if (!on) this.stopRoll();
    if (this.audio) this.out.gain.value = on ? 0.7 : 0;
  }

  get ready() { return this.on && this.audio?.state === 'running'; }

  tone(frequency, { at = 0, length = 0.2, volume = 0.3, wave = this.tones.wave, slide = 1, pan = 0 } = {}) {
    const { audio } = this;
    const start = audio.currentTime + at;
    const source = audio.createOscillator();
    source.type = wave;
    source.frequency.setValueAtTime(frequency, start);
    source.frequency.exponentialRampToValueAtTime(frequency * slide, start + length);
    this.play(source, start, length, volume, pan);
  }

  noise(frequency, { at = 0, length = 0.1, volume = 0.3, sharpness = 1.5, pan = 0 } = {}) {
    const { audio } = this;
    const start = audio.currentTime + at;
    const source = audio.createBufferSource();
    source.buffer = this.hiss;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = sharpness;
    source.connect(filter);
    this.play(source, start, length, volume, pan, filter);
  }

  play(source, start, length, volume, pan, last = source) {
    const { audio } = this;
    const fade = audio.createGain();
    fade.gain.setValueAtTime(volume, start);
    fade.gain.exponentialRampToValueAtTime(0.0005, start + length);
    const side = audio.createStereoPanner();
    side.pan.value = pan;
    last.connect(fade).connect(side).connect(this.out);
    source.start(start);
    source.stop(start + length);
  }

  roll(speed) {
    if (!this.ready) return;
    this.stopRoll();
    const { audio } = this;
    const source = audio.createBufferSource();
    source.buffer = this.hiss;
    source.loop = true;
    source.playbackRate.value = 0.35 + speed / 22;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.tones.roll;
    const fade = audio.createGain();
    fade.gain.setValueAtTime(0.001, audio.currentTime);
    fade.gain.exponentialRampToValueAtTime(0.9, audio.currentTime + 0.25);
    source.connect(filter).connect(fade).connect(this.out);
    source.start();
    this.rolling = { source, fade };
    this.tone(70, { wave: 'sine', length: 0.18, volume: 0.6, slide: 0.6 });
  }

  stopRoll() {
    if (!this.rolling) return;
    const { source, fade } = this.rolling;
    this.rolling = null;
    fade.gain.setTargetAtTime(0, this.audio.currentTime, 0.06);
    source.stop(this.audio.currentTime + 0.4);
  }

  impact({ type, strength, x }) {
    // The rumble ends when the ball leaves the lane or reaches the pins.
    if (ENDS_ROLL.has(type)) this.stopRoll();
    if (!this.ready) return;
    const loud = Math.min(1, strength / 7);
    const { pin, ring, noise } = this.tones;
    const pan = Math.max(-0.8, Math.min(0.8, x * 1.4));
    const pitch = pin * (0.9 + Math.random() * 0.25);
    if (type === 'hit' || type === 'clack') {
      this.tone(pitch, { length: ring * (1 + loud), volume: 0.28 * loud, pan });
      this.noise(pitch * 2.2, { length: 0.05, volume: noise * loud, pan });
    } else if (type === 'floor' || type === 'wall') {
      this.noise(pitch * 0.5, { length: 0.07, volume: 0.35 * noise * loud, pan });
    } else if (type === 'gutter' || type === 'bumper') {
      this.tone(130, { wave: 'sine', length: 0.16, volume: 0.5, slide: 0.5, pan });
    } else if (type === 'pit') {
      this.tone(85, { wave: 'sine', length: 0.25, volume: 0.6, slide: 0.5 });
    }
  }

  pinsetter() {
    if (!this.ready) return;
    this.noise(320, { length: 0.5, volume: 0.12, sharpness: 4 });
    this.noise(480, { at: 1.25, length: 0.45, volume: 0.1, sharpness: 4 });
  }

  tune(kind) {
    const notes = this.tones[kind];
    if (!this.ready || !notes) return;
    const gap = kind === 'gutter' ? 0.2 : 0.095;
    notes.forEach((note, i) => this.tone(hertz(note), { at: 0.05 + i * gap, length: i === notes.length - 1 ? 0.6 : 0.24, volume: this.tones.tuneVolume ?? 0.24 }));
  }
}
