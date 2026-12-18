// Local WebAudio synth — no audio files, no network. Every sound is a few
// oscillators shaped at play time: card slap, lantern chime, hull thud.
'use strict';

let audioContext = null;
let muted = false;

function ensureAudioContext() {
  if (!audioContext) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) audioContext = new Ctor();
  }
  if (audioContext && audioContext.state === 'suspended') audioContext.resume();
  return audioContext;
}

function tone(freq, startOffset, duration, type, gainValue) {
  const ctx = ensureAudioContext();
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + startOffset;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(gainValue, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function playCardSlapSound() { tone(220, 0, 0.09, 'triangle', 0.12); tone(440, 0.02, 0.07, 'sine', 0.06); }
function playLanternChimeSound(chain) {
  const base = 660 + Math.min(4, chain) * 110;
  tone(base, 0, 0.22, 'sine', 0.14);
  tone(base * 1.5, 0.09, 0.28, 'sine', 0.11);
}
function playHullThudSound() { tone(90, 0, 0.25, 'sine', 0.2); tone(65, 0.05, 0.3, 'triangle', 0.14); }
function playTideFlipSound() { tone(520, 0, 0.12, 'sine', 0.07); tone(780, 0.1, 0.16, 'sine', 0.07); }
function playVictoryFanfareSound() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.14, 0.4, 'triangle', 0.13));
}
function playDefeatDroneSound() {
  [392, 330, 262].forEach((f, i) => tone(f, i * 0.2, 0.45, 'sine', 0.12));
}
function toggleMute() { muted = !muted; return muted; }
function isMuted() { return muted; }

window.LanternLedgerAudio = {
  playCardSlapSound, playLanternChimeSound, playHullThudSound,
  playTideFlipSound, playVictoryFanfareSound, playDefeatDroneSound,
  toggleMute, isMuted,
};
