// Morse tones and effects through Web Audio. Reports each mark so the page can flash a lamp.
import { tones } from './line.js';

let context, oscillator, key, master;
let timers = [];

export const sound = {
  wpm: 20,
  pitch: 600,
  volume: 0.7,
  on: true,
  onmark: () => {},

  // Browsers start audio only from a click or key press, so every handler calls this.
  wake() {
    if (!context) {
      // Lets iPhones play with the ring switch on silent.
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      context = new AudioContext();
      master = context.createGain();
      master.connect(context.destination);
      key = context.createGain();
      key.gain.value = 0;
      oscillator = context.createOscillator();
      oscillator.connect(key).connect(master);
      oscillator.start();
    }
    if (context.state !== 'running') context.resume();
    master.gain.value = this.on ? this.volume ** 2 : 0;
    oscillator.frequency.value = this.pitch;
  },

  stop() {
    timers.forEach(clearTimeout);
    timers = [];
    this.onmark(false);
    if (!context) return;
    key.gain.cancelScheduledValues(0);
    key.gain.setTargetAtTime(0, context.currentTime, 0.003);
  },

  send(char) {
    this.wake();
    this.stop();
    const lead = 0.04;
    const start = context.currentTime + lead;
    const ramp = 0.005;
    for (const [at, length] of tones(char, this.wpm)) {
      const from = start + at;
      key.gain.setValueAtTime(0, from);
      key.gain.linearRampToValueAtTime(0.8, from + ramp);
      key.gain.setValueAtTime(0.8, from + length - ramp);
      key.gain.linearRampToValueAtTime(0, from + length);
      timers.push(setTimeout(() => this.onmark(true), (lead + at) * 1000));
      timers.push(setTimeout(() => this.onmark(false), (lead + at + length) * 1000));
    }
  },

  // A note that slides from one pitch to another and fades.
  slide(type, from, to, length, level, delay = 0) {
    const start = context.currentTime + delay;
    const note = context.createOscillator();
    const fade = context.createGain();
    note.type = type;
    note.frequency.setValueAtTime(from, start);
    note.frequency.exponentialRampToValueAtTime(to, start + length);
    fade.gain.setValueAtTime(0, start);
    fade.gain.linearRampToValueAtTime(level, start + 0.01);
    fade.gain.linearRampToValueAtTime(0, start + length);
    note.connect(fade).connect(master);
    note.start(start);
    note.stop(start + length);
  },
  hammer() {
    this.wake();
    this.slide('triangle', 2100, 1700, 0.07, 0.25);
    this.slide('square', 180, 70, 0.05, 0.12);
  },
  wrong() {
    this.wake();
    this.slide('sine', 320, 160, 0.2, 0.7);
  },
  whistle() {
    this.wake();
    for (const [delay, length] of [[0, 0.25], [0.35, 0.8]])
      for (const pitch of [466, 587, 740]) this.slide('triangle', pitch, pitch * 0.97, length, 0.16, delay);
  },
  brake() {
    this.wake();
    this.slide('sawtooth', 900, 260, 0.9, 0.12);
    this.slide('square', 95, 40, 0.5, 0.2, 0.7);
  },
};
