# Art

Scripts that build every 3D asset with Blender. Nothing here is modelled by hand, so any change can be repeated.

```
npm run art                      # everything, final quality
npm run art -- room --draft      # one part, fast and noisy
ART_PREVIEW=1 npm run art -- room       # also saves Blender pictures to the temp folder (room and hand)
ART_REUSE_LIGHT=1 npm run art -- room   # keeps the last baked light, to change only dirt or compression
```

Needs [Blender](https://www.blender.org) 5.2 or later on the PATH, or its path in `BLENDER`.
The results in `src/assets` are committed, so building the game does not need Blender.

| Script | Makes | Contains |
|---|---|---|
| `room.py` | `room.glb`, `room-light.webp`, `room-env.hdr` | Walls, floor, ceiling, window, door, furniture, hallway; baked light; what objects reflect |
| `furniture.py` | part of `room.glb` | Mattress, pillow, cloth wardrobe and desk. Used by `room.py` |
| `props.py` | part of `room.glb` | Clothes on the door, rice cooker, calendar, sandals, things on the desk. Used by `room.py` |
| `door.py` | part of `room.glb` | The door frame, and the door with its hinge. Used by `room.py` |
| `fan.py` | `fan.glb` | Standing fan with a stand, a turning head and spinning blades |
| `ibu_kos.py` | `ibu-kos.glb` | The ibu kos: body, head, face and the arm with the sandal |
| `bin.py` | `bin.glb`, `bin-shadow.webp` | Bin with soft shading; the shadow on the floor around it |
| `paper.py` | `paper.glb` | Four squeeze stages of a crumpled exercise-book page |
| `page.py` | `page.glb` | The flat sheet at the start of a round, with the shapes it goes through until it is a ball |
| `can.py` | `can.glb` | Four squeeze stages of a drink can. The brand is made up; do not use a real one |
| `bag.py` | `bag.glb` | Four squeeze stages of a black plastic bag, from open to knotted |
| `hand.py` | `hand.glb` | The player's forearm and hand, an open pose, one for holding a sheet, and a loose and tight grip for every item |

`crumple.py` (folds, and baking a detailed shape onto a light one) and `lettering.py` (text in textures) are shared helpers.

`logo.mjs` draws `public/logo.svg` and `public/icon.svg`. It is run by hand, see the top of the file. `public/icon-180.png` is the icon at 180 pixels, for iPhones. The loading screen in `index.html` shows the same logo.

`preview/preview.html` is the picture that chat apps show with a link. `scene.jpg` is a photo of the game itself. To make `public/preview.jpg` again, open the page in a browser at 1200 × 630 and save a screenshot as JPEG, below 300 KB. Apps remember the picture by its address, so give a changed one a new name in `index.html`.

Sizes come from `src/game/config.ts`. After changing `ROOM`, `BIN`, `FURNITURE`, `DOOR`, `FAN` or the size of an item there, run `npm run art`. `tests/art.test.ts` fails until models and physics match again.

## How the light works

The game has no lamps. Blender calculates all light in the room once and stores it in `room-light.webp`. Items and the bin are lit by `room-env.hdr`, a picture of the room seen from its middle, and get soft shadow spots. This looks better than real-time lamps and costs phones very little.

## Furniture and props

Trash bounces off the boxes in `FURNITURE`, and `furniture.py` and `props.py` build each model inside those same boxes. Moving or resizing furniture therefore takes one change in `config.ts` and `npm run art -- room`. It also changes how throws play out, so raise `CHALLENGE_VERSION` in `src/game/challenge-link.ts`.

Baked light ignores normal maps. Folds that must be visible belong in the shape or the color, as in `hanging_cloth`.

All props share one picture with colors and patterns and two materials, so adding one costs no extra draw call. To add a prop: write a function in `props.py`, add it to `build`, and give it a box in `FURNITURE` if trash can hit it.

## The door

`door` in `room.glb` is one object with the clothes that hang on it, and its origin is the hinge. `src/ui/scene/Door.tsx` turns it. It opens into the hallway, so it never crosses the room. For the physics the back wall stays closed.

Light is baked with the door closed, except in the hallway, which is baked with the door out of the way because nobody sees it otherwise. The game darkens the door a little as it opens.

## The ibu kos

Her parts are separate models that turn around their own origin (neck and shoulder), so she needs no skeleton. The face has three shapes: `shout`, `shut` (eyes) and `worry` (brows). `src/ui/scene/ibu-kos-poses.ts` decides what she does and when; the rules are in `src/game/visit.ts`.

Colors and soft shadows are stored per point instead of in pictures. Only her daster has a picture. `ART_PREVIEW=1 npm run art -- ibu_kos` saves her faces to the temp folder.

She stands behind the doorway: for the physics the wall there stays closed, and trash bounces off it.

## The hand

`hand.py` works out every grip itself: each finger closes joint by joint until it touches the item. It starts from `source/arm.blend`, the only model that is not generated from zero. `source/arm.py` made that file once from a MakeHuman body and is only needed to change the arm's shape or skin.

The left hand is the same model in a mirror, so there is only one to download and maintain.

The hand only shows what happens. It never affects a throw.

## Sources

| File | Source | Author | License |
|---|---|---|---|
| `textures/painted_plaster_wall_nor_gl_1k.jpg` | [Poly Haven: Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) | Amal Kumar | CC0 |
| `source/arm.blend`, shape and rig | [MakeHuman base mesh, through MPFB 2.0.18](https://static.makehumancommunity.org/mpfb.html) | MakeHuman team | CC0 |
| `source/arm.blend`, skin color | "young lightskinned male, bronze" and "African male, middle age" from [Skins 02](https://static.makehumancommunity.org/assets/assetpacks/skins02.html) | toigo, mindfront | CC0 |
| `source/arm.blend`, skin relief | "Aksel" from the same pack | mindfront | CC0 |
| `src/assets/display.woff2` (basic Latin only) and the letters in `logo.svg` | [Bagel Fat One](https://fonts.google.com/specimen/Bagel+Fat+One) | The Bagel Fat Project Authors | [SIL OFL 1.1](https://openfontlicense.org) |
| `src/assets/jakarta.woff2` (basic Latin only, all weights) | [Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans), through Fontsource | The Plus Jakarta Sans Project Authors | [SIL OFL 1.1](https://openfontlicense.org) |

Everything else is generated by the scripts. Add a row here for every third-party file.
