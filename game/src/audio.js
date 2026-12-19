// Ridge Runner II — all sound is synthesised with WebAudio.
// Engine drone, wind and rain noise, ring chimes, the rescue beacon beep,
// stall warning, crate thump and hangar till: no audio files, no network.

export function createAudio() {
  return { ctx: null, muted: false, engine: null, wind: null, rain: null, lastBeep: 0, lastWarn: 0 };
}

/** Browsers want a user gesture first; call from the first key or click. */
export function unlockAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  const ctx = new Ctor();
  audio.ctx = ctx;
  const master = ctx.createGain();
  master.gain.value = audio.muted ? 0 : 0.9;
  master.connect(ctx.destination);
  audio.master = master;

  // Engine: two detuned saws through a lowpass, pitch follows throttle.
  const engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  const oscA = ctx.createOscillator();
  oscA.type = 'sawtooth';
  oscA.frequency.value = 62;
  const oscB = ctx.createOscillator();
  oscB.type = 'square';
  oscB.frequency.value = 31;
  oscA.connect(filter);
  oscB.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(master);
  oscA.start();
  oscB.start();
  audio.engine = { oscA, oscB, filter, gain: engineGain };

  // Wind and rain: looped filtered noise at different bands.
  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const makeNoise = (type, freq, q) => {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = type;
    band.frequency.value = freq;
    band.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(band);
    band.connect(gain);
    gain.connect(master);
    source.start();
    return { band, gain };
  };
  audio.wind = makeNoise('bandpass', 640, 0.7);
  audio.rain = makeNoise('highpass', 2400, 0.4);
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.9;
}

/** Per-frame: engine pitch, wind rush, rain hiss, beacon and stall beeps. */
export function updateAudio(audio, world, flying) {
  if (!audio.ctx || !audio.engine) return;
  const now = audio.ctx.currentTime;
  const p = world?.plane;
  const engineLevel = flying && p ? 0.05 + p.throttle * 0.085 : 0;
  audio.engine.gain.gain.setTargetAtTime(engineLevel, now, 0.12);
  if (p) {
    const rpm = 52 + p.throttle * 74 + p.speed * 0.22;
    audio.engine.oscA.frequency.setTargetAtTime(rpm, now, 0.09);
    audio.engine.oscB.frequency.setTargetAtTime(rpm / 2, now, 0.09);
    audio.engine.filter.frequency.setTargetAtTime(380 + p.throttle * 720, now, 0.1);
  }
  const windLevel = flying && p ? Math.min(0.16, Math.max(0, (p.speed - 34)) * 0.0022) : 0;
  audio.wind.gain.gain.setTargetAtTime(windLevel, now, 0.2);
  audio.wind.band.frequency.setTargetAtTime(420 + (p?.speed ?? 0) * 9, now, 0.2);
  const rainLevel = flying && world?.weather.precip === 'rain' ? 0.055 : 0;
  audio.rain.gain.gain.setTargetAtTime(rainLevel, now, 0.4);

  if (flying && world?.kind === 'rescue' && now - audio.lastBeep > 1.15 - world.signalStrength() * 0.85) {
    audio.lastBeep = now;
    blip(audio, 880 + world.signalStrength() * 520, 0.07, 'sine', 0.07);
  }
  if (flying && p?.stalled && now - audio.lastWarn > 0.55) {
    audio.lastWarn = now;
    blip(audio, 1180, 0.12, 'square', 0.045);
  }
}

function blip(audio, freq, seconds, type = 'sine', level = 0.12, slideTo = null) {
  if (!audio.ctx) return;
  const ctx = audio.ctx;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
  gain.gain.setValueAtTime(level, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start();
  osc.stop(ctx.currentTime + seconds + 0.02);
}

export const clickBlip = (audio) => blip(audio, 660, 0.06, 'triangle', 0.08);
export const ringChime = (audio) => { blip(audio, 1046, 0.22, 'sine', 0.13); blip(audio, 1568, 0.3, 'sine', 0.09); };
export const dropWhistle = (audio) => blip(audio, 1400, 0.7, 'sine', 0.05, 420);
export const shutterClick = (audio) => { blip(audio, 2400, 0.04, 'square', 0.06); blip(audio, 1700, 0.05, 'square', 0.05); };
export const buyChime = (audio) => { blip(audio, 988, 0.14, 'triangle', 0.12); blip(audio, 1319, 0.24, 'triangle', 0.12); };
export const deniedBuzz = (audio) => blip(audio, 180, 0.22, 'sawtooth', 0.07, 140);
export const fanfare = (audio) => {
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(audio, f, 0.34, 'triangle', 0.13), i * 130));
};

export function crashThud(audio) {
  if (!audio.ctx) return;
  blip(audio, 96, 0.55, 'sine', 0.3, 38);
  blip(audio, 240, 0.3, 'sawtooth', 0.1, 60);
}
