// Synthesized sound: every effect is built with WebAudio oscillators and filtered noise,
// so the game ships no audio files at all. Audio starts on the first user gesture.
export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdOn = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // A low looped noise bed for the crowd ambience.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 500;
      filter.Q.value = 0.6;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.0;
      source.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(master);
      source.start();
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || !ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ensure() || !ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t);
  }

  return {
    /** Call from any user gesture so the browser unlocks audio. */
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    kick(power) {
      noiseBurst(0.09, 0.25 + power * 0.35, 300);
      tone(120, 0.1, 'sine', 0.3 + power * 0.3, 55);
    },
    pass() {
      noiseBurst(0.06, 0.22, 700);
      tone(220, 0.07, 'triangle', 0.18, 160);
    },
    whistle(times) {
      for (let i = 0; i < times; i += 1) {
        window.setTimeout(() => tone(2350, 0.22, 'square', 0.14), i * 280);
      }
    },
    cheer(big) {
      if (!ensure() || !ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
      crowdGain.gain.linearRampToValueAtTime(big ? 0.5 : 0.28, t + 0.15);
      crowdGain.gain.exponentialRampToValueAtTime(0.05, t + (big ? 3.2 : 1.6));
      crowdOn = true;
      tone(880, 0.5, 'sine', 0.1, 1320);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.22, 990);
      window.setTimeout(() => tone(990, 0.12, 'sine', 0.2, 1320), 80);
    },
    click() {
      tone(700, 0.05, 'square', 0.12);
    },
    setCrowd(level) {
      if (!ensure() || !ctx || !crowdGain) return;
      crowdGain.gain.setTargetAtTime(level, ctx.currentTime, 0.4);
      crowdOn = level > 0.01;
    },
    get crowdOn() {
      return crowdOn;
    },
  };
}
