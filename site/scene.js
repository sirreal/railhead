// Draws the railway on a low-resolution canvas in the 16 EGA colors.
import { STATIONS, HEAD_START, railsFor } from './line.js';

const [BLACK, BLUE, GREEN, CYAN, RED, MAGENTA, BROWN, SILVER, GRAY, SKY, LIME, AQUA, CORAL, PINK, YELLOW, WHITE] = [
  '#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa',
  '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff',
];
const HEIGHT = 136;
const HORIZON = 84;
const TRACK = 112;
const RAIL = 14;
const STATION_X = -34;

const REGIONS = [
  { sky: [SKY, AQUA, WHITE], far: [hills, GREEN, 0.15, 10, 9], near: [hills, LIME, 0.35, 4, 5], ground: [LIME, GREEN], prop: [bush, fence, bush] },
  { sky: [CORAL, YELLOW, YELLOW], far: [mesas, RED, 0.15, 24, 0], near: [mesas, BROWN, 0.35, 10, 0], ground: [YELLOW, BROWN], prop: [cactus, rock, cactus] },
  { sky: [SKY, SKY, WHITE], far: [peaks, GRAY, 0.15, 36, 0], near: [peaks, GREEN, 0.35, 12, 0], ground: [GREEN, GRAY], prop: [bluePine, bluePine, rock] },
  { sky: [BLACK, BLACK, BLUE], night: true, far: [peaks, BLUE, 0.15, 24, 0], near: [hills, BLACK, 0.35, 7, 6], ground: [BLACK, GREEN], prop: [bluePine, cabin, bluePine] },
  { sky: [MAGENTA, CORAL, YELLOW], far: [islands, MAGENTA, 0.1, 12, 0], sea: true, ground: [YELLOW, BROWN], prop: [grass, rock, grass] },
];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const hash = n => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const mod = (a, b) => ((a % b) + b) % b;

// Rails laid on every leg before this one, so scenery continues across stations.
const STARTS = [0];
for (let leg = 0; leg < STATIONS.length; leg++) STARTS.push(STARTS[leg] + HEAD_START + railsFor(leg));

let g, canvas, width, sky, skyKey;
let camera = null;

function box(x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}

// ---- Land

function column(x, top, color) {
  box(x, top, 1, HORIZON - top, color);
}
function hills(x, wx, color, size, wobble) {
  column(x, HORIZON - size - Math.round(Math.sin(wx / 23) * wobble * 0.6 + Math.sin(wx / 61 + 2) * wobble), color);
}
function mesas(x, wx, color, size) {
  const slot = Math.floor(wx / 58);
  const inset = Math.min(mod(wx, 58), 57 - mod(wx, 58));
  const tall = hash(slot) > 0.35 ? size * (0.6 + hash(slot + 9) * 0.6) : 4;
  const top = Math.round(inset < 5 ? 3 + (inset * tall) / 7 : tall);
  column(x, HORIZON - top, color);
  if (inset >= 5 && tall > 8) box(x, HORIZON - top + 4, 1, 2, color === RED ? CORAL : YELLOW);
}
function peaks(x, wx, color, size) {
  let top = 0;
  for (const [span, shift] of [[74, 0], [46, 21]]) {
    const at = mod(wx + shift, span);
    const slot = Math.floor((wx + shift) / span) + shift;
    const tall = size * (0.5 + hash(slot) * 0.5);
    top = Math.max(top, tall * (1 - Math.abs(at / span - 0.5) * 2));
  }
  top = Math.round(top + hash(Math.floor(wx / 2)) * 2);
  column(x, HORIZON - top, color);
  if (color === GRAY && top > 20) box(x, HORIZON - top, 1, Math.min(top - 19, 5 + mod(wx, 3)), WHITE);
}
function islands(x, wx, color, size) {
  const slot = Math.floor(wx / 90);
  if (hash(slot + 4) < 0.45) return;
  const at = mod(wx, 90) / 90;
  column(x, HORIZON - Math.round(size * Math.max(0, Math.sin(at * Math.PI) - 0.35)), color);
}

function bush(x, y) {
  box(x, y - 4, 9, 4, GREEN);
  box(x + 2, y - 6, 5, 2, GREEN);
  box(x + 3, y - 5, 2, 1, YELLOW);
}
function fence(x, y) {
  for (let i = 0; i < 4; i++) box(x + i * 7, y - 6, 2, 6, BROWN);
  box(x - 2, y - 5, 27, 1, BROWN);
  box(x - 2, y - 2, 27, 1, BROWN);
}
function cactus(x, y) {
  box(x, y - 14, 3, 14, GREEN);
  box(x - 4, y - 10, 2, 5, GREEN);
  box(x - 3, y - 6, 3, 2, GREEN);
  box(x + 5, y - 12, 2, 5, GREEN);
  box(x + 3, y - 8, 3, 2, GREEN);
}
function rock(x, y) {
  box(x, y - 3, 10, 3, GRAY);
  box(x + 2, y - 5, 5, 2, SILVER);
}
function bluePine(x, y) {
  box(x + 4, y - 3, 2, 3, BROWN);
  for (let i = 0; i < 4; i++) box(x + 3 - i, y - 15 + i * 3, 4 + i * 2, 3, CYAN);
  box(x + 3, y - 15, 1, 12, BLUE);
}
function cabin(x, y) {
  box(x, y - 8, 16, 8, BROWN);
  box(x - 2, y - 11, 20, 3, GRAY);
  box(x + 3, y - 6, 4, 4, YELLOW);
  box(x + 11, y - 6, 3, 6, BLACK);
}
function grass(x, y) {
  for (let i = 0; i < 5; i++) box(x + i * 2, y - 3 - (i % 2) * 3, 1, 3 + (i % 2) * 3, GREEN);
}

function drawSky(region) {
  const { sky: colors, night } = REGIONS[region];
  sky = new OffscreenCanvas(width, HORIZON);
  const c = sky.getContext('2d');
  for (let y = 0; y < HORIZON; y++) {
    const at = (y / HORIZON) * 2;
    const [from, to] = at < 1 ? [colors[0], colors[1]] : [colors[1], colors[2]];
    for (let x = 0; x < width; x++) {
      c.fillStyle = (at % 1) * 16 > BAYER[(y % 4) * 4 + (x % 4)] + 0.5 ? to : from;
      c.fillRect(x, y, 1, 1);
    }
  }
  if (night) {
    for (let i = 0; i < width / 6; i++) {
      c.fillStyle = hash(i) > 0.7 ? WHITE : SILVER;
      c.fillRect(Math.floor(hash(i + 50) * width), Math.floor(hash(i + 90) * 50), 1, 1);
    }
  }
  c.fillStyle = night ? WHITE : YELLOW;
  if (region === 1 || region === 2) return;
  const radius = night ? 7 : 9;
  const cy = region === 4 ? 62 : 22;
  for (let y = -radius; y <= radius; y++) {
    const half = Math.floor(Math.sqrt(radius * radius - y * y));
    if (region === 4 && y > 1 && y % 3 === 0) continue;
    c.fillRect(Math.round(width * 0.8) - half, cy + y, half * 2 + 1, 1);
  }
}

function drawLand(region, cam, time) {
  const r = REGIONS[region];
  g.drawImage(sky, 0, 0);
  for (const layer of [r.far, r.near]) {
    if (!layer) continue;
    const [shape, color, speed, size, wobble] = layer;
    for (let x = 0; x < width; x++) shape(x, Math.floor(cam * speed) + x, color, size, wobble);
  }
  const [light, dark] = r.ground;
  box(0, HORIZON, width, HEIGHT - HORIZON, light);
  if (r.sea) {
    box(0, HORIZON, width, 12, BLUE);
    for (let i = 0; i < width / 9; i++) {
      const y = Math.floor(hash(i) * 11);
      box(mod(hash(i + 7) * width * 2 - cam * 0.2 + Math.sin(time + i) * 2, width), HORIZON + y, 3 + (y >> 2), 1, i % 3 ? SKY : YELLOW);
    }
  }
  const top = r.sea ? HORIZON + 12 : HORIZON;
  for (let y = top; y < HEIGHT; y++) {
    const shade = 1 - (y - top) / (HEIGHT - top);
    for (let x = mod(y * 5 - Math.floor(cam), 4) - 4; x < width; x += 4) {
      const wx = Math.floor(cam) + x;
      if (hash(wx * 3 + y * 71) < 0.18 + shade * 0.3) box(x, y, 2, 1, dark);
    }
  }
  for (let slot = Math.floor(cam / 47) - 1; slot * 47 < cam + width; slot++) {
    const kind = hash(slot + 300);
    if (kind > 0.62) continue;
    r.prop[Math.floor(kind * 4.8) % 3](Math.round(slot * 47 + hash(slot) * 20 - cam), 98 + Math.floor(hash(slot + 5) * 5));
  }
}

// ---- Lettering

// Five column bytes per glyph, top row in the lowest bit.
const FONT = {
  A: '7e1111117e', B: '7f49494936', C: '3e41414122', D: '7f4141221c', E: '7f49494941', F: '7f09090901', G: '3e4149497a',
  H: '7f0808087f', I: '00417f4100', J: '2040413f01', K: '7f08142241', L: '7f40404040', M: '7f020c027f', N: '7f0408107f',
  O: '3e4141413e', P: '7f09090906', Q: '3e4151215e', R: '7f09192946', S: '4649494931', T: '01017f0101', U: '3f4040403f',
  V: '1f2040201f', W: '3f4038403f', X: '6314081463', Y: '0708700807', Z: '6151494543',
  0: '3e5149453e', 1: '00427f4000', 2: '4261514946', 3: '2141454b31', 4: '1814127f10', 5: '2745454539', 6: '3c4a494930',
  7: '0171090503', 8: '3649494936', 9: '064949291e',
  '.': '0060600000', ',': '0050300000', '?': '0201510906', '/': '2010080402', '=': '1414141414', ' ': '0000000000',
};
function write(text, x, y, color, size = 1) {
  for (const char of text.toUpperCase()) {
    for (let col = 0; col < 5; col++) {
      const bits = parseInt(FONT[char].slice(col * 2, col * 2 + 2), 16);
      for (let row = 0; row < 7; row++) if (bits & (1 << row)) box(x + col * size, y + row * size, size, size, color);
    }
    x += 6 * size;
  }
}
const lettering = (text, size = 1) => (text.length * 6 - 1) * size;

// ---- Railway

function station({ name }, x) {
  const w = Math.max(56, lettering(name) + 14);
  const left = Math.round(x - w / 2);
  box(left - 8, TRACK - 6, w + 16, 5, SILVER);
  box(left - 8, TRACK - 2, w + 16, 1, GRAY);
  box(left, TRACK - 32, w, 26, RED);
  for (let y = TRACK - 29; y < TRACK - 8; y += 4) box(left, y, w, 1, BROWN);
  for (let i = 0; i < 8; i++) box(left - 7 + i, TRACK - 33 - i, w + 14 - i * 2, 1, i % 3 ? GRAY : BLACK);
  const middle = Math.round(x);
  box(middle - 5, TRACK - 17, 10, 11, BLACK);
  for (const at of [left + 6, left + w - 15]) {
    box(at, TRACK - 17, 9, 7, WHITE);
    box(at + 1, TRACK - 16, 7, 5, YELLOW);
    box(at + 4, TRACK - 16, 1, 5, WHITE);
  }
}

// Drawn after the train, so its smoke passes behind the name.
function sign({ name }, x) {
  const wide = lettering(name) + 6;
  const edge = Math.round(x) - (wide >> 1);
  box(edge + 4, TRACK - 44, 2, 5, BLACK);
  box(edge + wide - 6, TRACK - 44, 2, 5, BLACK);
  box(edge, TRACK - 55, wide, 11, BLACK);
  box(edge + 1, TRACK - 54, wide - 2, 9, WHITE);
  write(name, edge + 3, TRACK - 53, BLACK);
}

function rail(x, y = TRACK) {
  if (y === TRACK) box(x, y + 1, RAIL, 5, GRAY);
  box(x + 1, y + 1, 4, 4, BROWN);
  box(x + 8, y + 1, 4, 4, BROWN);
  box(x, y - 1, RAIL, 1, WHITE);
  box(x, y, RAIL, 1, SILVER);
}

function wheel(cx, cy, r, turn) {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y) + 0.3);
    box(cx - half, cy + y, half * 2 + 1, 1, BLACK);
  }
  if (r < 3) return box(cx, cy, 1, 1, SILVER);
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2;
    box(cx + Math.cos(a) * 2, cy + Math.sin(a) * 2, 1, 1, CORAL);
  }
  box(cx, cy, 1, 1, YELLOW);
}

function carriage(x, night) {
  box(x, TRACK - 21, 42, 14, night ? CYAN : BLUE);
  box(x - 1, TRACK - 23, 44, 2, SILVER);
  box(x, TRACK - 10, 42, 1, YELLOW);
  for (let i = 0; i < 5; i++) box(x + 3 + i * 8, TRACK - 19, 5, 6, i === 2 ? AQUA : YELLOW);
  box(x + 1, TRACK - 7, 40, 2, GRAY);
  box(x - 3, TRACK - 7, 4, 2, BLACK);
  for (const at of [6, 11, 31, 36]) wheel(x + at, TRACK - 4, 2, 0);
}

function train(front, turn, time, night, steam) {
  const x = Math.round(front);
  const y = TRACK;
  carriage(x - 150, night);
  carriage(x - 105, night);
  box(x - 60, y - 18, 19, 12, RED);
  box(x - 59, y - 20, 16, 2, GRAY);
  box(x - 56, y - 21, 9, 1, GRAY);
  box(x - 60, y - 9, 19, 1, YELLOW);
  box(x - 63, y - 7, 26, 2, BLACK);
  for (const at of [-56, -46]) wheel(x + at, y - 4, 2, 0);
  box(x - 38, y - 26, 13, 19, RED);
  box(x - 40, y - 28, 17, 2, GRAY);
  box(x - 35, y - 23, 7, 7, night ? YELLOW : AQUA);
  box(x - 25, y - 18, 20, 10, GRAY);
  box(x - 25, y - 17, 20, 2, SILVER);
  box(x - 20, y - 18, 1, 10, YELLOW);
  box(x - 13, y - 18, 1, 10, YELLOW);
  box(x - 7, y - 18, 3, 10, BLACK);
  box(x - 20, y - 21, 5, 3, YELLOW);
  box(x - 11, y - 25, 4, 7, GRAY);
  box(x - 13, y - 28, 8, 3, RED);
  box(x - 4, y - 21, 3, 4, YELLOW);
  if (night) for (let i = 0; i < 26; i += 2) for (let j = -(i >> 2); j <= i >> 2; j += 2) box(x + i, y - 19 + j, 1, 1, YELLOW);
  box(x - 38, y - 8, 34, 2, RED);
  for (let i = 0; i < 5; i++) box(x - 4, y - 7 + i, 1 + i, 1, i % 2 ? RED : CORAL);
  wheel(x - 31, y - 5, 4, turn);
  wheel(x - 20, y - 5, 4, turn);
  wheel(x - 9, y - 3, 2, turn);
  box(x - 31 + Math.cos(turn) * 2, y - 5 + Math.sin(turn) * 2, 12, 1, SILVER);
  if (!steam) return;
  for (let i = 0; i < 7; i++) {
    const age = mod(time * 0.6 + i / 7, 1);
    const size = 2 + Math.round(age * 5);
    box(x - 10 - age * 34 - size / 2, y - 31 - age * 20 - size / 2, size, size, age > 0.6 ? SILVER : WHITE);
  }
}

const SPRITES = {
  up: ['......77', '......6.', '.44...6.', '4444..6.', '.66.66..', '.6666...', '999.....', '999.....', '999.....', '111.....', '1.1.....', '1.1.....', '8.88....'],
  down: ['........', '........', '.44.....', '4444....', '.66.....', '.66.....', '99966...', '999..66.', '999....7', '111....7', '1.1.....', '1.1.....', '8.88....'],
};
const INK = { 1: BLUE, 4: RED, 6: BROWN, 7: SILVER, 8: BLACK, 9: WHITE };
function worker(x, pose) {
  SPRITES[pose].forEach((row, y) => [...row].forEach((ink, i) => ink !== '.' && box(x + i, TRACK - 13 + y, 1, 1, INK[ink])));
}

// Poles stand every five rails. The last wire runs to the crew at the end of the track.
function wires(from, laid, cam) {
  const pole = i => i * 5 * RAIL + 7 - cam;
  const last = Math.floor(laid / 5);
  for (let i = Math.floor(from / 5) - 1; i <= last; i++) {
    const x = pole(i);
    const [endX, endY] = i === last ? [laid * RAIL + 4 - cam, TRACK - 9] : [pole(i + 1), TRACK - 40];
    for (let at = 0; at < endX - x; at += 1) {
      const part = at / (endX - x);
      box(x + at, TRACK - 40 + (endY - TRACK + 40) * part + Math.sin(part * Math.PI) * 6, 1, 1, GRAY);
    }
    box(x, TRACK - 43, 2, 42, BROWN);
    box(x - 4, TRACK - 41, 10, 1, BROWN);
    box(x - 4, TRACK - 43, 1, 2, WHITE);
    box(x + 5, TRACK - 43, 1, 2, WHITE);
  }
}

export function mount(element) {
  canvas = element;
  g = canvas.getContext('2d');
  const fit = () => {
    const css = canvas.parentElement.clientWidth;
    const device = css * devicePixelRatio;
    const tallest = Math.floor((innerHeight * 0.46 * devicePixelRatio) / HEIGHT);
    // Whole device pixels per scene pixel keep every pixel the same size.
    const scale = Math.max(1, Math.min(Math.round(device / 310), tallest));
    width = Math.ceil(device / scale);
    canvas.width = width;
    canvas.height = HEIGHT;
    canvas.style.width = `${(width * scale) / devicePixelRatio}px`;
    canvas.style.height = `${(HEIGHT * scale) / devicePixelRatio}px`;
    skyKey = null;
  };
  new ResizeObserver(fit).observe(canvas.parentElement);
  addEventListener('resize', fit);
  fit();
}

// leg, laid, train and goal come from the run. `hit` and `slip` are seconds since the last
// right and wrong answers. `calm` drops smoke and flying rails.
export function draw({ leg, laid, train: front, goal, hit, slip, time, title, calm, moving }, elapsed) {
  const region = Math.min(REGIONS.length - 1, Math.floor(leg / 8));
  if (skyKey !== region) {
    drawSky(region);
    skyKey = region;
  }
  const start = STARTS[leg];
  const target = (start + laid) * RAIL - width * 0.72;
  const far = camera === null || Math.abs(target - camera) > width * 2;
  camera = far ? target : camera + (target - camera) * (1 - Math.exp(-elapsed * 5));
  const cam = Math.round(camera);
  const { night } = REGIONS[region];

  drawLand(region, cam, time);
  box(0, TRACK + 1, width, 5, BROWN);
  for (let x = -mod(cam, 6); x < width; x += 6) box(x, TRACK + 3, 3, 1, night ? GRAY : YELLOW);
  const first = Math.floor(cam / RAIL);
  const end = start + laid;
  wires(first, end, cam);
  const stops = [[STATIONS[leg], start], [STATIONS[leg + 1], start + goal]].map(([stop, at]) => [stop, at * RAIL + STATION_X - cam]);
  for (const [stop, x] of stops) station(stop, x);
  for (let i = first; i < end; i++) {
    const dropping = !calm && i === end - 1 && hit < 0.12;
    rail(i * RAIL - cam, dropping ? TRACK - Math.round((0.12 - hit) * 120) : TRACK);
  }
  if (!calm && slip < 0.6) rail(end * RAIL - cam + slip * 60, TRACK - 60 * slip + 150 * slip * slip);
  worker(end * RAIL - cam + 3, hit < 0.15 ? 'down' : 'up');
  const turn = moving ? front * RAIL * 0.25 : 0;
  train((start + front) * RAIL - cam, turn, time, night, !calm);
  for (const [stop, x] of stops) sign(stop, x);

  if (title) {
    const size = Math.floor(width / lettering('Railhead', 1) / 1.35);
    const x = (width - lettering('Railhead', size)) >> 1;
    write('Railhead', x + 2, 18, BLUE, size);
    write('Railhead', x, 16, WHITE, size);
  }
}
