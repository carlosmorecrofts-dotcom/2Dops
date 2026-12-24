# 2Dops plan

Source brief: `C:\Users\carlo\OneDrive\Djinja\Djinja\djinja-c-intelligence\knowledge\2dops-rebuild-prompt.md`

## Order of work

1. Market study (done): `docs/market-study.md`.
2. This plan.
3. Three looks for the Today screen, rendered as mock-ups. Carlos picks one. Connector to name first: ElevenLabs `creative_generate_image` for concept art, plus rendered HTML variants through `.claude/skills/design-iterations`. Nothing is built before he picks.
4. Gatherer on 5 real Google Maps links of different kinds (cafe, salon, gym, trade, shop). Brand profiles shown to Carlos before any screen is built. Needs `GOOGLE_PLACES_KEY` (Carlos). Until then, saved fixtures.
5. Screens: Today, Calendar, Reviews, Create, Brand, Results.
6. Account, credits, LemonSqueezy branch, PWA, i18n (pt, es, fr, de, it), landing page with live demo.

## Stack

Cloudflare Pages + Functions, D1, Workers AI or the Djinja-C provider layer, Cron Trigger for scheduled posts. Secrets only in Pages secrets. Browser never holds a key.

## Data model (D1)

- `businesses` (id, owner, place_id, source_url, created_at)
- `brand_profiles` (business_id, field, value, source, found) one row per fact, `found = 0` means "2Dops could not find this"
- `posts` (id, business_id, channel, caption, image, status draft/approved/scheduled/posted, scheduled_at)
- `reviews` (id, business_id, place_review_id, rating, reply_draft, status)
- `credits` (owner, balance, ledger)

Review text and photos are fetched fresh and not kept beyond what Google's terms allow.

## Tests (`npm test`)

Profile extraction on saved fixtures (no live calls); onboarding has exactly one input; every profile field has a source or "not found"; PWA checks; visual-rules colours; i18n completeness; no competitor names in app, code, tests or website (docs excluded); no long dashes.

## Needs Carlos

1. Google Places API key (server): https://console.cloud.google.com/apis/library/places.googleapis.com
2. Meta app review for Instagram business API: https://developers.facebook.com/apps/
3. Google Business Profile API access request: https://developers.google.com/my-business/content/prereqs
4. LemonSqueezy product for 2Dops: https://app.lemonsqueezy.com/products
5. GitHub repo `carlosmorecrofts-dotcom/2Dops` (no `gh` on this laptop): https://github.com/new

## Today screen: three looks, all kept (2026-12-09)

Carlos: "i want 1, 2, 3". Canvas: https://claude.ai/artifact/1crkdb28aSC9Ydu6K9kCuh

- Look A (Night glass) = the dark theme.
- Look B (Daylight) = the light theme, the default, like djinja-c.com.
- Look C (One card at a time) = a Focus view switched on from Today, in either theme: one big card, Skip / Edit / Approve, swipe to approve or skip.

Next: the same three-look treatment for Calendar, Reviews, Create and Brand on the same canvas.

## Status 2026-12-24 (the 2026-11-17 session merged in)

- The 2026-11-17 session's study and plan (commit c18308f) and the whole build that followed are in main. Commit 8c77bf4 holds exactly the same files as that branch's last commit (e66cf63). The local branch before-github-2026-12-09 is kept as history only.
- The market study stays on this laptop only (.gitignore): it names other products and the GitHub repo is public.
- Changed since this plan was written:
  - Payments are Stripe (live since 2026-12-24 in the Djinja-c account), not LemonSqueezy. A 2Dops payment link carries the note app=2dops, and the webhook puts 2Dops on the buyer's Djinja-C account.
  - Sign-in is the Djinja-C account (djinja-c.com/auth.html). The server asks djinja-c.com/api/account/me before gather, write and publish. The lock (Pages variable ACCESS=paid) stays off until 2Dops has a price.
  - Websites for businesses moved out to 2Dforge (djinja-c.com/2Dforge).
  - Live at djinja-c.com/2Dops. Opens on look A (Night glass, "Good morning"). Tabs: Today, Create, Calendar, Reviews, Brand.
  - The D1 tables above are not built: drafts and the brand profile live in the browser for now.
- Needs Carlos, now:
  1. Google Places key: done.
  2. Meta app (META_APP_ID, META_APP_SECRET; redirect https://2dops.pages.dev/api/connect/meta): still open.
  3. Google Business Profile API access: not started.
  4. A monthly and a yearly price for 2Dops (Stripe link with app=2dops), then ACCESS=paid.
  5. GitHub repo: done.
