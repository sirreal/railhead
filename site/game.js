import { STATIONS, KOCH, LEGS, PACES, Run, lettersFor, newLetters, pick, railsFor } from './line.js';
import { sound } from './sound.js';
import * as scene from './scene.js';

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---- Saved progress

const STORE = 'railhead';
const fresh = () => ({
  leg: 0,
  // Best accuracy per finished leg, from 0 to 1. A leg without misses scores 1.
  best: {},
  // Recent share of misses per character.
  miss: {},
  pace: 'regular', wpm: 20, pitch: 600, volume: 0.7, sound: true, lamp: false,
});
let save = fresh();
try {
  save = { ...save, ...JSON.parse(localStorage.getItem(STORE)) };
} catch {}
function store() {
  try {
    localStorage.setItem(STORE, JSON.stringify(save));
  } catch {}
  Object.assign(sound, { wpm: save.wpm, pitch: save.pitch, volume: save.volume, on: save.sound });
  $('score').textContent = `${Object.keys(save.best).length}/${LEGS}`;
}

// ---- State

let run = new Run(save.leg);
// 'box' shows a message, 'play' runs the train, 'arriving' lets the train reach the platform.
let mode = 'box';
let current = null;
let listening = false;
// Set after a miss, until the player names the character that sounded.
let missed = false;
let recent = [];
let failures = 0;
let title = true;
let hit = 9;
let slip = 9;

// Game time stops with the train, so a pause also holds pending steps.
let clock = 0;
let pending = [];
const after = (seconds, step) => pending.push({ at: clock + seconds, step });

// ---- Messages

const QUIPS = [
  'The engineer looks at the ground ahead, then at you.',
  'The 4:15 to somewhere is now the 4:15 to here.',
  'You have built a very good railway, up to this point.',
  'The passengers get out to admire the view. There is a lot of view.',
  'The conductor announces an unscheduled stop.',
  'A cow walks past the locomotive. It does not hurry.',
  'The dining car reports no change in service.',
  'Someone in the second carriage asks if this is Paris.',
];
let quip = Math.floor(Math.random() * QUIPS.length);

function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const button = (label, onclick, className = '') => element('button', { type: 'button', className, onclick }, label);
const hear = char => button(`Hear ${char}`, () => sound.send(char));

function show(heading, ...content) {
  mode = 'box';
  sound.stop();
  const h2 = element('h2', { id: 'box-title', tabIndex: -1 }, heading);
  $('box').replaceChildren(h2, ...content.filter(Boolean).map(c => (typeof c === 'string' ? element('p', {}, c) : c)));
  $('box').hidden = false;
  $('play').classList.add('away');
  ($('box').querySelector('.main') ?? h2).focus({ preventScroll: true });
}
const buttons = (...all) => element('div', { className: 'buttons' }, ...all.filter(Boolean));

function play() {
  mode = 'play';
  title = false;
  $('box').hidden = true;
  $('play').classList.remove('away');
  $('play').focus({ preventScroll: true });
  scrollTo({ top: 0 });
}

function showWelcome() {
  const started = save.leg > 0 || save.best[0];
  show(
    'Lay track by ear',
    'Each letter arrives in Morse code. Name it and one rail goes down. Get it wrong and one comes up. Stay ahead of the train.',
    started ? null : 'You start with two letters. Every station adds another, until you know all 41 characters.',
    buttons(button(started ? `Continue from ${STATIONS[save.leg].name}` : 'Start', () => showStation(), 'main')),
  );
}

function showStation(result) {
  title = false;
  const chars = newLetters(save.leg);
  const next = STATIONS[save.leg + 1];
  show(
    result ? `Arrived at ${STATIONS[save.leg].name}` : `${STATIONS[save.leg].name} station`,
    result,
    result?.gold && element('p', { className: 'gold' }, 'Golden spike: no mistakes'),
    save.leg === 0
      ? 'Your first two letters are K and M. Learn each one as a single sound. Do not count the short and long parts.'
      : `Next stop: ${next.name}. It adds a new character: ${chars[0]}`,
    buttons(...chars.map(hear), button('Depart', depart, 'main')),
  );
  if (chars.length === 1) sound.send(chars[0]);
}

function goTo(leg) {
  save.leg = leg;
  store();
  run = new Run(leg, save);
  failures = 0;
}

function depart() {
  run = new Run(save.leg, save);
  recent = [];
  pending = [];
  hit = slip = 9;
  current = null;
  listening = false;
  renderKeys();
  $('ahead').textContent = STATIONS[save.leg + 1].name;
  readout('', '', 'Listen, then press the letter.');
  sound.whistle();
  play();
  after(1.3, ask);
}

// ---- A leg

function readout(glyph, state, message) {
  $('glyph').textContent = glyph;
  $('glyph').className = state;
  $('message').textContent = message;
}
function ask() {
  current = pick(save.leg, save.miss, recent);
  recent.push(current);
  listening = true;
  missed = false;
  signal();
}
function signal() {
  sound.send(current);
  dispatchEvent(new CustomEvent('railhead:signal', { detail: current }));
}
function repeat() {
  if (mode !== 'play' || !listening) return;
  pending = [];
  signal();
}

function answer(char) {
  if (mode !== 'play' || !listening || !lettersFor(save.leg).includes(char)) return;
  listening = false;
  pending = [];
  sound.stop();
  const sent = current;
  if (missed) return correct(char);
  const right = run.answer(sent, char);
  save.miss[sent] = 0.8 * (save.miss[sent] ?? 0) + (right ? 0 : 0.2);
  flash(char, right ? 'right' : 'wrong');
  if (right) {
    hit = 0;
    sound.hammer();
    readout(sent, 'right', '');
    if (run.arrived) return arrive();
    after(0.25, ask);
    return;
  }
  slip = 0;
  sound.wrong();
  readout(sent, 'wrong', `That was ${sent}, not ${char}. Press ${sent}.`);
  if (run.stranded) return;
  missed = true;
  listening = true;
  after(0.35, signal);
}
// The answer after a miss. It lays no rail, and another wrong letter costs only time.
function correct(char) {
  const right = char === current;
  flash(char, right ? 'right' : 'wrong');
  if (right) {
    readout(current, 'right', '');
    after(0.25, ask);
    return;
  }
  listening = true;
  after(0.35, signal);
}

function arrive() {
  mode = 'arriving';
  pending = [];
  sound.whistle();
  readout('', '', `The line reaches ${STATIONS[save.leg + 1].name}.`);
}
function pullIn() {
  const { accuracy, misses } = run;
  save.best[save.leg] = Math.max(save.best[save.leg] ?? 0, accuracy);
  const result = element('p', {}, `${railsFor(save.leg)} rails laid. ${misses.length
    ? `${Math.round(accuracy * 100)}% right.${mixUp()}` : ''}`);
  result.gold = misses.length === 0;
  if (save.leg === LEGS - 1) {
    store();
    return showTerminus(result);
  }
  goTo(save.leg + 1);
  showStation(result);
}
function mixUp() {
  const { worst } = run;
  return worst ? ` You heard ${worst.sent} as ${worst.got}${worst.count > 1 ? ` ${worst.count} times` : ''}.` : '';
}

function strand() {
  failures++;
  sound.stop();
  pending = [];
  listening = false;
  const { worst } = run;
  const short = run.goal - run.laid;
  quip = (quip + 1) % QUIPS.length;
  show(
    'The train has run out of track',
    QUIPS[quip],
    `${STATIONS[save.leg + 1].name} was ${short} rail${short === 1 ? '' : 's'} away.${mixUp()}`,
    buttons(
      button('Try again', depart, 'main'),
      ...(worst ? [hear(worst.sent), hear(worst.got)] : newLetters(save.leg).map(hear)),
      failures > 1 && save.pace !== 'slow' && button('Slow the train', () => {
        save.pace = 'slow';
        store();
        depart();
      }),
    ),
  );
  sound.brake();
}

function showTerminus(result) {
  show(
    'Xing, end of the line',
    result,
    'You can recognize all 41 characters by ear. The next step is to copy words and call signs as they arrive.',
    buttons(
      button('Ride a leg again', showLine, 'main'),
      button('Open Morse trainer', () => { location.href = 'https://morse.space.fast/#copy'; }),
    ),
  );
}

// ---- Pause, line and options

// Set while a menu covers a leg in progress, or the page to return to otherwise.
let back = null;
function openMenu(open) {
  if (mode === 'arriving') return;
  if (mode === 'play') {
    back = resume;
  } else if (!back) {
    const boxed = [...$('box').childNodes];
    back = () => {
      show('');
      $('box').replaceChildren(...boxed);
      $('box').querySelector('.main')?.focus({ preventScroll: true });
    };
  }
  open();
}
function goBack() {
  const step = back;
  back = null;
  step();
}
function resume() {
  play();
  if (!listening) return;
  pending = [];
  after(0.4, signal);
}
const pause = () => openMenu(() => show('Paused', `The train waits for you before ${STATIONS[save.leg + 1].name}.`,
  buttons(button('Resume', goBack, 'main'), button('Start this leg again', () => {
    back = null;
    depart();
  }))));

function showLine() {
  const stops = element('ol', { className: 'stops' });
  for (let leg = 0; leg < LEGS; leg++) {
    const best = save.best[leg];
    const state = best === 1 ? 'golden spike' : best ? `${Math.round(best * 100)}%` : 'not laid';
    const stop = button(STATIONS[leg + 1].char, () => {
      back = null;
      goTo(leg);
      title = false;
      showStation();
    }, best === 1 ? 'spike' : best ? 'laid' : '');
    stop.title = `${STATIONS[leg].name} to ${STATIONS[leg + 1].name}: ${state}`;
    stop.setAttribute('aria-label', `${STATIONS[leg + 1].char}, ${stop.title}`);
    if (leg === save.leg) stop.setAttribute('aria-current', 'step');
    stops.append(element('li', {}, stop));
  }
  show('The line', 'Each leg is named for the character it adds. Green is laid, yellow is a golden spike. Start anywhere if you already know some Morse.',
    stops, back && buttons(button('Back', goBack, 'main')));
}

function field(label, control) {
  return element('label', { className: 'field' }, label, control);
}
function select(name, options) {
  const control = element('select', { onchange: () => {
    save[name] = typeof save[name] === 'number' ? Number(control.value) : control.value;
    store();
  } }, ...options.map(([value, text]) => element('option', { value }, text)));
  control.value = save[name];
  return control;
}
function check(name, label) {
  const control = element('input', { type: 'checkbox', checked: save[name], onchange: () => {
    save[name] = control.checked;
    store();
  } });
  return element('label', { className: 'check' }, control, label);
}
function showOptions() {
  const volume = element('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value: save.volume, oninput: () => {
    save.volume = Number(volume.value);
    store();
  }, onchange: () => sound.send(KOCH[0]) });
  show('Options',
    check('sound', 'Sound'),
    check('lamp', 'Signal lamp: flash each letter beside the message'),
    field('Volume', volume),
    field('Train', select('pace', Object.keys(PACES).map(p => [p, p[0].toUpperCase() + p.slice(1)]))),
    field('Letter speed', select('wpm', [15, 18, 20, 25, 30].map(n => [n, `${n} words per minute`]))),
    field('Tone', select('pitch', [450, 500, 600, 700, 800].map(n => [n, `${n} Hz`]))),
    back === resume ? 'The train keeps its current speed until this leg ends.' : null,
    buttons(button('Done', goBack, 'main'), button('Erase progress', () => {
      show('Erase all progress?', 'This removes every finished leg from this browser. It cannot be undone.', buttons(
        button('Keep it', showOptions, 'main'),
        button('Erase', () => {
          const { best, miss } = fresh();
          Object.assign(save, { best, miss });
          back = null;
          goTo(0);
          title = true;
          showWelcome();
        }),
      ));
    })),
  );
}

// ---- Keys

const ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL=', 'ZXCVBNM,./?'];
const keys = new Map();
for (const row of ROWS) {
  $('keys').append(element('div', { className: 'row' }, ...[...row].map(char => {
    const key = button(char, () => answer(char));
    keys.set(char, key);
    return key;
  })));
}
function renderKeys() {
  const known = lettersFor(save.leg);
  for (const [char, key] of keys) key.disabled = !known.includes(char);
}
function flash(char, state) {
  const key = keys.get(char);
  key.className = state;
  setTimeout(() => { key.className = ''; }, 250);
}

addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if (event.key === 'Escape') {
    if (mode === 'play') pause();
    else if (back) goBack();
    return;
  }
  if (mode !== 'play') return;
  const char = event.key.toUpperCase();
  if (event.key === ' ') repeat();
  else if (KOCH.includes(char)) answer(char);
  else return;
  event.preventDefault();
});
$('repeat').onclick = repeat;
$('pause').onclick = pause;
$('line-button').onclick = () => openMenu(showLine);
$('options-button').onclick = () => openMenu(showOptions);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'play') pause();
});
sound.onmark = on => $('glyph').classList.toggle('lit', on && save.lamp && mode === 'play');

// ---- Loop

let last = performance.now();
function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (mode === 'play') {
    clock += elapsed;
    run.advance(elapsed);
    const due = pending.filter(p => p.at <= clock);
    pending = pending.filter(p => p.at > clock);
    due.forEach(p => p.step());
    if (run.stranded) strand();
  } else if (mode === 'arriving') {
    run.train = Math.min(run.goal, run.train + elapsed * Math.max(5, (run.goal - run.train) * 1.5));
    if (run.train === run.goal) pullIn();
  }
  hit += elapsed;
  slip += elapsed;
  const gap = Math.ceil(run.laid - run.train);
  if (mode === 'play') {
    $('gap').textContent = `${gap} rail${gap === 1 ? '' : 's'} back`;
    $('gap').className = gap < 4 ? 'near' : '';
    $('left').textContent = `${run.goal - run.laid} to go`;
  }
  scene.draw({
    leg: save.leg, laid: run.laid, train: run.train, goal: run.goal, hit, slip,
    time: now / 1000, title, calm: calm.matches, moving: mode !== 'box',
  }, elapsed);
  requestAnimationFrame(frame);
}

store();
renderKeys();
scene.mount($('scene'));
showWelcome();
requestAnimationFrame(frame);
