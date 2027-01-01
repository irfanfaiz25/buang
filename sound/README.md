# Sound

Real recordings, cut and evened out by one script.

```
npm run sound     # needs ffmpeg
```

The results in `src/assets` are committed, so building the game does not need ffmpeg.

- `build.mjs` lists which seconds of which recording are used. Every short sound has a few versions, and the game never plays the same one twice in a row.
- All short sounds sit in one file, `sounds.mp3`. It starts with a click that the game never plays: browsers remove different amounts of the silence that MP3 adds, and the click shows how much.
- `street.mp3` and `fan.mp3` repeat without a seam.
- The ibu kos scolds in the open door (`DOORWAY` filter) and praises through the closed one (`DOOR`). The recordings themselves are dry.
- Volumes are set in `src/audio/sound.ts`, not here.
- The notes for hits, the last seconds and the end of a round are made in code. They are signals, not things in the room.

To add a sound: put the recording in `source`, add a line to `CLIPS`, run the script, and play it from `src/audio/sound.ts`.

## Sources

All from Freesound under CC0, except the ibu kos, checked on each sound's own page on 1 January 2027. The files are Freesound's high quality previews. Add a row for every new recording.

| File | Used for | Recording | Author |
|---|---|---|---|
| `851248.ogg` | Squeezing and landing paper | [Crumpling Paper](https://freesound.org/people/gettinsomegamesounds/sounds/851248/) | gettinsomegamesounds |
| `108449.ogg` | Squeezing paper | [Crumple Paper.wav](https://freesound.org/people/Swoboman87/sounds/108449/) | Swoboman87 |
| `780536.ogg` | Squeezing the can | [Aluminum can crush 2](https://freesound.org/people/SmeckoGeck/sounds/780536/) | SmeckoGeck |
| `780537.ogg` | Squeezing the can | [Aluminum can crush 3](https://freesound.org/people/SmeckoGeck/sounds/780537/) | SmeckoGeck |
| `780539.ogg` | Squeezing the can | [Aluminum can crush 5](https://freesound.org/people/SmeckoGeck/sounds/780539/) | SmeckoGeck |
| `689774.ogg` | Squeezing the can | [Crush Can - Soda / Beer / Pop](https://freesound.org/people/MutilatorBCB/sounds/689774/) | MutilatorBCB |
| `663672.ogg` | Squeezing the bag | [Crumpling Plastic Bag Crackle.WAV](https://freesound.org/people/Solar01/sounds/663672/) | Solar01 |
| `365520.ogg` | Landing bag | [Plastic bags rustling.mp3](https://freesound.org/people/Caitlin_100/sounds/365520/) | Caitlin_100 |
| `850722.ogg` | Landing bag | [Plastic Trash Impact](https://freesound.org/people/loganzsound/sounds/850722/) | loganzsound |
| `613296.ogg` | Landing paper | [soft-paper-drop.wav](https://freesound.org/people/birdOfTheNorth/sounds/613296/) | birdOfTheNorth |
| `851584.ogg` | Landing can | [dropping empty can foley](https://freesound.org/people/SmeckoGeck/sounds/851584/) | SmeckoGeck |
| `463763.ogg` | Throw | [throw swish x12 HZA 07-03-2019.wav](https://freesound.org/people/hz37/sounds/463763/) | hz37 |
| `128618.ogg` | Bin, moving the bin | [plastic bucket drop.wav](https://freesound.org/people/N.A.N.I./sounds/128618/) | N.A.N.I. |
| `648723.ogg` | Bin | [hitting a plastic bin outdoors.wav](https://freesound.org/people/itinerantmonk108/sounds/648723/) | itinerantmonk108 |
| `582114.ogg` | Mattress and clothes | [Pillow Impact [WAV]](https://freesound.org/people/ImadeThisAcc/sounds/582114/) | ImadeThisAcc |
| `872227.ogg` | Mattress and clothes | [Soft Impact - Pillow Hit](https://freesound.org/people/KoimeMatsuchiya/sounds/872227/) | KoimeMatsuchiya |
| `108521.ogg` | Mattress and clothes | [Pillow hit.wav](https://freesound.org/people/bsmacbride/sounds/108521/) | bsmacbride |
| `855312.ogg` | Furniture and walls | [Thick Wooden Thuds](https://freesound.org/people/GammaGool/sounds/855312/) | GammaGool |
| `571671.ogg` | Ibu kos at the door | [Knock on Door 2](https://freesound.org/people/NachtmahrTV/sounds/571671/) | NachtmahrTV |
| `216878.ogg` | Door opening | [Squeaky door opened quickly.wav](https://freesound.org/people/CastIronCarousel/sounds/216878/) | CastIronCarousel |
| `367052.ogg` | Door opening, creaking | [Wooden door creaking](https://freesound.org/people/TheBuilder15/sounds/367052/) | TheBuilder15 |
| `213404.ogg` | Door closing | [WoodDoorCloseLatch.wav](https://freesound.org/people/chewiesmissus/sounds/213404/) | chewiesmissus |
| `125958.ogg` | Door closing | [Wooden door open-close](https://freesound.org/people/Ryding/sounds/125958/) | Ryding |
| `567314.ogg` | Street outside, recorded in Jakarta. Seconds 88 to 116 | [birds, motorcycle, traffic, roosters, wind in palm trees Jakarta INDONESIA 940316.flac](https://freesound.org/people/TRP/sounds/567314/) | TRP |
| `kos-*.m4a` | Ibu kos: three complaints, and one line for a player who kept still | Recorded for this game, not CC0 | Supplied by the project owner |
| `170870.ogg` | Fan. Seconds 10 to 20 | [Electric Fan 01](https://freesound.org/people/unfa/sounds/170870/) | unfa |
