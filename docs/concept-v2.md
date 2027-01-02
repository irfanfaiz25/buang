# Buang! version 2

Status: part 1 (the ibu kos) is released. Parts 2 and 3 are not started. Builds on [concept-v1.md](concept-v1.md).

Goal: moments worth recording, and a reason to come back tomorrow. In this order, each released on its own:

1. The ibu kos really comes in
2. Save the best throw as a video
3. Daily challenge with a leaderboard

## 1. The ibu kos really comes in

In version 1 she knocked and complained behind the door, and hits counted double for 5 seconds. In version 2 the door opens and she looks into the room. The player has to stop throwing.

### Rules

| Moment | Length | What happens |
|---|---|---|
| Knock | 1.8 s | The warning. Throwing is still safe |
| Watching | 3 s | The door is open and she looks at the player. **Do not throw**. The first 0.3 s is forgiven |
| Reward | 5 s | She has left. Hits score double, but only for a player who was not caught |

- Once per round. The knock falls between second 20 and 33, so the reward always fits before time is up. The seed decides, so both sides of a challenge get the same visit.
- **Caught:** a throw released while she watches scores nothing, the combo is lost and there is no reward. She complains.
- Items already in the air when the door opens count as usual, unless they hit her.
- Squeezing while she watches is allowed: being ready for the moment she leaves is the skill.
- **Trick, in about one of three rounds:** she starts to close the door for 0.8 s, then looks again for 1.3 s. Even this longest visit ends before time is up.
- An item that hits the open doorway while she stands there hits her. Same result as being caught, with its own reaction.

Numbers are starting points, to be tuned by playing. They live in `VISIT` in `src/game/config.ts`.

### How it is built

- The timing and the caught rule live in `plan.ts` and `round.ts`, without drawing, so tests play them like everything else.
- The back wall stays closed for the physics. The open door is only a picture, so nothing can fly out of the room.
- The door, with the clothes that hang on it, becomes its own model with a hinge and opens outward. The room gets new baked light and a dark hallway behind the door.
- She is one light model with a few poses (peek, watch, angry, hit), made by a Blender script like the other art. Budget: 700 KB. The first download stays below 8 MB.
- `CHALLENGE_VERSION` becomes 3. Older challenge links then show the existing message and a normal round.

### Steps

1. Rules, tests and a plain stand-in figure. Play it and tune: is it tense and fair?
2. The door and hallway
3. The final ibu kos, her poses and sounds
4. Check on phones, update the tests and documents, release

Step 1 comes first on purpose: if stopping is not fun, nothing expensive has been made yet.

## 2. Save the best throw as a video

**Jadikan video** on the result screen plays the best throw as a short film and records it on the device. Nothing is uploaded.

| Shot | What is seen |
|---|---|
| Throw | From the player's eyes, flying along. "Masuk nggak?", then "MASUK!" |
| Again | Slow motion beside the bin, with the points |
| Card | Logo, score, "Bisa ngalahin?" and the address |

About 7 to 10 seconds, 720×1280, with the sounds of the game. Texts stay in the middle, because apps lay their own buttons over the bottom and the right side.

- `src/game/film.ts` decides what is seen when, without drawing. It runs the same physics as the replay.
- `src/ui/film-camera.ts` films it, `src/ui/film-picture.ts` puts the texts on top, `src/ui/record-film.ts` records.
- MP4 (H.264 and AAC) when the browser can, otherwise WebM. Sharing needs HTTPS. The button is hidden where recording is impossible.
- Leaving the game during the recording stops it with a message.

Recording and sharing were tried on a real phone before this was built.

## 3. Daily challenge with a leaderboard

Everybody gets the same round each day, which makes scores comparable. The leaderboard belongs to that round.

### Built so far: the daily round, its server and the list

- `src/game/daily.ts` has the rules. The round changes at midnight in Jakarta. The first throw uses up a try, leaving halfway does not give it back, and a round counts for the day it started.
- Each device remembers only its last day: tries used, best score, how each throw went, and days in a row.
- The shared text shows hits, misses and throws the ibu kos saw, not what the round contains. Its link, `#harian`, opens today's round.
- The daily round cannot be sent as a friend's challenge: that link would allow endless practice.
- The server hands out the round, made from the day and a secret, so nobody can work out tomorrow's. It keeps the public list. See [daily/README.md](../daily/README.md).
- A score is only sent after the player chose a name for the list. Better tries of that day then follow by themselves, and a score that could not be sent is sent later.
- **Checked scores:** a GitHub Action plays the best 50 again about every 15 minutes, marks the right ones and takes made-up ones off the list. The owner has a panel to hide scores, block words and close the list.
- **Champions:** the list shows who won yesterday, and plays the best throw of that player and of today's leader. Only that one throw is public, never a whole round. A video of the daily challenge ends with the player's place.
- **Best of the week:** a second list for the best normal round, with unlimited tries, that starts again on Monday. Many players get their highest score outside the daily round and missed it on the list. The daily list stays the main one, because there everybody plays the same round. The result of a normal round offers to join.
- **Public since 2 January 2027**, which is day number 1.

### How it looks

The challenge is a snack with stickers inside. The pouch is torn open to start a try, and the result comes out as stickers.

- All colours come from the logo: ink, cream, red and butter, and the blue of the bin. Lilac is only for third place and a friend's score. The logo itself stays as it is.
- Everything lies directly on the room, without panels: large outlined letters, stickers, strips and round buttons. Only forms and problems use a card.
- Tearing takes a drag over half the width, a tap or the keyboard. A tear given up halfway costs nothing.
- Stickers are a toy. Nothing depends on them, they never cover the buttons, and screen readers get the same facts as text.
- **Sharing** the daily result sends a picture with the stickers where the player left them, the logo and the address, next to the text. It is drawn on the device (`src/ui/stickers/picture.ts`) and not uploaded by the game. Where nothing can be sent, the text is copied and the picture can be saved.
- A normal round and a friend's challenge use the same result screen. A friend's challenge is still shared as a link only, because some apps drop the link next to a picture.
- With less movement asked for on the device, everything appears at once.

### The hard part is cheating

A score sent by the browser can be made up. The game can prevent that, because a round is fully decided by its seed and throws: the player sends the throws, and the same code plays the round again and calculates the score.

Measured on the development Mac: one round takes 130 to 650 ms of processor time. Free Cloudflare Workers allow 10 ms per request, so this cannot happen there.

| Option | Cost | Cheating |
|---|---|---|
| A. Believe scores, block impossible ones | Free | Easy for anyone who tries |
| **B. Show at once, check the top of the list afterwards in a scheduled GitHub Action** | Free | A fake score can stand until the next check |
| C. Check every score directly in a paid Worker | From 5 USD a month | Fake scores never appear |

Proposal: B, with the move to C open if the game grows. The check is the same code in both.

### Also needed

- A round must give exactly the same score on every device and in Node, or honest players could be refused. 20 whole rounds do in Chrome, Safari's and Firefox's engine and Node, to the last digit of every position. The browsers' own sine and the like did differ a little, so the rules now use `src/game/exact-math.ts`. `tools/same-score/` checks real phones; a Galaxy A05 and an iPhone gave 20 of 20.
- An admin page for the owner only: hide scores, block words, see when the check last ran, and switch the list off
- One entry per device and day, a limit on how often somebody can send, and a filter for offensive names
- Nicknames become public. The player chooses to take part, and there is a way to remove an entry
- Requests and database writes share the free daily allowance with the other projects on the account: one extra request per submitted score, and the list is cached

Out of scope: accounts and an all-time list. Random rounds differ in difficulty, so an all-time list would not be fair.
