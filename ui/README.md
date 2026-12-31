# Retake, the new page (ui/)

React 19, TypeScript strict, Tailwind CSS v4, shadcn/ui on Base UI, TanStack Router (hash history), TanStack Query and TanStack DB.
Built to static files in `ui/dist`; the Python server serves them, so nothing loads from outside.

## Build

```
cd ui
npm ci --ignore-scripts
npm run build
```

`ui/dist` is not committed. `retake/server.py` reads it from `../ui/dist` (or `RETAKE_UI`).

## Addresses and cut-over by kind of page

The old page stays at `/p/<token>/` untouched. The new build is at `/p/<token>/new/` (preview, any scene link keeps
working: `#/scene-s2`, `#/scene-s4/film`, `#/scene-s2?board=1`, `#/scene-s2/note/8`). The old page is always at
`/p/<token>/old/` with the same `#/` links, and "Old page" in "⋯" opens it.

One setting says which kind of page is served by the new build: `scene`, `clip`, `picture`, `front`, each `old` (default)
or `new`. Put it in `<RETAKE_HOME>/pages.json` (for example `{"scene": "new"}`) or pass
`RETAKE_PAGES=scene=new,clip=old,picture=old,front=old`. Changing it back to `old` returns that kind to the old page;
no data is copied or converted (both pages call the same API and read the same notes and documents).

With any kind `new`, the old page served at `/p/<token>/` gets one small injected gate before its own scripts: a
`#/scene-…` link (also from inside the old page) is sent to `/p/<token>/new/` with the same hash. Old kinds stay at
`/p/<token>/`. The gate is in `retake/server.py` (`page()`, `CUTOVER_JS`-style snippet) and can be extended for
`clip`, `picture` and `front` when those slices land.

## Slice 1 (this build): shell and scene page, reading only

- One shell: header 48 (back, scene picker with ‹ ›, changed lines `‹ 1:47 2/5 ›`, lock switch, notes panel, ⋯),
  44 px tools column at the left (drawn disabled until slice 2), main column (picture, thin 44 px timeline, quiet
  directing line, script rows) and the notes panel at the right. Phone: header, picture, row of tools, script.
- Playback runs outside React: `src/engine/player.ts` owns the clock (requestAnimationFrame), voice segments fetched
  from `POST /api/voice/<scene>` on play (never on open), picture/clip/film, camera and signs, and draws the timeline
  canvas every frame. React hears only when the played line/shot, play state or changed-line index changes.
- Scene page: play/pause by the picture, the play button, space or K; scrubbing by drag/click on the timeline (short
  voice pieces while dragging, resumes if it was playing); arrows one picture, shift+arrows one second; P previous
  changed line, N notes on the picture; changed-line before/now; scene picker of all 23 scenes; `?board=n` versions and
  `#/scene-s4/film` film view with its own sound and clock; Vietnamese and English script (`retake-lang`), English and
  Portuguese page texts (`?lang=pt` or browser language); S2 shot clip (muted, fetched only near its shot).
- Notes are a TanStack DB collection (`queryCollectionOptions`, `useLiveQuery` for the notes list and the To do / Fixed /
  All counts); the same collection will take optimistic writes in slice 2. Notes/local wording are loaded through Query.
- Reading only: no note/reply/lock/verdict writes; the compose box, lock switch and drawing tools are shown disabled.
  Notes written in the old page appear here on the next notes refetch (every 4 s) and the other way round because both
  read the same `/api/notes/<item>` endpoint. `POST /api/voice/…` is the only POST this page makes (the voice cache).
- Missing until later slices: writing notes/drawing/words/locks (2), clips/pictures pages (3), front page and play all
  across scenes (4; "Play all from here" plays this scene only), full phone/keyboard/screen-reader pass (5).
