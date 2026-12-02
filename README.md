# 3 A.M. Compression Low

An empathy card game for the partners, families and friends of people with type 1 diabetes. Two to five
players, one phone, about fifteen minutes — played face to face, one turn at a time.

> The medical part of type 1 is measured at appointments. The load happens in kitchens: counting, guessing,
> watching a number, deciding whether helping is even the right move. This game makes four or five people take
> those decisions out loud.

- **Play:** https://3-a-m-compression-low-3b7czk.freebuff.site/
- **Project site:** https://erdalbirinci.github.io/3AMComp/
- **Print & play:** https://3-a-m-compression-low-3b7czk.freebuff.site/print.html

## Screenshots

Real screens from the app at phone width, played the way the table plays it: one phone, passed hand to hand.

<table>
  <tr>
    <td align="center" width="50%">
      <img src="screenshots/turn.png" alt="A card, three lines, and the Bandwidth each one costs" width="300">
      <br><sub><b>A turn.</b> One card, three lines, and the Bandwidth each one costs.</sub>
    </td>
    <td align="center" width="50%">
      <img src="screenshots/handoff.png" alt="Pass the phone to Mira, the Partner" width="300">
      <br><sub><b>Pass the phone.</b> One person decides; everyone else keeps their hands off.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="screenshots/dawn.png" alt="Dawn, with the trust reveal and the ending Still Learning" width="300">
      <br><sub><b>Dawn.</b> Trust is revealed once, as one number, for everyone.</sub>
    </td>
    <td align="center" width="50%">
      <img src="screenshots/home.png" alt="The 3 A.M. title screen" width="300">
      <br><sub><b>The title screen.</b> Installs to the home screen and runs with no signal.</sub>
    </td>
  </tr>
</table>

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

Source-available, not open source: play it, and pass it on unmodified, for personal and non-commercial use with
attribution. Translations, remixes, other editions and commercial use need permission first — ask in an issue.
The full terms are in [LICENSE](LICENSE).
