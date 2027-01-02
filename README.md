# 2Dops by Djinja-C

Marketing for local businesses that already exist. The owner pastes one link (Google Maps, website,
Instagram or Facebook); 2Dops learns the business and gets posts, review replies and quick wins ready to approve.

Live: https://2dops.pages.dev
Design canvas (the three Today looks): https://claude.ai/artifact/1crkdb28aSC9Ydu6K9kCuh
Brief: `..\Djinja\djinja-c-intelligence\knowledge\2dops-rebuild-prompt.md`

## What is built (2026-12-09)

- **One link in** (`site/index.html`, `#vOnboard`): exactly one input. "See it with a sample café" shows the app with a made-up business, always marked SAMPLE.
- **Learning** (`functions/api/gather.js`): reads the link.
  - Website: structured data (name, category, address, phone, hours, rating), description, photo, theme colour, social links, headlines (`readWebsite`, pure, tested).
  - Google Maps: Places API (New) text search from the link, with the server key `GOOGLE_PLACES_KEY` (Pages secret). Without it the API answers 503 `needsKey` and the app says so.
  - Instagram / Facebook: the link and handle only. Their pages are never scraped; reading posts needs the owner's sign-in (Meta's official API, not built yet).
  - Then Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) writes the brand profile from those facts only. Every fact keeps its source; a missing one shows "2Dops could not find this".
- **Today** (look B light, the default; look A dark with the theme button; look C **Focus**: one card at a time, Skip / Edit / Approve).
- **Calendar**: approved pieces, one a day, Copy and Open the platform.
- **Reviews**: reviews from the Maps listing (shown, not stored), drafted replies, Copy. Posting replies needs the Google Business connection (not built yet).
- **Create**: posts, offer, event, product, Google post, email; an optional one-line note. Missing facts become [YOUR OFFER], [DATE].
- **Brand**: everything found, with where it came from. Learn again, Start over.
- Installable Chrome app (manifest, service worker that never caches `/api/`, Install button). Brand colours, Orbitron / Inter / DM Mono, light by default with the shared `djinja_theme` key. No long dash anywhere: built from char codes and stripped from everything the AI writes.

## Not built yet

Accounts (Djinja-C single sign-on) and saving on the server (D1): the state lives in the browser for now.
Credits and the LemonSqueezy branch. Connections to Instagram, Facebook and Google Business (posting, review replies, insights).
Results screen. Translations (pt, es, fr, de, it). The landing page. Scheduled posting (Cron Trigger).

## Commands (PowerShell)

```
$env:Path = "C:\Users\carlo\AppData\Local\Programs\node-v24.21.0-win-x64;C:\Users\carlo\AppData\Local\Programs\PortableGit\cmd;$env:Path"
cd C:\Users\carlo\OneDrive\Djinja\2Dops
npm test
```

Deploy: the Cloudflare token from `..\Djinja\.env`, account `4dec8ba51b5773b42b3595acc1b4200f`, then
`npx wrangler@3 pages deploy --branch=main --commit-dirty=true` from this folder (it reads `wrangler.toml`, so the AI binding and Functions deploy).

## Lessons

- A model copies the JSON shape it is shown: every example in a prompt must itself be valid JSON with quoted strings. `firstJson` also repairs unquoted values (the real answer that broke the profile on 2026-12-09 is a test).
- The Write tool turns a written dash escape into the character: build such characters with `String.fromCharCode`.

## 2026-12-09 evening

- Logo 1 (pin and sparkle), chosen by Carlos: header, start screen, browser tab and the installable-app icons, plus a padded maskable icon for phones that crop to a circle. Master: `brand/2dops-logo-720.png`.
- Google Maps is switched on. Key "2Dops Places server" in Google Cloud project dsuite-500515 (2DSUITE), restricted to Places API (New), made by one Chrome agent and saved straight into `..\Djinja\.env` as `GOOGLE_PLACES_KEY` (never pasted in chat), then set as the Pages secret on `2dops`.
- Google sends no review texts and no photos for this account, even with every field asked for (checked with the real key). Reviews: the owner pastes a review and 2Dops drafts the reply; the facts keep Google's link to the business's reviews page. Reading and answering reviews for real needs the Google Business Profile connection.
- Google writes opening hours with a long dash: `tidyFacts` turns it into " to " (and any other long dash in a fact into a comma) before anything is shown or written.
- GitHub: https://github.com/carlosmorecrofts-dotcom/2Dops (public). The new app sits on top of the 2026-11-03 desktop-wrapper commit, which stays in the history. `docs/market-study.md` names other products, so it stays on this laptop only (gitignored, still in OneDrive). The full local history is kept in the branch `before-github-2026-12-09`, which is never pushed.
- Push with `git push` (local master goes to GitHub main).
- Correction (same evening): the local branch is `main`, not master. `git push` sends it to GitHub main.

## 2026-12-09: Today screen as the canvas, ads with real photos, accounts

- Today follows the design canvas exactly: Light = look B (daylight), Dark = look A (night glass), "One at a time" = look C (Focus, swipe right approves, left skips). All three are chosen in the account sheet (tap the round initials).
- Every post shows as the finished ad: the business's own photo with the headline and name on it. Photos come from the business website (Google gives none for this account). With no photo, the headline sits on a brand gradient. The sample uses TAKE photos (site/assets/sample).
- The writer returns a 2 to 5 word headline with every post.
- Accounts: Instagram, Facebook, Google Business, TikTok, YouTube, WhatsApp, X, LinkedIn, Pinterest, Threads. Found ones are prefilled from the website; Link stores the name or link; Open goes to the profile. Posting by itself needs Meta, Google and TikTok app approval; until then Approve copies the words and Open opens the account.
- A website-only start shows "None yet" for rating and reviews, and says what is missing "on your website", not "on Google".

## AI composer and connectors (2026-12-10)
- Create: post type (9), Camera (phone camera, or a live camera window on a computer), Upload, or a website photo. A new picture writes the post by itself.
- Generate the post with AI: /api/write kind compose. Workers AI vision (llama-4-scout, then gemma-3, llama-3.2-vision, llava) describes the photo, llama-3.3 writes headline and caption. Write with AI on each field rewrites only that one.
- Post: the finished ad is drawn at the network size (Instagram 1080 x 1350 and so on) as a JPEG. Phones get the share menu with the picture; computers download it, copy the caption and open the network.
- Straight posting: Facebook Page and Instagram through /api/connect/meta and /api/publish. Off until the Meta app exists: Pages secrets META_APP_ID, META_APP_SECRET (SEAL_KEY is set; copy in Djinja\.env as DOPS_SEAL_KEY). Redirect address https://2dops.pages.dev/api/connect/meta
- /api/img fetches website photos so the ad canvas can draw them.

## The look and the sign-in (2026-12-26)

- The start, the learning screen, the bar, the menu and the sign-in are the shared ones of every Djinja-C app. The files
  `site/assets/djinja-visuals.css`, `djinja-app.js`, `app-hex.jpg` and `logo.png` are copies: change them in
  `djinja-c-intelligence/design-convention/` and run `node convention.mjs sync` there. That folder's README is the
  place to start.
- Today and the other screens inside the app are the canvas Carlos approved and were not changed: 27 pictures (all
  views, light, dark, one at a time, phone and wide) are the same to the pixel before and after. There the shared bar
  and picture step aside (`body.in-app`). The app's own colours are called `--o-...`, because the shared look uses some
  of the same words for other things.
- 2Dops keeps its own light or dark choice (`dops_theme`) and opens dark: `data-theme-key` and `data-theme-default` on
  `<html>`.
- The app opens for a member whose plan has it (Studio). Not signed in, or without the plan, one card says what to do;
  without the plan the sample café still opens. The sign-in happens on djinja-c.com and comes back here.
- Signing out also forgets the Facebook connection of this browser. The work itself is still saved in the browser, not
  in the account.
- The server's own lock is still the Pages variable `ACCESS=paid`: it is turned on last, when the page with the
  sign-in is live.
- After changing a file in `site/`, raise `VERSION` in `site/sw.js`. The worker removes only its own old copies: the
  other apps on djinja-c.com keep theirs in the same place.

## 2026-12-28: 2Dforge is inside, and only Djinja-C uses it

- Two more tabs, Websites and Leads (`site/websites.js`, `site/websites.css`, `functions/api/site.js`, `prospects.js`, `photo.js`).
- The lock is on (`ACCESS = "paid"` in `wrangler.toml`). The website link sent to a business stays public.

## 2027-01-02: the map of Leads, the size of the buttons, the payment link

- **Leads** (`site/websites.js`, `functions/api/prospects.js`): every type of business is a button and one press
  searches. It asks Google Maps for the town typed, or for the piece of map on screen when the person moved the map or
  pressed "Search here". Google gives at most 60 for one question, so a full answer is asked again in four quarters:
  up to about 300, nobody twice, never more than 15 questions a press. A press during a search is done next.
- What one press costs: 1 to 15 questions at Google's "Text Search Enterprise" price (on 2027-01-02: 1,000 a month
  free, then $35 per 1,000). In credits: 3.5 for each page of 20, at most 53 (`CREDITS.page` in `functions/api/_lib.js`).
- One map is kept for the whole visit (`MAP`, `MAPEL`) and put back after every redraw. Full screen = `body.mapfull`
  plus the browser's own full screen; if the browser refuses, the map still fills the window.
- OPEN: Google allows its place results only on a Google map, and this one is OpenStreetMap. Changing it needs a browser
  key for the Maps JavaScript API, limited to djinja-c.com. https://developers.google.com/maps/documentation/places/web-service/policies
- **Size**: `--o-z` on the page (80 to 200%), set by `setZoom`, remembered in `dops_zoom`. Heights in `vh` are divided by
  it. Leaflet does not like a zoomed parent: the map undoes it (`zoom:calc(1 / var(--o-z))`).
- **Payment link**: djinja-c.com makes it (`/api/account/builder/orders`), 2Dops only shows and copies it. No Stripe
  address and no price is written in this app.
