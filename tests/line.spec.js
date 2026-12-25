const { test, expect } = require('@playwright/test');
const line = import('../site/line.js');

// A repeatable random source, so results do not vary between runs.
function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

test('K sounds as dah dit dah at 20 words per minute', async () => {
  const { tones } = await line;
  const expected = [[0, 0.18], [0.24, 0.06], [0.36, 0.18]];
  tones('K', 20).forEach((tone, i) => tone.forEach((n, j) => expect(n).toBeCloseTo(expected[i][j])));
});

test('every station is named for its character', async () => {
  const { STATIONS } = await line;
  const spoken = { '.': 'Full Stop', '=': 'Parallel', ',': 'Comma Bend', '/': 'Slash Pine', '?': 'Query' };
  expect(new Set(STATIONS.map(s => s.char)).size).toBe(41);
  for (const { char, name } of STATIONS) expect(name).toBe(spoken[char] ?? char + name.slice(1));
});

for (const [who, accuracy, least, most] of [['a guess between two letters', 0.5, 0, 0.01], ['90% accuracy', 0.9, 0.9, 1]]) {
  test(`${who} reaches the next station in ${least * 100}% to ${most * 100}% of runs`, async () => {
    const { Run } = await line;
    const random = seeded(7);
    let arrivals = 0;
    for (let i = 0; i < 500; i++) {
      const run = new Run(0);
      while (!run.arrived && !run.stranded) {
        run.advance(1.9);
        const right = run.answer('K', random() < accuracy ? 'K' : 'M');
        if (!right) run.advance(1.4);
      }
      if (run.arrived) arrivals++;
    }
    expect(arrivals / 500).toBeGreaterThanOrEqual(least);
    expect(arrivals / 500).toBeLessThanOrEqual(most);
  });
}

test('the new character gets a third of the calls and none sounds four times in a row', async () => {
  const { pick, lettersFor } = await line;
  const random = seeded(11);
  const calls = [];
  for (let i = 0; i < 3000; i++) calls.push(pick(20, {}, calls, random));
  const newest = lettersFor(20).at(-1);
  expect(calls.filter(c => c === newest).length / 3000).toBeCloseTo(1 / 3, 1);
  expect(calls.some((c, i) => i > 2 && calls.slice(i - 3, i).every(p => p === c))).toBe(false);
});

test('a missed character comes up more often', async () => {
  const { pick } = await line;
  const count = miss => {
    const random = seeded(3);
    let n = 0;
    for (let i = 0; i < 2000; i++) if (pick(20, miss, [], random) === 'R') n++;
    return n;
  };
  expect(count({ R: 1 })).toBeGreaterThan(count({}) * 2);
});
