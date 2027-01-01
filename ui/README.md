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
- Scene page: play/pause by the picture, the play button or space; scrubbing by drag/click on the timeline (short
  voice pieces while dragging, resumes if it was playing); arrows one picture, shift+arrows one second; previous/next
  changed line in the header and signs/help in "⋯"; any letter while stopped starts a note on this picture; changed-line
  before/now; scene picker of all 23 scenes; `?board=n` versions and `#/scene-s4/film` film view with its own sound and
  clock (notes and drawings on the film picture at its time); Vietnamese and English script (`retake-lang`), English and
  Portuguese page texts (`?lang=pt` or browser language); S2 shot clip (muted, fetched only near its shot). The stopped
  address keeps shot/time and the selected line in its search params (`?shot=…&t=…&line=…`), so a reload reopens the
  same picture, line and half-written draft.
- Notes are a TanStack DB collection (`queryCollectionOptions`, `useLiveQuery` for the notes list and the To do / Fixed /
  All counts); the same collection will take optimistic writes in slice 2. Notes/local wording are loaded through Query.
- Reading only: no note/reply/lock/verdict writes; the compose box, lock switch and drawing tools are shown disabled.
  Notes written in the old page appear here on the next notes refetch (every 4 s) and the other way round because both
  read the same `/api/notes/<item>` endpoint. `POST /api/voice/…` is the only POST this page makes (the voice cache).
- Missing until later slices: writing notes/drawing/words/locks (2), clips/pictures pages (3), front page and play all
  across scenes (4; "Play all from here" plays this scene only), full phone/keyboard/screen-reader pass (5).

## Parts we take from other projects (PARTS.md, 1 January)

- `diff` (jsdiff) 10.0.1: the words before and now (word diff), and checking that a changed line really changed.
- `perfect-freehand` 1.2.3: the pencil outline; the saved shape stays the same normalized points the server keeps.
- `react-compare-slider` (slice 3) and `@tanstack/react-virtual` only for lists over 150 rows: installed when those slices land.
- Own code, where nothing fits: the player/clock and voice segments (only Retake knows the script lines and their voice files), the timeline waveform (scene-shaped, 44 px, notes and sounds on one clock), the drawing shapes and their snapshot, the line editor and shortcuts, and the thin data file `src/data.ts` around TanStack DB (RC API in one place).

## Slice 2 (on the copy; writing in the preview stays off until the checker has tested it)

- Data: `src/data.ts` is the only file importing TanStack DB; notes + replies + choices are one collection per scene, words/verdicts one, locks one; every write goes through a persistent outbox (`localStorage`) that retries until the server has it, so a failed save stays visible and typed text survives a reload (`src/drafts.ts`).
- The right panel is one card: note field on top (grows up to 40 % of the card), Notes with To do / Fixed / All fixed below it, rows divided by hair lines, related link below the list; phone: a sheet from below. One `ButtonGroup` component is used for the header groups (separate white buttons, 4 px apart) and the Notes choice (segmented).
- Writes: note on the picture with drawing (`perfect-freehand` pencil + shapes) or on the line, replies, note answers (`/api/choose`), scene lock (`/api/answer/scene-…`), line wording + undo/redo (`/api/wording`, `/api/undo`, `/api/redo`). After Enter on a line the words are saved optimistically and the line plays again from its start.
- `ui/tests/audio.mjs`: plays S2, S3, S17 60 s at 1x and S3 at 1.5x on a copy and checks no seeks during normal playing, no play/pause inside a line, playhead/sound apart ≤ 60 ms, 60 fps, and records the page output once against the voice files (no click). Run against a copy: `BASE=http://127.0.0.1:18793/p/<token>/new/ PLAYWRIGHT=… CHROME=… node tests/audio.mjs`.
- `ui/tests/slice2.mjs` (run on a copy server with its own data and project): old + new page on a copy, note/drawing/changed line/lock/answer both ways, retry after a failed save, and 50 notes each at the same time (none lost, none doubled).
- `ui/tests/checker.mjs` (same copy, `ONLY=1,2` for single checks): the checker's list — raw `note.pic`, selected note drawing + row picture, IME composing Enter ignored, any letter starts a note (help keys), address params reload drafts, S4 film notes/drawings at film time, two people on one line (base sent, both words shown, choose), quiet offline line over 20 s, double-send guard with client id, preview dist has `rec-worklet.js`. `public/assets/rec-worklet.js` is built into `dist/assets/` for the lossless crackle recording (AudioWorklet needs localhost or https; over a plain LAN address it falls back to an audible capture tap).
- Preview 8791: `RETAKE_NEW_READONLY=1` keeps the new page read-only; its proxy forwards every API request (reads and writes) to the live server 8772, so there is one writer. Remove that variable, restart the preview server and the new page writes through 8772.

## Slice 4: the front page, play all, older items; shot sheets

- Front page (`#/` in the new build, and `/new/#/` in preview): the film's scenes in order with thumbnails, duration, state tags (`locked`, `not yet`, `new`) and the count of locked scenes (`n of N locked`), and one **Play all** button. No lock or answer buttons on any card: a card or row opens the item itself.
- `Needs your answer` shows the waiting choices and open questions as cards of equal height (fixed media frame and equal card height), with no answer buttons. Quiet `To look at` group for waiting rows whose text says "a picture to look at, no answer needed" (not under `Needs your answer`). Story questions are a quiet list. `Older (N)` holds answered, waiting rows without choices, older items and the main film as calm rows.
- Play all (`src/playall.ts`): the engine reports a natural scene end; the next scene in the film order opens (using `/film` for a scene with a film) and starts playing, taking the pending start when it has loaded. "Play all from here" in a scene's `⋯` uses the same plan. Back from a scene goes to the new front page when the front kind is new.
- Shot sheets: page kind `sheets` (also accepted as `shot-sheets`/`shots` in `pages.json` / `RETAKE_PAGES`), address `#/sheets` (alias `#/shot-sheets`) and a link in the front page header. It shows files named `sheet-*.jpg` in the project's `review/` folder or the shared review inbox (`RETAKE_INBOX`), **one row per scene, newest first**, sheets inside a row newest first; scene parsed from the file name (`sheet-S2-01.jpg` → S2). `GET /api/sheets` lists them (mtime newest first) and `GET /sheet/<name>` serves them; `sheet-*.jpg` files no longer appear in the waiting list. Preview forwards these two read-only paths to the preview server so the page works without restarting the live server.
- `ui/tests/slice4.mjs` (copy server, with `RETAKE_LOG` set like the live server): scene tags/locked count, no buttons on cards, equal height `Needs your answer` cards, quiet `To look at` group, older rows, play all from scene 1 into scene 2, back to the new front page, and shot sheets grouped by scene newest first including the `sheets` cut-over gate. `run-test2.sh` and `run-tanstack.sh` set `RETAKE_LOG`/`RETAKE_LOG_HEADING` like live; preview keeps `RETAKE_NEW_READONLY=1`.

## Slice 5 and slice 6: phone, languages, keys, screen reader, contrast; old against new

- Phone 390x844 with touch: notes open as a bottom sheet with its own × and a tappable backdrop; Escape closes it too; scene/item headers wrap, item controls wrap (no horizontal page overflow); soundless clip timeline is 44 px (marks only), with sound 104 px; front page up to 1560 px wide and scene names up to two lines; clip title uses the item's list title (“Walking”).
- All three languages: English and Portuguese interface (`?lang=pt` / `?lang=en` or browser language; all new front, sheets, scene and item controls, dialogs and help translated; `document.lang` pt-BR/en); Vietnamese and English script/sound languages (`retake-lang`; script text marked `lang=vi` / `lang=en`; item sound tracks `?a=1`). Switching language or board no longer reuses a TanStack DB collection id (locks/answers are keyed by scene, language and board).
- Keys: scene help lists the real keys (space, arrows, shift+arrows, any letter starts a note; signs/help in ⋯); item help lists space, arrows frame, shift+seconds, I/O range, Ctrl/⌘+Enter, Esc, ?; tools no longer claim single-letter shortcuts; front cards open with Enter/Space; dialogs/menus close with Escape; dialog close labels translated.
- Screen reader and contrast: accessible names audited on all pages (buttons, links, inputs, sliders, images alt, dialog titles/close labels, live status lines); changed-line/outbox brown made darker, note status badges use readable foregrounds, zoombar solid surface, dark accent badges darker; audit passes contrast AA in light and dark.
- A quiet `new version: reload` line polls `/new/build.json` and never reloads by itself; drafts stay in localStorage and return after clicking reload. Server injects the build id into `RETAKE` and serves `/new/build.json`; preview proxy forwards it locally.
- Reload at 39.16 (S2 quiet silence): `keepLine` keeps position in the silence after a line, and `shotNow` has a floating-point boundary guard, so the quiet shot and its draft stay.
- `ui/tests/slice5.mjs` on the copy: 1948 findings, quiet reload draft, new-version line/draft kept, phone touch, PT/Vietnamese/English, keys/help/dialogs, labels + contrast both colour schemes. `slice4.mjs`/`checker.mjs` still pass.
- Comparison list: `_scratch/retake/OLD-NEW.md` (every old-page feature as **there**, **in ⋯**, or **left out, because**).

## Slice 7: the fix loop, own notes, discard, replies, wordings, clips, play all, pinch

- Own notes: `Edit` brings the words and drawing back into the note box; Save change sends the old page's `action: edit` (new words, drawing, frame snapshot; server keeps history). Own note × deletes it. Works on scene and item pages.
- Fixes: fixed notes have `good` (approved) and `still there` (optional words -> reply, status still_there, back in To do); `new answer` is a quiet badge until opened; the scene header has a fixes `‹ n/m ›` control like changed lines; approving advances to the next fix.
- Discard: item Discard with optional why on clip/picture pages, Discarded section with Bring back on the front page, note Discard with why and Bring back on cards; uses the old page's `/api/discard` state.
- Replies: render everything — picture thumbnails, small muted clips, sound play buttons, `→ item` links with `‹ back to the line` way back, choices, `said as`, and folding of earlier replies (`N earlier` / `fewer`) with the latest offer kept visible; attachments open in a lightbox (Escape closes).
- Earlier wordings: `LineEditor` lists script/old/earlier script/own-earlier/own wordings; each can be heard (`/api/voice`) and taken back (`use`); `another take` keeps the next voice take and hears it; saved through the old wording API (`own`, `earlier`, `take`).
- Clips: switching version keeps the moment via `?t=`; compare Wipe/side by side labels before/now, `Before ⇄ now` button toggles solo and holding `B` shows the other version while held; Repeat range button and `\` repeat the marked range.
- Play all: prefetches the next scene's script, notes, peaks, first pictures and first two voices near the end of the current scene; the next scene starts without a loading gap.
- Phone: two-finger pinch zooms a picture around the fingers and two fingers pan; one finger still draws.
- Film/clip full screen button added.
- `ui/tests/slice7.mjs` on the copy covers all of the above; `slice4.mjs`, `slice5.mjs` and `checker.mjs` (10/10) still pass. `_scratch/retake/OLD-NEW.md` updated so left-out entries are only settled choices or old-page-later items.
