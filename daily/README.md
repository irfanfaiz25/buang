# Daily challenge server

Hands out the round of the day and keeps the public list of scores. The plan is in [docs/concept-v2.md](../docs/concept-v2.md).

**Not public yet.** Everything below runs on a developer's computer only, until the steps under "Going public" are done.

## Try it

```
npm run server   # this computer only, with its own databases and secret
npm run dev      # in a second terminal: the game, which passes /api on to the server
npm run check    # plays the best scores again, like GitHub will
```

The admin panel is at `/admin/` and needs no sign-in here. Nothing of this touches Cloudflare. The local secrets are made once in `.dev.vars`, which Git ignores.

## Addresses

All answers are JSON and are not kept by browsers. An error is `{ "error": "<reason>" }`.

| Request | Answer |
|---|---|
| `GET /api/daily` | `{ round: { day, number, seed, token }, now, version }` |
| `GET /api/daily/board?day=2027-01-31` | The list. Without `day`: today's |
| `PUT /api/daily/score` with `{ version, name, score, throws }` | The list with this score in it |
| `DELETE /api/daily/score` | The list without this player's score |

`PUT` and `DELETE` need `Authorization: Bearer <token>` and must come from the game's own page.
The list is `{ day, players, top: [{ id, name, score, checked }], steps: [[step, players]], leader, yesterday }`: the best 20, and how many players have a score in each step of 100 points. `checked` is 1 when the round was played again and the score is right. The game works out everybody else's place from those steps (`src/game/board.ts`). `leader` is the first of the list and `yesterday` who won the day before, each `{ name, score, best }` with their best throw, or null: see "Champions".

| Status | Reason | Meaning |
|---|---|---|
| 400 | `invalid` | Not something the game sends, or sent sooner than a round takes |
| 401 | `ticket` | The token was not made here |
| 403 | `origin` | Sent by another website |
| 404, 405 | `missing`, `method` | No such address, or not in this way |
| 409 | `outdated` | The page has older rules (`CHALLENGE_VERSION`) |
| 410 | `closed` | That day is over. Scores are taken until 10 minutes after midnight |
| 422 | `name` | Name too short, rude, or an address or phone number |
| 429 | `busy` | Too many requests from one address |
| 503 | `off` | The owner closed the list. The round can still be played |
| 503 | `unavailable` | The server, its secret or its database does not work |
| 507 | `full` | No more scores today |

For the score checker, with `Authorization: Bearer <CHECK_KEY>`:

| Request | Answer |
|---|---|
| `GET /api/daily/check` | `{ version, scores: [{ day, id, score, throws, seed }] }`: up to 25 that wait, yesterday first |
| `POST /api/daily/check` with `{ verdicts: [{ day, id, score, right, best }] }` | `{ saved }`. Also sent without verdicts, to show that the checker ran |

For the admin panel, signed in through Cloudflare Access:

| Request | Answer |
|---|---|
| `GET /admin/api?day=2027-01-31` | Everything the panel shows of today or yesterday, see `admin/messages.ts` |
| `POST /admin/api?day=…` with `{ do: "hide" \| "show", id }`, `{ do: "words", words }` or `{ do: "list", open }` | The same, after the change |

Its errors are `signin` (401), `origin` (403), `method` (405), `invalid` (400), `word` (422), `busy` (429) and `unavailable` (503).

## Checking scores

Anybody can send a made-up number, so the game sends the throws too. `daily/check.mjs` plays them again with the game's own code, for the best 50 of today and yesterday, and below every made-up score the next one comes up. GitHub runs it about every 15 minutes (`.github/workflows/check-scores.yml`). Until then a made-up score can be seen.

Honest players must never lose a score:

- First it plays the 20 rounds of `tools/same-score`. If one comes out differently, it judges nobody.
- It only judges scores played with its own `CHALLENGE_VERSION`.
- A wrong score is taken off the list, not deleted. The owner can put it back in the panel.

GitHub only holds `CHECK_KEY`. With it somebody could mark scores, but not reach the database, the secret of the rounds or any other project. The log of a public repository can be read by everybody, so it only says how many were right.
When the server cannot be reached, a run ends with a warning and the next one tries again. Other problems make it fail, and GitHub sends a mail.

## Champions

Everybody can watch the best throw of the leader and of yesterday's champion. The checker finds that throw while it plays the round, and the server keeps it as a challenge code.

- Only a checked score makes a champion, and yesterday's only counts once its list is final, 10 minutes after midnight.
- The server never gives out the other throws. With a whole round of today, somebody could send it again as their own.
- When the best throw cannot be shown alone, for example because it bounced off other trash, the next best is used.
- Hiding a player in the panel makes the next one champion.

## Admin panel

`admin/` is a page of its own that players never download. It shows when the checker last ran, and lets the owner hide and restore players, block words and close the list.

- A hidden player stays hidden that day, also with another name. Someone who clears their browser is a new player.
- A blocked word counts anywhere in a name, and hides names that are already on the list.
- Players can see a change up to a minute later, because every data centre keeps its own copy of the list.
- The page holds no data. Its address `/admin/api` checks the signature of Cloudflare Access itself (`worker/admin/sign-in.ts`), because the game can also be reached at addresses that Access does not protect.

## How it works

- `worker/daily/secret.ts`: the round follows from the day and `DAILY_SECRET`, so nobody can work out tomorrow's. It also signs the token: a random id for one device and one day, and when it was made. Neither needs a database.
- `worker/daily/store.ts`: everything the database does. One player has one row per day, and only a better score replaces it.
- `worker/daily/api.ts`: checks and answers requests.
- `src/online/`: the game's side. A score that could not be sent stays on the device and is sent again when the connection is back, or the next time the game opens that day.
- When the database fails, the round can still be played and only the list is missing. When the whole server fails, devices that already have today's round can go on. Others see a message and can play a normal game.

## What is stored

Day, random id, name, score, the second it was reached, and the throws of that round, whether the score was checked or hidden, and the best throw. The name and score of a day's winner stay visible for one more day. No account, address, location or device. The id changes every day, so days cannot be linked. The address of a request only limits how often it can ask, and is not stored.

After a week everything is removed except the best ten of each day, which stay for a month. The first score of a day starts this.

## Limits

The free allowance is shared with the other projects of the Cloudflare account: 100,000 script requests, 100,000 written rows and 5 million read rows a day.

- The list takes `MAX_RECEIVED` scores a day. One new score writes about 4 rows: the score, its index, its step and the counter. Checking one writes 1 more, and every run of the checker 1.
- The list is kept for a minute per data centre, so opening it mostly reads nothing.
- Places come from the steps and not from counting better scores, which would read thousands of rows per player.

## Going public

Only with the owner's approval:

1. Done: `npx wrangler d1 create buang-daily --location apac`, with its id in `wrangler.jsonc`.
2. Done: `npx wrangler d1 execute buang-daily --remote --file daily/schema.sql`
3. `openssl rand -hex 32 | npx wrangler secret put DAILY_SECRET`. Nobody needs to see it. Changing it later changes the round of that day and refuses its tokens.
4. A key for the checker, the same at both places without showing it: `openssl rand -hex 32 | tee >(npx wrangler secret put CHECK_KEY) | gh secret set CHECK_KEY`
5. Done: in the Cloudflare dashboard, Zero Trust, Access controls, the self-hosted application "Buang Admin" protects `buang.my.id/admin` and `buang.my.id/admin/*`. Its own policy "Buang Admin - owner only" allows only the owner's email. The team's address and the application's AUD tag are in `wrangler.jsonc`. Other projects of the account use the same team, so do not change its name, login methods, settings or their policies.
6. Set `FIRST_DAY` in `src/game/daily.ts` to the day of release.
7. `npm run deploy`, then open `/admin/` in a private window: it must ask who you are.
8. `gh variable set CHECK_SCORES --body on`, run "Check scores" once by hand at GitHub, and look in the panel whether it ran.

GitHub stops the checker after 60 days without a change in the repository. The panel then shows the last run in red. Start it again under Actions.

Raising `CHALLENGE_VERSION` also changes how the running day plays. Publish such a change shortly after midnight.
