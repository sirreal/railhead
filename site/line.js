// The railway: Morse tables, stations and the rules of a leg. No DOM access.

const CODE = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-',
  L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-',
  W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.', '=': '-...-',
};

// One station per character, in the order LCWO introduces them for the Koch method.
export const STATIONS = [
  ['K', 'Kettle'], ['M', 'Marrow'], ['U', 'Umber'], ['R', 'Rook'], ['E', 'Ember'], ['S', 'Salt Fork'], ['N', 'Needles'],
  ['A', 'Alder'], ['P', 'Pitch'], ['T', 'Tallow'], ['L', 'Lantern'], ['W', 'Wick'], ['I', 'Inkwell'], ['.', 'Full Stop'],
  ['J', 'Juniper'], ['Z', 'Zinc'], ['=', 'Parallel'], ['F', 'Flint'], ['O', 'Osier'], ['Y', 'Yarrow'], [',', 'Comma Bend'],
  ['V', 'Vesper'], ['G', 'Gantry'], ['5', '5 Mile'], ['/', 'Slash Pine'], ['Q', 'Quarry'], ['9', '9 Elms'], ['2', '2 Rivers'],
  ['H', 'Hollow'], ['3', '3 Forks'], ['8', '8 Bells'], ['B', 'Bellows'], ['?', 'Query'], ['4', '4 Corners'], ['7', '7 Sisters'],
  ['C', 'Cinder'], ['1', '1 Tree'], ['D', 'Drover'], ['6', '6 Springs'], ['0', '0 Mile'], ['X', 'Xing'],
].map(([char, name]) => ({ char, name }));

export const KOCH = STATIONS.map(s => s.char);
export const LEGS = STATIONS.length - 1;

// Leg n runs from station n to station n + 1. The character of the station ahead joins on that leg.
export const lettersFor = leg => KOCH.slice(0, leg + 2);
export const newLetters = leg => (leg === 0 ? KOCH.slice(0, 2) : [KOCH[leg + 1]]);
export const railsFor = leg => 20 + Math.floor((leg + 2) / 4);

// Tones for one character as [start, length] in seconds, at PARIS timing.
export function tones(char, wpm) {
  const dit = 1.2 / wpm;
  const out = [];
  let t = 0;
  for (const mark of CODE[char]) {
    const length = mark === '-' ? 3 * dit : dit;
    out.push([t, length]);
    t += length + dit;
  }
  return out;
}
export function duration(char, wpm) {
  const [start, length] = tones(char, wpm).at(-1);
  return start + length;
}

// Seconds the train allows per rail, besides the time the character takes to sound.
export const PACES = { slow: 6, regular: 3, express: 1.8 };
export const HEAD_START = 5;

// One attempt at a leg. Positions are in rails from the station it leaves.
export class Run {
  constructor(leg, { pace = 'regular', wpm = 20 } = {}) {
    const letters = lettersFor(leg);
    this.laid = HEAD_START;
    this.goal = HEAD_START + railsFor(leg);
    this.train = 0;
    this.right = 0;
    this.misses = [];
    const sound = letters.reduce((sum, c) => sum + duration(c, wpm), 0) / letters.length;
    this.secondsPerRail = sound + PACES[pace];
  }
  answer(sent, got) {
    if (sent === got) {
      this.right++;
      this.laid++;
      return true;
    }
    this.misses.push({ sent, got });
    this.laid--;
    return false;
  }
  advance(seconds) {
    this.train = Math.min(this.laid, this.train + seconds / this.secondsPerRail);
  }
  get arrived() { return this.laid >= this.goal; }
  get stranded() { return !this.arrived && this.train >= this.laid; }
  get accuracy() { return this.right / (this.right + this.misses.length || 1); }
  // The most frequent mix-up, or undefined.
  get worst() {
    const counts = new Map();
    for (const { sent, got } of this.misses) {
      const key = sent + got;
      counts.set(key, { sent, got, count: (counts.get(key)?.count ?? 0) + 1 });
    }
    return [...counts.values()].sort((a, b) => b.count - a.count)[0];
  }
}

// Picks the next character. New characters get at least a third of the calls, and
// characters with recent misses come up more often. No character sounds four times in a row.
export function pick(leg, missRates, recent, random = Math.random) {
  const fresh = newLetters(leg);
  const stuck = recent.length >= 3 && recent.slice(-3).every(c => c === recent.at(-1)) ? recent.at(-1) : null;
  const pool = lettersFor(leg).filter(c => c !== stuck);
  const weights = pool.map(c => 1 + 4 * (missRates[c] ?? 0));
  const total = weights.reduce((a, b) => a + b, 0);
  const i = pool.indexOf(fresh[0]);
  if (leg > 0 && i >= 0) weights[i] = Math.max(weights[i], (total - weights[i]) / 2);
  let r = random() * weights.reduce((a, b) => a + b, 0);
  return pool.find((_, n) => (r -= weights[n]) < 0) ?? pool.at(-1);
}
