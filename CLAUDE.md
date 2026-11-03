# 2Dops (Djinja-C)

Windows desktop app (Electron 28). Content drafts and posts on the user's own AI key.

- Started 2026-11-03 from 2DSUITE's repo: `website/desk.html` (2Doppe) became
  `src/index.html` here, renamed 2Dops. **This repo is now the source.** The
  web copy at djinja-c.com/desk is the old one.
- The window follows 2DSUITE: frameless, the app bar (`.dj-appbar`) is the
  title bar (`-webkit-app-region:drag`), minimise / maximise / close in
  `.win-ctl` through `preload.js` (`window.win`). One instance. Any http(s)
  link opens in the user's browser, never inside the app.
- Looks: Djinja-C visual rules (`src/assets/djinja-visuals.css`, the rules in
  `djinja-c-intelligence/knowledge/visual-rules.md`). Nothing blinks.
- AI layer: the block between `// <<< LLM-LAYER:BEGIN` and `END` is 2DSUITE's
  provider layer. `npm test` compares it with 2DSUITE's when that repo is at
  `C:\Users\carlo\OneDrive\Djinja\Djinja` (or `TWODSUITE_REPO`).
- No long dash, no other product named, no persona names.
- Build output goes to `C:\Users\carlo\Djinja\build-out\2dops`, never OneDrive.
- Unsigned installer: Windows SmartScreen will say "More info, Run anyway".
- Launching from a Claude shell: clear `ELECTRON_RUN_AS_NODE` first.
