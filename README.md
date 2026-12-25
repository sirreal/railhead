# Railhead

A game that teaches Morse code by ear. Play it at <https://railhead.space.fast/>.

A character sounds. Name it and one rail goes down. Get it wrong and one comes up, and the character repeats until you name it. The train keeps coming, so lay track faster than it moves. Each station adds one character in Koch order, sent at full speed from the start. 40 legs cover 26 letters, 10 digits and 5 punctuation marks.

## Rules

- A leg is 20 to 30 rails. The crew starts 5 rails ahead of the train.
- The train allows 3 seconds per rail plus the time an average character takes to sound. Slow allows 6 and Express 1.8.
- With an answer in about a second, 90% accuracy finishes most legs and guessing never does.
- Naming a character after a miss lays no rail. Another wrong key then costs only time.
- The new character makes up at least a third of the calls. Characters with recent misses come up more often.
- A leg without a mistake earns a golden spike.

Progress stays in the browser. The line menu starts any leg, for people who already know some Morse.

## Development

Static HTML, CSS and JavaScript in `site/`, with no build step. `sf.jsonc` tells Spacefast to publish only that directory. Serve it over HTTP, because browsers block modules from local files:

```sh
python3 -m http.server 8000 --directory site
```

- `line.js`: Morse tables, stations and the rules of a leg. No DOM access.
- `sound.js`: tones and effects through Web Audio.
- `scene.js`: the canvas, drawn in code with the 16 EGA colors.
- `game.js`: screens, input, saved progress and the frame loop.

## Tests

Run `npm ci` and `npm test` from `tests/`. The default browser is installed Chrome. Set `BROWSER` to `firefox` or `webkit` for a Playwright browser, or `BROWSER_PATH` to choose an executable. Set `RAILHEAD_URL` to a site URL ending in a slash to run against a deployment.
