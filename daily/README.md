# Daily challenge server

Hands out the round of the day and keeps the public list of scores. The plan is in [docs/concept-v2.md](../docs/concept-v2.md).

**Not public yet.** Scores are not checked by playing them again until that step is built, so a made-up score would stay on the list.

## Try it

```
npm run server   # this computer only, with its own databases and secret
npm run dev      # in a second terminal: the game, which passes /api on to the server
```

Nothing of this touches Cloudflare. The local secret is made once in `.dev.vars`, which Git ignores.

## Addresses

All answers are JSON and are not kept by browsers. An error is `{ "error": "<reason>" }`.

| Request | Answer |
|---|---|
| `GET /api/daily` | `{ round: { day, number, seed, token }, now, version }` |
| `GET /api/daily/board?day=2027-01-31` | The list. Without `day`: today's |
| `PUT /api/daily/score` with `{ version, name, score, throws }` | The list with this score in it |
| `DELETE /api/daily/score` | The list without this player's score |

The last two need `Authorization: Bearer <token>` and must come from the game's own page.
The list is `{ day, players, top: [{ id, name, score }], steps: [[step, players]] }`: the best 20, and how many players have a score in each step of 100 points. The game works out everybody else's place from those steps (`src/game/board.ts`).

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
| 503 | `unavailable` | The server, its secret or its database does not work |
| 507 | `full` | No more scores today |

## How it works

- `worker/daily/secret.ts`: the round follows from the day and `DAILY_SECRET`, so nobody can work out tomorrow's. It also signs the token: a random id for one device and one day, and when it was made. Neither needs a database.
- `worker/daily/store.ts`: everything the database does. One player has one row per day, and only a better score replaces it.
- `worker/daily/api.ts`: checks and answers requests.
- `src/online/`: the game's side. A score that could not be sent stays on the device and is sent again when the connection is back, or the next time the game opens that day.
- When the database fails, the round can still be played and only the list is missing. When the whole server fails, devices that already have today's round can go on. Others see a message and can play a normal game.

## What is stored

Day, random id, name, score, the second it was reached, and the throws of that round. No account, address, location or device. The id changes every day, so days cannot be linked. The address of a request only limits how often it can ask, and is not stored.

After a week everything is removed except the best ten of each day, which stay for a month. The first score of a day starts this.

## Limits

The free allowance is shared with the other projects of the Cloudflare account: 100,000 script requests, 100,000 written rows and 5 million read rows a day.

- The list takes `MAX_RECEIVED` scores a day. One new score writes about 4 rows: the score, its index, its step and the counter.
- The list is kept for a minute per data centre, so opening it mostly reads nothing.
- Places come from the steps and not from counting better scores, which would read thousands of rows per player.

## Going public

After the score check exists, and only with the owner's approval:

1. `npx wrangler d1 create buang-daily`, and put the id in `wrangler.jsonc`. Until then publishing fails on purpose.
2. `npx wrangler d1 execute buang-daily --remote --file daily/schema.sql`
3. `openssl rand -hex 32 | npx wrangler secret put DAILY_SECRET`. Nobody needs to see it. Changing it later changes the round of that day and refuses its tokens.
4. Set `FIRST_DAY` in `src/game/daily.ts` to the day of release.
5. `npm run deploy`

Raising `CHALLENGE_VERSION` also changes how the running day plays. Publish such a change shortly after midnight.
