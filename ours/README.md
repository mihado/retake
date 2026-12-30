# Our copy of Retake

Upstream: https://github.com/rafabittt/retake, MIT, by Rafael Bittencourt (LICENSE kept). We start from commit
`502685f` (tag `upstream-502685f`) and keep our own copy; nothing is pushed.

**Running:** on ollamaus, `~/Work/samu/_scratch/retake/` holds `app/` (this repo's retake/, tests/, bin/), `ours/`,
`project/` (films and notes), `data/` (the link's secret), `proxy.py`, `run.sh`. Container `retake-trial`, port 8772.

**Update it:** copy to a new folder beside `app/`, then `docker stop retake-trial; mv app app-old; mv app-new app;
docker start retake-trial`. Notes live in `project/review/`, not in `app/`.

**Notes:** `project/review/night1.json`, rewritten (new file renamed over it, so watch the modification time or the
folder) on every add, change, take-back, reply, approval, "fixed" and "take". Taken-back notes: `project/review/_deleted/`.

**What waits for Minh:** the list comes from "Waiting for Minh" in `spirited-wanderer/review-log.md` (on ollamaus) and
the files at the top of `_scratch/review` (both mounted read-only). A file that changes there becomes the next version
by itself, once it has lain still for 5 seconds. Choices: end an item with `[A | B | C]`; the answers are in
`project/answers.json` (`rt answers`). Every item's notes: `project/review/<id>.json`; `night1-lit` is `night1`.

**A film's json** sits beside it: `night1_v3.film.json` and `night1_v3.film.en.json`. Without them a note is found
on the new version by the second, not by the moment.

**Director:** `ours/rt` (see its first lines). **Tests:** `python3 -m unittest discover -s tests`, and
`PLAYWRIGHT=.../playwright-core/index.mjs node tests/browser_test.mjs`.

**Scripts read aloud:** `NAME.script.json` in `_scratch/review` with no sound beside it is read live by `ours/voice.py`
(our reference voice and names). The voice services listen on the host's localhost; `ours/relay.py` runs as container
`retake-voice` on the host network and passes only the speaking calls, over a socket in `_scratch/retake/voice/`.
What was read is kept in `project/review/_voice/`. Edits of a line: `project/wording.json`; taps: `project/verdicts.json`.
`retake answers` shows both.
