# Third-party assets

Most audio/art in this repo is produced for the project (ElevenLabs voice
clips, the illustrated scenes, Edu's artwork). The exceptions:

## `public/audio/sfx/`

Short interaction sound effects, sourced from:

**Kenney — "Interface Sounds"**
https://kenney.nl/assets/interface-sounds
License: **CC0** (Creative Commons Zero / public domain dedication) —
free for personal, educational and commercial use, no attribution required.
Credited here anyway.

| File in this repo   | Kenney source file     |
| ------------------- | ---------------------- |
| `sfx/correct.mp3`   | `confirmation_001.ogg` |
| `sfx/gentle.mp3`    | `bong_001.ogg`         |
| `sfx/milestone.mp3` | `confirmation_004.ogg` |

Converted from the pack's `.ogg` originals to `.mp3` (Safari/iOS does not
play Ogg Vorbis) with `ffmpeg`; no other editing. See
`docs/AUDIO_FIXES_AND_SFX.md` for the audition notes.
