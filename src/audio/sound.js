// All sounds are made on the spot from noise and tones. They are driven by what a frame says
// (surface and speed) and by events, so skating and replays at any speed sound alike.

const SILENCE = 0.0001;
const CHANGE_TIME = 0.03;
const NOISE_SECONDS = 2;

// The ringing tones of a hollow steel rail. They are not multiples of each other, which is what
// makes the sound metallic.
const METAL_PARTIALS = [
  { frequency: 1130, volume: 1 },
  { frequency: 1870, volume: 0.8 },
  { frequency: 2960, volume: 0.65 },
  { frequency: 4310, volume: 0.45 },
  { frequency: 6180, volume: 0.3 },
];
const METAL_RESONANCE = 38;
const CLANK_RING_SECONDS = 0.35;

const HITS = {
  pop: { frequency: 1500, q: 1.2, decay: 0.07, volume: 0.9, thump: 190 },
  catch: { frequency: 900, q: 1, decay: 0.04, volume: 0.25 },
  grind: { frequency: 2600, q: 3, decay: 0.12, volume: 0.6, thump: 320 },
  clank: { frequency: 3400, q: 6, decay: 0.09, volume: 0.5, partials: true },
  land: { frequency: 700, q: 0.8, decay: 0.13, volume: 1, thump: 110 },
  bail: { frequency: 320, q: 0.7, decay: 0.3, volume: 1, thump: 75 },
};

export class Sound {
  constructor() {
    this.context = null;
    this.isMuted = false;
  }

  /** Browsers allow sound only after a click or a key press, so this is called from one. */
  start() {
    if (this.context) {
      this.context.resume();
      return;
    }
    this.context = new AudioContext();
    this.output = this.context.createGain();
    this.output.gain.value = this.isMuted ? 0 : 0.5;
    this.output.connect(this.context.destination);
    this.noise = this.createNoise();
    this.rolling = this.createLoop('lowpass', 520, 0.8);
    // Wood sliding on steel is a dull hiss; trucks on steel make the whole rail ring.
    // Wheels pushed sideways over concrete growl.
    this.skidding = this.createLoop('bandpass', 850, 0.9);
    this.sliding = this.createLoop('bandpass', 1500, 1.4);
    this.grinding = this.createMetalLoop();
  }

  setMuted(isMuted) {
    this.isMuted = isMuted;
    if (this.context) this.output.gain.value = isMuted ? 0 : 0.5;
  }

  /** An audio track of everything that is heard, for a video. */
  createTrack() {
    if (!this.context) return null;
    const destination = this.context.createMediaStreamDestination();
    this.output.connect(destination);
    return destination.stream.getAudioTracks()[0];
  }

  createNoise() {
    const length = this.context.sampleRate * NOISE_SECONDS;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
    return buffer;
  }

  createLoop(type, frequency, q) {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = this.context.createGain();
    gain.gain.value = SILENCE;
    source.connect(filter).connect(gain).connect(this.output);
    source.start();
    return { source, gain };
  }

  /** Noise scraping through a set of sharp resonances, one for each tone of the rail. */
  createMetalLoop() {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const gain = this.context.createGain();
    gain.gain.value = SILENCE;
    const resonances = METAL_PARTIALS.map(({ frequency, volume }) => {
      const filter = this.context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = METAL_RESONANCE;
      const partial = this.context.createGain();
      // A narrow filter lets little noise through, so what is left has to be made louder.
      partial.gain.value = volume * 4;
      source.connect(filter).connect(partial).connect(gain);
      return { filter, frequency };
    });
    gain.connect(this.output);
    source.start();
    return { source, gain, resonances };
  }

  /** Speed raises the tone a little, and slow motion lowers it. */
  tuneMetal(rate, speed) {
    const pitch = rate ** 0.5 * (0.88 + speed * 0.025);
    for (const { filter, frequency } of this.grinding.resonances) {
      filter.frequency.setTargetAtTime(frequency * pitch, this.context.currentTime, CHANGE_TIME);
    }
  }

  /** The rail ringing after the trucks hit it. */
  playRing(volume, rate) {
    const now = this.context.currentTime;
    const decay = CLANK_RING_SECONDS / rate ** 0.6;
    for (const partial of METAL_PARTIALS) {
      const tone = this.context.createOscillator();
      tone.frequency.value = partial.frequency * rate ** 0.5;
      tone.connect(this.createDecay(volume * partial.volume * 0.25, decay / 2));
      tone.start(now);
      tone.stop(now + decay);
    }
  }

  /** `rate` is the playback speed: slow motion also lowers the pitch. */
  update({ surface, speed }, rate = 1) {
    if (!this.context) return;
    const loudness = Math.min(1, speed / 6) * Math.min(1, rate * 1.5);
    this.setLoop(this.rolling, surface === 'ground' ? loudness * 0.5 : 0, rate * (0.5 + speed / 9));
    this.setLoop(this.skidding, surface === 'powerslide' ? loudness * 0.9 : 0, rate);
    this.setLoop(this.sliding, surface === 'rail' ? loudness * 0.55 : 0, rate);
    this.setLoop(this.grinding, surface === 'truck' ? loudness * 0.6 : 0, rate);
    this.tuneMetal(rate, speed);
  }

  setLoop(loop, volume, rate) {
    const now = this.context.currentTime;
    loop.gain.gain.setTargetAtTime(Math.max(SILENCE, volume), now, CHANGE_TIME);
    loop.source.playbackRate.setTargetAtTime(Math.max(0.05, rate), now, CHANGE_TIME);
  }

  silence() {
    this.update({ surface: 'air', speed: 0 });
  }

  playEvent(type, rate = 1) {
    if (!this.context) return;
    const hit = HITS[type];
    const now = this.context.currentTime;
    const decay = hit.decay / rate ** 0.6;

    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.playbackRate.value = rate ** 0.6;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hit.frequency;
    filter.Q.value = hit.q;
    source.connect(filter).connect(this.createDecay(hit.volume, decay));
    source.start(now, Math.random());
    source.stop(now + decay * 2);

    if (hit.partials) this.playRing(hit.volume, rate);
    if (!hit.thump) return;
    const tone = this.context.createOscillator();
    tone.frequency.setValueAtTime(hit.thump * rate ** 0.6, now);
    tone.frequency.exponentialRampToValueAtTime(hit.thump * 0.4, now + decay);
    tone.connect(this.createDecay(hit.volume * 0.7, decay));
    tone.start(now);
    tone.stop(now + decay * 2);
  }

  createDecay(volume, decay) {
    const now = this.context.currentTime;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(SILENCE, now + decay * 2);
    gain.connect(this.output);
    return gain;
  }
}
