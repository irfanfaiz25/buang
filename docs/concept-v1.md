# Buang! - Version 1 Concept

Status: steps 1 to 3 are built, and step 4 has the room, bin, paper, furniture, props, fan and a first version of the hand. All numbers are starting values to tune in playtests; `src/game/config.ts` holds the current ones.

## 1. Goal

A first-person 3D trash-throwing game that runs in the browser. Someone opens a link, throws within seconds, and sends a challenge to a friend.

Version 1 answers one question: **is the throw fun enough that people replay and share it?**

## 2. Scope

| In | Out (later) |
|---|---|
| One room: Indonesian boarding room (kamar kos) | More locations |
| Three items: paper, can, plastic bag | More items, item shop |
| One bin, three positions | Waste sorting with several bins |
| 45-second round | Story mode, level editor |
| Challenge a friend by link | Real-time multiplayer |
| Local best score | Accounts, global leaderboard |
| Replay of the best throw in the game | Video export |

## 3. Core loop

1. Open the link. The room is the start screen, with no login or menu.
2. The first throw starts the 45-second timer.
3. An item appears in the hand. Squeeze, aim, throw.
4. The next item appears about 0.4 s after release, without waiting for the last one to land.
5. At time up, items already in the air still count.
6. The result screen shows the score, the best throw replay, **Play again** and **Challenge a friend**.

## 4. Throwing

One continuous gesture: **hold to squeeze, flick to throw**.

| Action | Phone | Desktop |
|---|---|---|
| Squeeze | Hold a finger on the item | Hold the left mouse button |
| Throw | Flick up and release | Flick the mouse up and release |
| Direction | Flick angle | Flick angle |
| Power | Flick speed | Flick speed |
| Spin | Curve of the flick | Curve of the flick |
| Restart | Button | Button or `R` |

- Squeeze runs from 0 to 100% in 0.8 s, shown by the item's shape, the hand and the sound, not a bar.
- Use only the last ~100 ms of the gesture to calculate the throw.
- Aim assist is light: it nudges a near-hit by at most 2 degrees in direction and 3% in power, and never guarantees a hit. It grows with squeeze, so an unsqueezed item gets none.
- A very slow flick cancels the throw and keeps the item in hand.

## 5. Items

| Item | Feel | Effect of squeezing | Base score |
|---|---|---|---|
| Paper | Light, some drag | Tighter ball, less drag, straighter flight | 100 |
| Can | Heavy, fast, bouncy | Crushed: bounces less, easier to control | 120 |
| Plastic bag | Floaty, pushed by the fan | Tied into a knot: much less drift | 200 |

An unsqueezed bag cannot reach the far bin.

The trade-off is always time against control. An unsqueezed can is best for bounce shots.

## 6. Room and obstacles

- The player sits on a mattress on the floor, facing the room.
- Bin positions: near (2 m), middle (3 m), far beside the door (4 m). It moves after every 3 hits. A throw that misses because the bin moved while it was in the air does not break the combo.
- A standing fan sweeps left and right. Its wind affects the bag most, paper a little, the can hardly at all.
- Walls, wardrobe and desk are usable for bounce shots.
- Missed items stay on the floor, so a poor round visibly makes the room messy.

One surprise per round: the landlady (ibu kos) visits. Version 1 only had her knock; since version 2 she opens the door and watches, and the player has to stop throwing. Rules in [concept-v2.md](concept-v2.md).

## 7. Scoring

```
throw score = (base + bounce bonus + clean bonus) x distance x combo x event
```

| Part | Value |
|---|---|
| Bounce bonus | +50 per surface hit before the bin (walls, ceiling, floor, furniture or fan), up to 3 |
| Clean bonus | +50 when the item goes in without touching the rim; cannot combine with bounce |
| Distance | near x1, middle x1.25, far x1.5 |
| Combo | x1, then +0.5 per consecutive hit, up to x3 |
| Event | x2 during the ibu kos event, otherwise x1 |

A miss resets the combo and has no other penalty. Round each throw to the nearest whole number.

Example: an unsqueezed can, one wall bounce, middle bin, second hit in a row = (120 + 50) x 1.25 x 1.5 = 318.75, so 319.

An item counts once it has stayed inside the bin for 0.3 s. If it bounces out, it is a miss.

## 8. Challenge a friend

1. After a round, the player types an optional nickname and taps **Challenge a friend**. A round without points cannot be sent.
2. The phone's share sheet opens with a ready message and link; desktop copies the link. If the browser blocks both, the link is shown for copying by hand.
3. The friend sees "Beat [name]", the score, and a replay of the challenger's best throw, then accepts or plays a normal round.
4. They play the same item order, bin order and event timing, with the target score on screen.
5. The result shows who won, with a **Send it back** button. The same round goes back and forth, and can be retried.

**No backend in version 1.** The link's hash carries a version number, round seed, nickname, score and the best throw's input, with a checksum that catches cut links. The game rebuilds the round from the seed. The code uses only lowercase letters and digits, so chat apps do not break it.

If the best throw would not go in on the friend's device, the replay is left out and the challenge still works.

Accepted limits:

- A player can edit the link and fake a score. This is acceptable between friends, but a public leaderboard needs server validation first.
- The chat preview image is the same for every challenge, because the server never sees the hash. The score goes in the share sheet's message; a copied link carries no text.
- Nicknames are untrusted input: limited to 16 characters, stripped of invisible characters, and rendered as plain text only.
- Changing item or physics numbers makes older links unfair, so it needs a new link version. Older links then show a message and a normal round.
- The share sheet needs HTTPS, so it does not appear when testing over a local Wi-Fi address.

## 9. Look, sound and feel

- Realistic materials and warm late-afternoon light, with slightly exaggerated movement. The room has two-tone painted walls, ceramic tiles, and a nako window with teralis.
- Sound carries much of the realism: paper crunch, can clink, bag rustle, distinct bin hits, fan hum, distant street.
- Near the rim, time slows briefly for the last throw of the round only, so the pace stays fast.
- Phone vibration on a hit where the browser supports it.
- Player-facing text is Indonesian, stored in one file so other languages can follow.

## 10. Technology

| Need | Choice |
|---|---|
| Language and build | TypeScript, Vite |
| 3D | React Three Fiber (Three.js) |
| Physics | Rapier, fixed 60 Hz step |
| State | Zustand |
| Sound | Web Audio, without a library |
| Models | GLB with compressed meshes and textures |
| Hosting | Cloudflare Workers, static files only |

- Gameplay randomness comes only from the round seed; the fan follows the physics tick, not the wall clock.
- Replays re-run the recorded input. The same 2,400 throws gave identical results in the Chrome, Safari and Firefox engines on one computer. Real phones still need a check in step 5.
- Paper crumpling uses prepared shape stages, not real-time cloth simulation.

## 11. Performance targets

| Target | Value |
|---|---|
| Initial download | 8 MB or less |
| Frame rate | 60 FPS on mid-range phones, at least 30 FPS on low-end ones |
| Draw calls | Under 100 |
| Triangles in view | Under 150,000 |

All light is baked, and moving items get soft shadow spots instead of real shadows. Measured on a Galaxy A05 (weak graphics chip), one round each: 50 FPS with the full picture, 56 at 75% resolution, 60 at 75% without antialiasing. So the picture adapts (`src/ui/picture-quality.ts`):

- It drops to 75%, never lower, only when the game stutters for about 8 seconds. Text and buttons stay sharp.
- If that does not clearly help, the full picture comes back. This protects strong phones in battery saver mode.
- The next round starts full again. After two rounds in which it helped, the phone starts with 75% and without antialiasing for a week, then it is judged again.

Everything is drawn once behind the loading screen, also what is still hidden, and the physics throws once for nobody. Otherwise the first throw and the first visit of the ibu kos make the game stop for a moment.

If more is ever needed, simplify the reflections next. Test inside the WhatsApp, Instagram and TikTok in-app browsers, since shared links often open there.

## 12. Assets

**3D models**
- First-person right hand with idle, squeeze and throw poses
- Paper (4 crumple stages), can (normal, crushed), plastic bag (open, knotted)
- Bin
- Room: walls, floor, door, window, mattress, wardrobe, desk, standing fan, small props

**Sound**
- Squeeze, throw, impact and bin hit for each item
- Fan, room ambience, door knock and creak, ibu kos voice lines
- Combo, time warning and result sounds

**Interface**
- Logo, sharing preview image, icons, one display font and one text font

Record the source and license of every third-party asset.

## 13. Build order

1. **Throw test:** grey-box room, one bin, paper only. Tune until throwing feels good.
2. **Full round:** three items, squeeze, fan, scoring, timer, results.
3. **Challenge link:** seed, link, ghost replay, comparison.
4. **Final look and sound:** models, lighting, audio, effects.
5. **Device testing and launch:** performance, in-app browsers, preview image.

Do not start step 2 until step 1 passes this check: at least 4 of 5 testers keep throwing without being asked, and can explain why they missed.

## 14. Success measures

| Measure | Target |
|---|---|
| Players who throw after loading | 80% |
| Players who start a second round | 50% |
| Players who tap Challenge a friend | 10% |
| Opened challenges that are played | 60% |

These are initial goals, not industry benchmarks. Measuring them needs a small privacy-friendly analytics tool, to be chosen before launch.

## 15. Open decisions

- Final name and domain
- Analytics provider
- Whether assets are made in Blender, bought, or mixed
