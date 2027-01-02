# Server of the public lists

Hands out the round of the day and keeps two public lists of scores: that round (`/api/daily`), and the best normal rounds of the week (`/api/weekly`). The plan is in [docs/concept-v2.md](../docs/concept-v2.md).

The daily list is public since 2 January 2027, which is day number 1.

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
| `GET /api/weekly` | `{ week, token, now, version }`: lets a device on the list of the week |
| `GET /api/weekly/board?week=w2027-01-25` | That list, in the same form. Without `week`: this week's |
| `PUT /api/weekly/score` with `{ version, name, score, throws, seed }` | The same, and `seed` says which round it was |
| `DELETE /api/weekly/score` | The list without this player's score |

A list is named by its day, or by `w` and the Monday its week starts with. Everywhere in the server and the database that name is called `day`.

`PUT` and `DELETE` need `Authorization: Bearer <token>` and must come from the game's own page.
The list is `{ day, players, top: [{ id, name, score, checked }], steps: [[step, players]], leader, previous }`: the best 20, and how many players have a score in each step of 100 points. `checked` is 1 when the round was played again and the score is right. The game works out everybody else's place from those steps (`src/game/board.ts`). `leader` is the first of the list and `previous` who won the list before it, each `{ name, score, best }` with their best throw, or null: see "Champions".

| Status | Reason | Meaning |
|---|---|---|
| 400 | `invalid` | Not something the game sends, or sent sooner than a round takes |
| 401 | `ticket` | The token was not made here |
| 403 | `origin` | Sent by another website |
| 404, 405 | `missing`, `method` | No such address, or not in this way |
| 409 | `outdated` | The page has older rules (`CHALLENGE_VERSION`) |
| 410 | `closed` | That day or week is over. Scores are taken until 10 minutes after midnight |
| 422 | `name` | Name too short, rude, or an address or phone number |
| 429 | `busy` | Too many requests from one address |
| 503 | `off` | The owner closed the list. The round can still be played |
| 503 | `unavailable` | The server, its secret or its database does not work |
| 507 | `full` | This list takes no more scores |

For the score checker, with `Authorization: Bearer <CHECK_KEY>`:

| Request | Answer |
|---|---|
| `GET /api/daily/check` | `{ version, scores: [{ day, id, score, throws, seed }] }`: up to 25 that wait, from both kinds of list, those that end first in front |
| `POST /api/daily/check` with `{ verdicts: [{ day, id, score, right, best }] }` | `{ saved }`. Also sent without verdicts, to show that the checker ran |

For the admin panel, signed in through Cloudflare Access:

| Request | Answer |
|---|---|
| `GET /admin/api?day=2027-01-31` | Everything the panel shows of one list, see `admin/messages.ts` |
| `GET /admin/api/stats` | The anonymous totals of the last 30 days, for the tab "Statistik". See [stats/README.md](../stats/README.md) |
| `POST /admin/api?day=…` with `{ do: "hide" \| "show", id }`, `{ do: "words", words }` or `{ do: "list", open }` | The same, after the change |

Its errors are `signin` (401), `origin` (403), `missing` (404), `method` (405), `invalid` (400), `word` (422), `busy` (429) and `unavailable` (503).

## Checking scores

Anybody can send a made-up number, so the game sends the throws too. `daily/check.mjs` plays them again with the game's own code, for the best 50 of every running list and the one before it, and below every made-up score the next one comes up. GitHub runs it about every 15 minutes (`.github/workflows/check-scores.yml`). Until then a made-up score can be seen.

Honest players must never lose a score:

- First it plays the 20 rounds of `tools/same-score`. If one comes out differently, it judges nobody.
- It only judges scores played with its own `CHALLENGE_VERSION`.
- A wrong score is taken off the list, not deleted. The owner can put it back in the panel.

GitHub only holds `CHECK_KEY`. With it somebody could mark scores, but not reach the database, the secret of the rounds or any other project. The log of a public repository can be read by everybody, so it only says how many were right.
When the server cannot be reached, a run ends with a warning and the next one tries again. Other problems make it fail, and GitHub sends a mail.

## Champions

Everybody can watch the best throw of the leader and of the champion of the list before. The checker finds that throw while it plays the round, and the server keeps it as a challenge code.

- Only a checked score makes a champion, and that of yesterday or last week only counts once its list is final, 10 minutes after midnight.
- The server never gives out the other throws. With a whole round, somebody could send it again as their own.
- When the best throw cannot be shown alone, for example because it bounced off other trash, the next best is used.
- Hiding a player in the panel makes the next one champion.

## Admin panel

`admin/` is a page of its own that players never download, in the look of the game. It has two tabs:

- **Papan Skor** (`admin/board.ts`): when the checker last ran, and everything the owner can do: hide and restore players, block words and close the lists. Most of it can be taken back for a few seconds.
- **Statistik** (`admin/statistics.ts`): the numbers of `stats/`, today beside yesterday, per day, and how far visitors get. `admin/numbers.ts` works them out.

A red card on top says when something needs the owner: the checker stopped, a list is almost full, or many visits fail to load. Nothing is shown there otherwise.


- It shows four lists: today, yesterday, this week and last week.
- A hidden player stays hidden on that list, also with another name. Someone who clears their browser is a new player.
- A blocked word counts anywhere in a name, and hides names that are already on the list.
- Players can see a change up to a minute later, because every data centre keeps its own copy of the list.
- The page holds no data. Its addresses under `/admin/api` check the signature of Cloudflare Access itself (`worker/admin/sign-in.ts`), because the game can also be reached at addresses that Access does not protect.

## How it works

- `worker/daily/secret.ts`: the round follows from the day and `DAILY_SECRET`, so nobody can work out tomorrow's. It also signs the token: a random id for one device and one list, and when it was made. Neither needs a database.
- `worker/daily/store.ts`: everything the database does. One player has one row per list, and only a better score replaces it.
- `worker/daily/api.ts`: checks and answers requests.
- `src/game/lists.ts`: the names of the lists, and until when one takes scores. Used by the game and the server.
- The list of the week takes any normal round, so the game sends its seed and the checker plays that round. The game keeps the best one of the week (`src/game/weekly.ts`) and asks for a token only when the player joins. Rounds of a friend's challenge do not count: they can be practised.
- `src/online/`: the game's side. A score that could not be sent stays on the device and is sent again when the connection is back, or the next time the game opens while that list runs.
- When the database fails, the round can still be played and only the list is missing. When the whole server fails, devices that already have today's round can go on. Others see a message and can play a normal game.

## What is stored

The day or week, random id, name, score, the second it was reached, and the throws of that round, the seed of a round of the week, whether the score was checked or hidden, and the best throw. The name and score of a winner stay visible for one more day, or week. No account, address, location or device. The id changes with every list, so lists cannot be linked. The address of a request only limits how often it can ask, and is not stored.

After a week everything is removed except the best ten of each day, which stay for a month. A week is removed once the next one is over, at most `REMOVED_PER_DAY` scores a day. The first score of a day starts this.

## Limits

The free allowance is shared with the other projects of the Cloudflare account: 100,000 script requests, 100,000 written rows and 5 million read rows a day.

- The lists take `MAX_RECEIVED` scores a day together. The weekly one stops earlier, at `MAX_RECEIVED_WEEK`, so a busy week leaves room for the daily challenge. One new score writes about 4 rows: the score, its index, its step and the counter. Checking one writes 1 more, and every run of the checker 1.
- A list is kept for a minute per data centre, so opening it mostly reads nothing.
- Places come from the steps and not from counting better scores, which would read thousands of rows per player.

## How it is set up

To change anything here, ask the owner first.

- **Database:** `buang-daily` at D1, with the tables of `daily/schema.sql`. Its id is in `wrangler.jsonc`.
- **Secret of the rounds:** `openssl rand -hex 32 | npx wrangler secret put DAILY_SECRET`. Nobody needs to see it. Changing it changes the round of that day and refuses its tokens.
- **Key of the checker**, the same at Cloudflare and GitHub without showing it: `openssl rand -hex 32 | tee >(npx wrangler secret put CHECK_KEY) | gh secret set CHECK_KEY`
- **Sign-in of the panel:** in the Cloudflare dashboard, Zero Trust, Access controls, the self-hosted application "Buang Admin" protects `buang.my.id/admin` and `buang.my.id/admin/*`. Its own policy "Buang Admin - owner only" allows only the owner's email. The team's address and the application's AUD tag are in `wrangler.jsonc`. Other projects of the account use the same team, so do not change its name, login methods, settings or their policies.
- **The checker** runs while the GitHub variable `CHECK_SCORES` is `on`. To pause it: `gh variable set CHECK_SCORES --body off`

`npm run deploy` publishes the game and the server together. Afterwards `/admin/` in a private window must ask who you are.

GitHub stops the checker after 60 days without a change in the repository. The panel then shows a red card. Start it again under Actions.

Raising `CHALLENGE_VERSION` also changes how the running day plays. Publish such a change shortly after midnight.
