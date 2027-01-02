# Visitor numbers

```
npm run stats        # the last 14 days
npm run stats -- 30  # more days
```

Needs the Wrangler login that `npm run deploy` uses. Numbers appear when a player leaves the page or switches apps.

## What is stored

One row per day (Jakarta time) with totals: visits, people who came back, opened challenges, loaded games and how long that took, failed loads, devices without 3D, people who played, finished rounds and sent challenges. Since 2 January 2027 also the daily challenge, its list, and shared results and videos. No cookie, id, name, score, address or device. Two visits cannot be told apart or linked.

Most numbers count visits, and somebody can visit twice a day. `daily_players`, `daily_again` and `daily_week` count devices instead: the device remembers its own tries and days in a row, and adds one when the first try of the day starts. So `daily_again / daily_players` is the share that came back from the day before. Every counter is explained in `worker/stats.ts`.

Not counted: `npm run dev`, addresses with `?debug`, and automated browsers.

## How it works

- `src/boot/stats.ts` counts during the visit and sends one small report at the end, not one per event. `src/online/play-counts.ts` decides what counts while playing.
- `worker/index.ts` checks the report and adds it to the day's row in the D1 database `buang-stats`. The rest of the site is static files that never run this script.
- `worker/stats.ts` holds the list of counters, used by both.
- The owner sees the numbers in the admin panel, tab "Statistik", or with `npm run stats`. The panel adds up `board_joined` and `weekly_joined`, and everything that is shared. Those can happen more than once in a visit, so it shows no percentage for them.

The totals are an indication, not proof: anyone can send a made-up report, within the limits in `worker/stats.ts` and `wrangler.jsonc`.

## Limits

The free plan allows 100,000 script requests and 100,000 written database rows a day, for all projects of the Cloudflare account together. One visit is usually one of each. After `MAX_REPORTS` in a day the database is left alone; requests still count. `npm run stats` warns on busy days. To stop reports completely, remove the `startStats()` call in `src/main.ts` and deploy. The game itself has no such limit.

## Adding a number

1. Add it to `COUNTERS` in `worker/stats.ts` and to `schema.sql`, and call `count` where it happens.
2. Add the column: `npx wrangler d1 execute buang-stats --remote --command "ALTER TABLE daily ADD COLUMN name INTEGER NOT NULL DEFAULT 0"`.
3. Deploy. In this order, or reports fail in between.

In a new account: `npx wrangler d1 create buang-stats`, put the id in `wrangler.jsonc`, then `npx wrangler d1 execute buang-stats --remote --file stats/schema.sql`.
