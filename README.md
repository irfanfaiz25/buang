# Buang!

First-person 3D trash-throwing game for the browser. See [docs/concept-v1.md](docs/concept-v1.md).

Current state: **step 4, final look**, ready for release. A 45-second round with paper, can and bag, a fan, the ibu kos event, scoring, a replay of the best throw, and links that challenge a friend to the same round. The room, its furniture, the bin, all items and the player's hands have their final look, and every round opens with two hands crumpling a failed test. Trash bounces off the furniture. Sounds are real recordings, including the voice of the ibu kos. Hits show their points at the bin, and the last item of a round lands in slow motion.

## Run

```
npm install
npm run dev
```

Open the "Local" address on this computer, or the "Network" address on a phone on the same Wi-Fi.
The daily challenge also needs its server: `npm run server` in a second terminal, see [daily/README.md](daily/README.md).
Add `?debug` to the address to see the numbers behind the last throw, or `?debug=fps` for the frame rate of every round, to check a real phone.

`npm test` checks gestures, scoring, whole rounds, replays and challenge links, and measures hit rates for simulated imperfect players.
`npm run stats` shows how many people played.
`npm run build` type-checks and builds to `dist`.

## Deploy

The game runs at https://buang.my.id as a Cloudflare Worker made of static files, plus one small script that counts visits and runs the daily challenge.

`npm run deploy` runs the tests, builds, and publishes. It needs a Wrangler login (`npx wrangler login`).
Pushing to GitHub does not publish by itself. `npx wrangler rollback` returns to the previous version.

Challenge links point at the address they were sent from. The first address, buang.fayniz.workers.dev, and www.buang.my.id lead to buang.my.id through a small script in `index.html`. When the game moves again, add the old address there and change the others in that file.

## Where things are

`src/game` has no drawing code, so tests can play whole rounds without a browser.

| Path | Purpose |
|---|---|
| `src/game/config.ts` | Every number that shapes the game. Tune here. |
| `src/game/gesture.ts` | Turns a finger or mouse flick into a throw |
| `src/game/flight.ts`, `wind.ts` | Air drag, spin, aim assist and the fan |
| `src/game/sim.ts` | Physics of the room; reports impacts, hits and misses |
| `src/game/plan.ts` | Everything random in a round, decided by its seed |
| `src/game/scoring.ts` | Points for a hit |
| `src/game/round.ts` | Rules of a round: clock, combo, bin moves, event |
| `src/game/round-log.ts` | A whole round as a list of throws, and how to play it again to check its score |
| `src/game/exact-math.ts` | Sine and the like, the same on every device. The rules must not use the browser's own |
| `src/game/replay.ts` | Finds the best throw and plays it again |
| `src/game/challenge.ts` | What a challenge contains, name cleaning, who won |
| `src/game/challenge-link.ts`, `base32.ts` | Turns a challenge into a link and safely back |
| `src/game/daily.ts` | The round of the day, its three tries, days in a row. `FIRST_DAY` is the day of number 1 |
| `src/game/storage.ts` | Best score, nickname and today's tries on this device |
| `src/game/game.ts` | Connects all of the above to input, sound and the interface |
| `src/ui/` | 3D scene, interface and player-facing text |
| `src/main.ts`, `src/boot/` | Small first script: downloads everything and shows progress on the loading screen in `index.html` |
| `src/game-start.tsx` | Starts the game once everything has arrived |
| `src/ui/assets.ts` | Unpacks the downloaded models and textures |
| `src/game/weekly.ts`, `lists.ts` | The best normal round of the week, and the names of the public lists |
| `src/ui/DailyScreen.tsx` | Which part of the daily challenge shows: `Pouch.tsx` before a try, `DailyResult.tsx` after it |
| `src/ui/BoardPanel.tsx` | Both public lists, today and this week |
| `src/ui/Prizes.tsx`, `stickers/` | The result of any round: large score and stickers that can be moved and tossed. `stickers/picture.ts` draws them as a picture to share |
| `src/ui/styles/` | One stylesheet per part. Colours, fonts and sizes are in `tokens.css`, which the admin panel uses too |
| `src/ui/scene/Opening.ts` | The two hands at the start of a round. Only a picture: a throw ends it at once |
| `src/game/finale.ts` | When the last item gets slow motion. Only slows what is drawn, never the physics steps |
| `src/ui/scene/HitBurst.tsx`, `src/ui/HitPopup.tsx` | What a hit looks like |
| `src/game/film.ts`, `src/ui/film-*.ts`, `record-film.ts` | The best throw as a video, see [docs/concept-v2.md](docs/concept-v2.md) |
| `src/ui/picture-quality.ts`, `usePicture.ts` | When a weak phone gets a lighter picture |
| `src/ui/scene/draw-everything.ts` | Prepares everything for drawing behind the loading screen |
| `src/audio/sound.ts` | What everything sounds like and how loud. Tune here |
| `src/audio/mixer.ts`, `sprite.ts` | Loads and plays the recordings, and brings the sound back after an interruption |
| `sound/` | Recordings and the script that cuts them, see [sound/README.md](sound/README.md) |
| `tools/same-score/` | Page that plays 20 rounds on a phone and compares them with Node: `npm run dev`, then open `/tools/same-score/` |
| `src/game/board.ts`, `names.ts`, `log-code.ts` | Places on the public list, names allowed on it, and a round's throws as text. Used by the game and the server |
| `src/online/` | What the game asks the server for the daily challenge and the lists, and sending a score later when there is no connection |
| `worker/stats*.ts`, `stats/` | Anonymous daily visitor numbers, see [stats/README.md](stats/README.md) |
| `worker/daily/`, `daily/` | The round of the day, the public lists and the check of their scores, see [daily/README.md](daily/README.md) |
| `admin/`, `worker/admin/` | The owner's panel: hide scores, block words, close the lists, and the statistics |
| `.github/workflows/` | Runs the tests for every pull request, and the score checker every 15 minutes |
| `art/` | Blender scripts that build those assets, see [art/README.md](art/README.md) |

## Rules to keep

- Inside a round, take randomness from `plan.ts` and time from physics ticks, never `Math.random()` or the clock. Replays, and later challenge links, depend on it.
- Links already sent must keep working. When the "golden" test fails because of an intended change, raise `CHALLENGE_VERSION` in `challenge-link.ts` and update the test's values.
- Everything in a link is untrusted. Validate it in `decodeChallenge`.
- Call `dispose()` on a `Sim`, `Round` or `Replay` when done with it. Its physics memory is not cleaned up automatically.
