# Dishwasher Timer

Tells you, right now, which delay-start setting to press so the dishwasher
finishes inside the morning window. Single static page, no backend, no build
step. Sibling of `pain-med-tracker`. Settings and the override are stored in
the browser's `localStorage`; nothing is sent to a server.

- runs on: either (static page; used on an iPhone from the home screen)
- Live (GitHub Pages, from the repo root): https://vsimilitude.github.io/dishwasher-timer/

## What it does

The machine's delay timer takes whole hours (0 = start now, 1–12). A cycle
takes about 1:50. The page picks the next finish window by the day the cycle
**finishes** and shows one of:

- **Green — Set delay N h.** It finishes inside the window (keeping the buffer
  before the latest end). Shows the finish time and how long the answer stays
  good, as a countdown.
- **Amber — N h, only X min spare.** It finishes after the buffer but before the
  latest end. Below it: wait mm:ss, then press a setting that lands inside.
- **Blue — wait.** Nothing lands in the window yet: press N h now (finishes early)
  or wait the countdown and press N h then. The page flips to green by itself.

If today's window is still ahead but can't be made even by starting now, it
says so and targets the next day.

Defaults (Settings, collapsed at the bottom; **Reset to defaults** restores them):
run time 1:50, max delay 12 h, buffer 10 min, windows Mon–Fri 7:00–7:50,
Sat 6:30–7:15, Sun 8:00–8:50. The latest end is the hard limit; finishing early
only means the dishes dry less well.

**Custom finish time** (switch under the answer) replaces the window for the next
run: latest end (required) and earliest (defaults to 50 min before). It targets
the next occurrence of that clock time, shows an "Override active" banner with
**Clear**, and clears itself once its latest end has passed.

The delay is treated as real elapsed hours (that is how the machine's countdown
works), and windows are built in local wall-clock time, so DST nights come out
right.

## Testing

```sh
node test.mjs          # pure logic tests (America/New_York, incl. DST nights)
python3 -m http.server 8000   # then http://localhost:8000/
```

`test.mjs` pulls the logic straight out of `index.html` (the block between the
`BEGIN LOGIC` / `END LOGIC` markers), so there is no copy to keep in sync.

Debug clock: `?now=2026-12-08T21:30` starts the clock at that local time and
keeps it ticking; add `&freeze` to stop it (`?now=2026-12-08T21:30&freeze`).
A "test clock" badge shows when either is active.

## Install on iPhone

1. Open the live URL in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. Launch it from the home-screen icon. It runs full-screen and works offline.

## Files

| File | Purpose |
|------|---------|
| `index.html` | The entire app (HTML + CSS + JS in one file). `compute()` holds all the logic. |
| `test.mjs` | Node tests for `compute()` and `overrideFromTimes()`. |
| `manifest.json` | PWA metadata so it installs as a real app. |
| `sw.js` | Service worker: network-first (new pushes show up on the next open), cached shell when offline. |
| `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Home-screen icons. |
| `make_icons.py` | Regenerates the icons (`python3 make_icons.py`, needs Pillow). |
