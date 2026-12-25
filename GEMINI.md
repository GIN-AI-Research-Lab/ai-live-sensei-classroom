# Project context for Gemini CLI

Vietnamese JLPT web app (plain HTML/CSS/JS, no build step, served by server.py). A reviewer checks every task.

Before doing any task, read `E:\sensei-tam\gemini\QUY-TAC.md` (hard rules, testing, definition of done, report format) and follow the task brief you were given.

Non-negotiable:
- Never read or print `.env` or `env.js`; never use API keys; never open a live Gemini session (test only with `?noLive&moPhong`).
- Do not run `git commit`, `git add`, `git stash`, `git reset`, `git clean` or `git push`.
- Edit only the files the brief lists. Everything else is read-only.
- Drive C: is almost full: set TEMP and TMP to `E:\sensei-tam\tmp` before running node, Chrome or ffmpeg.
- Code comments in Vietnamese without diacritics; UI text in Vietnamese with diacritics.
