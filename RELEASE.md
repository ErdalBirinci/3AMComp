# Release checklist

Live: <https://3-a-m-compression-low-3b7czk.freebuff.site>
Preview: <https://3-a-m-compression-low-3b7czk-preview.freebuff.site>

Two lines, every time you ship a change to `index.html`, `styles.css`, `*.js` or an icon:

1. Bump `CACHE` in `sw.js` (`amcl-v10` → `amcl-v11` …). The worker precaches the whole shell in one
   `cache.addAll`; if any listed file is missing the batch fails and only visited files get cached.
2. Load the page once, then check `caches.keys()` returns only the new name and the cache holds every
   file in `SHELL` (15 entries today). A second reload must serve the new CSS from the network.

## Publishing

The app is plain static files — no build step to run for the game itself.

```sh
node tools/build-site.mjs        # copies the public files into dist/
```

Then deploy with the Sites manifest at `deploy/manifest.json` (a Worker that serves `dist/` via
`env.ASSETS`). `dist/` is throwaway output; never edit it by hand.

After deploying, confirm on the live URL: home screen renders, one card deals, `caches.keys()` shows
the current cache name, and `icons/og-1200x630.png` loads (link previews depend on `og:image` being
an absolute URL — update it in `index.html` if the domain changes).

## Playtesting

Open the game with `#debug` (e.g. `https://…/#debug`). Every deal, read, pick and advance is timed
and kept on the device in `localStorage` under `amcl.debug.v1`. At dawn, "Export session log" copies
the JSON — deals, read usage, decision times, the role gate when a player got one, and the final
table. Nothing is uploaded, and the button only exists in `#debug`.
