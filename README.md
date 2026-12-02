# 3 A.M. Compression Low

An empathy card game for the partners, families and friends of people with type 1 diabetes. Two to five
players, one phone, about fifteen minutes — played face to face, one turn at a time.

> The medical part of type 1 is measured at appointments. The load happens in kitchens: counting, guessing,
> watching a number, deciding whether helping is even the right move. This game makes four or five people take
> those decisions out loud.

- **Play:** https://3-a-m-compression-low-3b7czk.freebuff.site/
- **Project site:** https://erdalbirinci.github.io/3AMComp/
- **Print & play:** https://3-a-m-compression-low-3b7czk.freebuff.site/print.html

## How it plays

Three acts — morning, evening, 3 a.m. — with eight scenes each, for twenty-four cards in total. Every turn one
player is named, a card is dealt, and they pick one of three lines. Nobody sees the score until dawn.

- **Bandwidth** starts at 6 (max 8, no refills) and is spent by the option you choose.
- **Trust** is hidden for the whole game and revealed once, at dawn, as a single number.
- **The read** lets the table ask for one honest clue per act, free.
- **Roles** (partner, parent, sibling, friend, roommate) unlock one extra line per card that only they can see.

There are four endings. None of them grades you on being good at diabetes.

This is a game, not a medical guide: several options are deliberately bad, and nothing here replaces a care
plan or a clinician.

## Running it

No build step and no dependencies — it is static files and ES modules.

```bash
python3 -m http.server 8000   # or any static server
# open http://127.0.0.1:8000/
```

`#debug` at the end of the URL records the session to the console.

Installable as a PWA: the service worker caches the shell, so the game runs offline after the first load.
Bump `CACHE` in `sw.js` whenever a shell file changes.

## Layout

| Path | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Screens, layout and event wiring |
| `game.js` | State machine: turns, bandwidth, trust, endings |
| `data.js` | Acts, roles and the 24 scenarios with their options |
| `print.html`, `print.js`, `print.css` | Print-and-play deck and host sheet |
| `docs/` | The project landing page published with GitHub Pages |
| `tools/build-site.mjs` | Builds `dist/` (single-file Worker bundle) for deployment |
| `deploy/` | Worker entry and deployment manifest |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline shell, app manifest, artwork |
| `REVIEW-BRIEF.md` | One-page brief for a type 1 reviewer |
| `RELEASE.md` | Release checklist and live URLs |

## License

Content is provided for personal and non-commercial play. If you want to adapt or republish it, open an issue
first.
