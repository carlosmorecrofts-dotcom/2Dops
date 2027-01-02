// A one-page website for a business, built from its Google Maps listing.
// GET  /api/site?id=<placeId>&s=a|b|c      -> the website itself (a link to send the owner; cached a day)
// POST /api/site {id, s}                    -> {html, link, pitch, name}
// Principles: phone first, one page, the one action (call / WhatsApp) always in reach, real photos,
// real reviews with names, hours and directions, search-ready (LocalBusiness data). Never a made-up fact.
import { json, ask, firstJson, clean, tidyFacts, RULES, member, refuse, count, CREDITS } from './_lib.js';

const FIELDS = 'id,displayName,primaryType,primaryTypeDisplayName,formattedAddress,nationalPhoneNumber,internationalPhoneNumber,rating,userRatingCount,regularOpeningHours,editorialSummary,reviews,googleMapsUri,photos,location';

export async function readById(id, key) {
  if (!/^[\w-]{10,}$/.test(id)) return { error: 'That is not a Google Maps place.' };
  const r = await fetch('https://places.googleapis.com/v1/places/' + id, { headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS } });
  if (!r.ok) return { error: 'Google Maps did not answer (' + r.status + ').' };
  return { place: await r.json() };
}

// What kind of business it is decides the button, the headings and the search data. First match wins.
export const GROUPS = [
  { id: 'rental', re: /rental|rent|bike|scooter|motor|car_rental|surfboard/i, want: 'rent', btn: 'Rent', why: 'Why ride with us', look: 'The bikes and the place', ld: 'LocalBusiness' },
  { id: 'stay', re: /hotel|hostel|guest_?house|villa|lodging|resort|homestay|bed_and_breakfast|inn/i, want: 'book a room', btn: 'Book a room', why: 'Why guests stay with us', look: 'The rooms and the place', ld: 'LodgingBusiness' },
  { id: 'food', re: /restaurant|cafe|coffee|bakery|bar|pub|food|warung|pizz|bistro|brunch|juice|ice_cream|dessert|meal/i, want: 'book a table', btn: 'Book', why: 'Why people come back', look: 'A look inside', ld: 'Restaurant' },
  { id: 'class', re: /yoga|gym|fitness|pilates|surf_?school|dive|diving|school|academy|dance|martial|crossfit|course/i, want: 'book a class', btn: 'Book a class', why: 'Why people train with us', look: 'Inside the studio', ld: 'SportsActivityLocation' },
  { id: 'care', re: /spa|massage|beauty|salon|nail|hair|barber|lash|brow|tattoo|dentist|dental|clinic|doctor|physio|chiropract|vet|veterinar|groom|wellness|skin/i, want: 'book an appointment', btn: 'Book', why: 'Why clients come back', look: 'A look inside', ld: 'LocalBusiness' },
  { id: 'tour', re: /tour|travel|transport|driver|taxi|trip|excursion|boat|snorkel/i, want: 'book a trip', btn: 'Book a trip', why: 'Why travel with us', look: 'On the road', ld: 'TravelAgency' },
  { id: 'shop', re: /store|shop|boutique|market|florist|laundry|pharmacy|optic|gallery|furniture|clothing/i, want: 'ask about something', btn: 'Ask', why: 'Why people shop with us', look: 'A look inside', ld: 'Store' },
];
export const OTHER = { id: 'other', want: 'ask about your services', btn: 'Contact us', why: 'Why people choose us', look: 'A look inside', ld: 'LocalBusiness' };
export function groupOf(p) {
  const s = (p.primaryType || '') + ' ' + ((p.primaryTypeDisplayName || {}).text || '') + ' ' + ((p.displayName || {}).text || '');
  return GROUPS.find((g) => g.re.test(s)) || OTHER;
}
export const isBike = (p) => groupOf(p).id === 'rental';

export function factsOf(p) {
  const f = {}; const put = (k, v) => { if (v) f[k] = { value: String(v), source: 'Google Maps' }; };
  put('name', p.displayName && p.displayName.text); put('category', p.primaryTypeDisplayName && p.primaryTypeDisplayName.text);
  put('address', p.formattedAddress); put('phone', p.internationalPhoneNumber || p.nationalPhoneNumber);
  put('rating', p.rating); put('reviewCount', p.userRatingCount); put('about', p.editorialSummary && p.editorialSummary.text);
  if (p.regularOpeningHours) put('hours', (p.regularOpeningHours.weekdayDescriptions || []).join('; '));
  tidyFacts(f);
  const o = {}; for (const k in f) o[k] = f[k].value; return o;
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const noDash = (s) => String(s || '').replace(/\s*[\u2013\u2014]\s*/g, ' to ');

export const STYLES = {
  a: { name: 'Warm', css: '--bg:#fbf6ee;--ink:#2b1d14;--mute:#7a6555;--acc:#c0532b;--card:#fff;--line:#eadfce;--head:Georgia,"Times New Roman",serif' },
  b: { name: 'Night', css: '--bg:#0d0f12;--ink:#f3efe8;--mute:#a59d91;--acc:#f2b33d;--onacc:#1a1200;--card:#171a1f;--line:#262a31;--head:"Helvetica Neue",Arial,sans-serif' },
  c: { name: 'Fresh', css: '--bg:#ffffff;--ink:#14231c;--mute:#5d6f66;--acc:#13865a;--card:#f3f8f5;--line:#dfeae4;--head:"Trebuchet MS",Arial,sans-serif' },
};

export function render(p, copy, s, origin) {
  const st = STYLES[s] || STYLES.a, f = factsOf(p), G = groupOf(p);
  const name = f.name || 'Our place';
  const digits = String(p.internationalPhoneNumber || '').replace(/[^\d]/g, '');
  const wa = digits ? 'https://wa.me/' + digits + '?text=' + encodeURIComponent('Hi ' + name + ', I would like to ' + G.want + '.') : '';
  const tel = f.phone ? 'tel:' + f.phone.replace(/[^\d+]/g, '') : '';
  const maps = p.googleMapsUri || '';
  const photo = (i) => p._photos ? p._photos[i] || '' : p.photos && p.photos[i] ? origin + '/api/photo?n=' + encodeURIComponent(p.photos[i].name) : '';
  const hero = photo(0);
  const gallery = [1, 2, 3, 4, 5, 6].map(photo).filter(Boolean);
  const reviews = (p.reviews || []).filter((r) => r.rating >= 4 && r.text && r.text.text).slice(0, 3);
  const stars = f.rating ? '★ ' + Number(f.rating).toFixed(1) + (f.reviewCount ? ' · ' + f.reviewCount + ' Google reviews' : '') : '';
  const main = wa ? { href: wa, label: G.btn + ' on WhatsApp' } : tel ? { href: tel, label: 'Call us' } : maps ? { href: maps, label: 'Find us' } : null;
  const hours = f.hours ? f.hours.split('; ').map((h) => { const i = h.indexOf(':'); return '<tr><td>' + esc(h.slice(0, i)) + '</td><td>' + esc(noDash(h.slice(i + 1).trim())) + '</td></tr>'; }).join('') : '';
  const ld = { '@context': 'https://schema.org', '@type': G.ld, name, address: f.address, telephone: f.phone, url: p._photos ? undefined : origin + '/api/site?id=' + p.id + '&s=' + s };
  if (f.rating) ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: f.rating, reviewCount: f.reviewCount };
  if (p.location) ld.geo = { '@type': 'GeoCoordinates', latitude: p.location.latitude, longitude: p.location.longitude };
  if (hero) ld.image = hero;
  const hi = (copy.highlights || []).slice(0, 3);
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + esc(name) + (f.category ? ' · ' + esc(f.category) : '') + '</title>' +
    '<meta name="description" content="' + esc(copy.tagline || f.about || name) + '">' +
    (hero ? '<meta property="og:image" content="' + esc(hero) + '">' : '') +
    '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>' +
    '<style>:root{' + st.css + '}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding-bottom:84px}' +
    'h1,h2{font-family:var(--head);line-height:1.15;margin:0 0 10px}h1{font-size:clamp(34px,8vw,60px)}h2{font-size:26px}a{color:var(--acc)}' +
    '.hero{position:relative;min-height:72vh;display:flex;align-items:flex-end;background:radial-gradient(120% 90% at 85% 0%,var(--acc),#111 75%) center/cover no-repeat;color:#fff}' +
    '.hero:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.05) 30%,rgba(0,0,0,.75))}' +
    '.hero .in{position:relative;z-index:1;padding:28px 22px;max-width:960px;margin:0 auto;width:100%}.hero p{margin:0 0 16px;font-size:18px;opacity:.95}' +
    '.stars{display:inline-block;background:rgba(0,0,0,.45);padding:4px 12px;border-radius:99px;font-size:14px;margin-bottom:12px}' +
    '.btn{display:inline-flex;align-items:center;justify-content:center;height:50px;padding:0 22px;border-radius:14px;background:var(--acc);color:var(--onacc,#fff);font-weight:700;white-space:nowrap;text-decoration:none;margin:0 8px 8px 0}' +
    '.btn.o{background:transparent;border:2px solid currentColor;color:inherit}' +
    'section{max-width:960px;margin:0 auto;padding:40px 22px}.hl{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}' +
    '.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px}.card b{display:block;margin-bottom:4px}' +
    '.gal{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.gal img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;display:block}' +
    'blockquote{margin:0}.who{color:var(--mute);font-size:14px;margin-top:8px}table{border-collapse:collapse;width:100%}td{padding:7px 0;border-bottom:1px solid var(--line)}td+td{text-align:right}' +
    '.bar{position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:var(--bg);border-top:1px solid var(--line)}.bar .btn{flex:1;margin:0;padding:0 10px;font-size:15px}' +
    'footer{text-align:center;color:var(--mute);font-size:13px;padding:24px}</style></head><body>' +
    '<header class="hero" style="' + (hero ? 'background-image:url(\'' + esc(hero) + '\')' : '') + '"><div class="in">' +
    (stars ? '<span class="stars">' + esc(stars) + '</span>' : '') + '<h1>' + esc(name) + '</h1>' +
    (copy.tagline ? '<p>' + esc(copy.tagline) + '</p>' : '') +
    (main ? '<a class="btn" href="' + esc(main.href) + '">' + esc(main.label) + '</a>' : '') +
    (maps ? '<a class="btn o" href="' + esc(maps) + '">Directions</a>' : '') + '</div></header>' +
    (copy.about || hi.length ? '<section><h2>' + G.why + '</h2>' + (copy.about ? '<p>' + esc(copy.about) + '</p>' : '') +
      (hi.length ? '<div class="hl">' + hi.map((h) => '<div class="card"><b>' + esc(h.title) + '</b>' + esc(h.text) + '</div>').join('') + '</div>' : '') + '</section>' : '') +
    (gallery.length ? '<section><h2>' + G.look + '</h2><div class="gal">' + gallery.map((g) => '<img loading="lazy" src="' + esc(g) + '" alt="' + esc(name) + '">').join('') + '</div></section>' : '') +
    (reviews.length ? '<section><h2>What guests say</h2><div class="hl">' + reviews.map((r) => '<div class="card"><blockquote>' + esc(noDash(r.text.text).slice(0, 320)) + (r.text.text.length > 320 ? '...' : '') + '</blockquote><div class="who">' + '★'.repeat(r.rating) + ' · ' + esc((r.authorAttribution && r.authorAttribution.displayName) || 'A guest') + ' on Google</div></div>').join('') + '</div></section>' : '') +
    '<section><h2>Visit</h2><div class="hl"><div class="card">' + (f.address ? '<b>Address</b>' + esc(f.address) + '<br>' : '') + (maps ? '<a href="' + esc(maps) + '">Open in Google Maps</a><br>' : '') + (f.phone ? '<b style="margin-top:12px">Phone</b><a href="' + esc(tel) + '">' + esc(f.phone) + '</a>' : '') + '</div>' +
    (hours ? '<div class="card"><b>Opening hours</b><table>' + hours + '</table></div>' : '') + '</div></section>' +
    '<footer>' + esc(name) + ' · Website by <a href="https://djinja-c.com/">Djinja-C</a></footer>' +
    (main ? '<nav class="bar"><a class="btn" href="' + esc(main.href) + '">' + esc(main.label) + '</a>' + (maps ? '<a class="btn o" href="' + esc(maps) + '">Directions</a>' : '') + '</nav>' : '') +
    '</body></html>';
}

export async function writeCopy(env, p) {
  const f = Object.assign(factsOf(p), p._profile || {}), said = (p.reviews || []).map((r) => r.rating + ' stars: ' + ((r.text && r.text.text) || '')).join('\n').slice(0, 3500);
  const text = await ask(env, 'You write the words for a small local business website. ' + RULES + ' Answer with one JSON object only.',
    'Facts:\n' + JSON.stringify(f) + '\n\nGoogle reviews:\n' + (said || 'none') +
    '\n\nReturn: {"tagline":"one short line, max 12 words","about":"two sentences about the place","highlights":[{"title":"2 to 4 words","text":"one sentence"}]}' +
    '\nUp to 3 highlights, each one something the reviews or facts actually say about the food, the place, the service or the location. Never a highlight about the rating, the number of reviews or the opening hours: the page shows those already. Write as the business ("we"). Use "" or [] when the facts do not show it.');
  const j = firstJson(text) || {};
  return {
    tagline: clean(noDash(j.tagline || '')), about: clean(noDash(j.about || '')),
    highlights: Array.isArray(j.highlights) ? j.highlights.filter((h) => h && h.title && h.text).map((h) => ({ title: clean(noDash(h.title)), text: clean(noDash(h.text)) })) : [],
  };
}

export function pitchFor(f, link, what) {
  return 'Hi ' + (f.name || 'there') + '! ' +
    (f.rating ? 'Your ' + Number(f.rating).toFixed(1) + ' stars from ' + f.reviewCount + ' Google reviews are great, ' : 'Your Google reviews are great, ') +
    'but people searching for ' + (typeof what === 'string' && what ? what : f.category ? f.category.toLowerCase() : 'you') + (f.city ? ' in ' + f.city : '') + ' cannot find a website for you. ' +
    'So I made one with your photos and reviews, have a look: ' + link + ' ' +
    'If you like it, I can tell you how to get it. Can I show you in 5 minutes?';
}

// The business's own data, as 2Dops gathered it, in the shape Google Maps gives.
export function placeFromBiz(biz, photos) {
  const v = (k) => biz.facts && biz.facts[k] ? biz.facts[k].value : '';
  const phone = String(v('phone') || '');
  const prof = {}; for (const k of ['pitch', 'tone', 'loves', 'audiences']) if (biz.profile && biz.profile[k]) prof[k] = biz.profile[k].value;
  const site = (v('photos') || []).map((x) => x && x.src).filter((u) => /^https:\/\//.test(u || ''));
  return {
    id: biz.placeId || 'own', displayName: { text: v('name') }, primaryTypeDisplayName: { text: v('category') }, primaryType: v('category'),
    formattedAddress: v('address'), nationalPhoneNumber: phone, internationalPhoneNumber: /^\+/.test(phone.trim()) ? phone : '',
    rating: v('rating') ? +v('rating') : undefined, userRatingCount: v('reviewCount') ? +v('reviewCount') : undefined,
    editorialSummary: v('about') ? { text: v('about') } : undefined,
    regularOpeningHours: v('hours') ? { weekdayDescriptions: String(v('hours')).split('; ') } : undefined,
    googleMapsUri: /^https:\/\/(maps\.app\.goo\.gl|(www\.)?google\.[a-z.]+\/maps)/.test(biz.link || '') ? biz.link : '',
    reviews: (biz.reviews || []).map((r) => ({ rating: r.rating, text: { text: r.text || '' }, authorAttribution: { displayName: r.author } })),
    _photos: (photos || []).filter((u) => /^(https:\/\/|data:image\/)/.test(u || '')).concat(site).slice(0, 7),
    _profile: prof,
  };
}

async function build(env, id, s, origin) {
  const got = await readById(id, env.GOOGLE_PLACES_KEY);
  if (got.error) return got;
  const copy = await writeCopy(env, got.place);
  return { place: got.place, html: render(got.place, copy, s, origin) };
}

export async function onRequestGet({ request, env, waitUntil }) {
  const u = new URL(request.url), id = u.searchParams.get('id') || '', s = STYLES[u.searchParams.get('s')] ? u.searchParams.get('s') : 'a';
  if (!env.GOOGLE_PLACES_KEY) return new Response('Not available', { status: 503 });
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const ck = new Request(u.origin + u.pathname + '?id=' + encodeURIComponent(id) + '&s=' + s + '&v=3');
  if (cache) { const hit = await cache.match(ck); if (hit) return hit; }
  const origin = u.origin + u.pathname.replace(/\/api\/site$/, '');
  const b = await build(env, id, s, origin);
  if (b.error) return new Response(b.error, { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const res = new Response(b.html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
  if (cache && waitUntil) waitUntil(cache.put(ck, res.clone()));
  return res;
}

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  const who = await member(request, env, '2dops', '2Dops'); if (!who.ok) return refuse(who);
  let b = {};
  try { b = await request.json(); } catch { /* empty */ }
  const s = STYLES[b.s] ? b.s : 'a', id = String(b.id || '');
  if (b.biz && b.biz.facts) {
    // The business's own website, from what 2Dops gathered. A Maps business also gets a link that stays up to date.
    const p = placeFromBiz(b.biz, Array.isArray(b.photos) ? b.photos.slice(0, 6) : []);
    if (!p.displayName.text) return json({ error: 'Learn the business first.' }, 400);
    const o = String(b.origin || '').replace(/\/$/, '');
    const html = render(p, await writeCopy(env, p), s, o);
    const link = b.biz.placeId && /^https:\/\/(2dops\.pages\.dev|djinja-c\.com\/2Dops)$/.test(o) ? o + '/api/site?id=' + encodeURIComponent(b.biz.placeId) + '&s=' + s : '';
    count(ctx, who, CREDITS.site);
    return json({ name: p.displayName.text, html, link });
  }
  if (!env.GOOGLE_PLACES_KEY) return json({ error: 'Google Maps is not switched on.' }, 503);
  const origin = String(b.origin || new URL(request.url).origin).replace(/\/$/, '');
  if (!/^https:\/\/(2dops\.pages\.dev|djinja-c\.com\/2Dops|[\w-]+\.2dops\.pages\.dev)$/.test(origin) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return json({ error: 'Unknown address.' }, 400);
  const out = await build(env, id, s, origin);
  if (out.error) return json({ error: out.error }, 422);
  const link = origin + '/api/site?id=' + encodeURIComponent(id) + '&s=' + s;
  const f = factsOf(out.place);
  count(ctx, who, CREDITS.siteMaps);
  return json({ name: f.name, html: out.html, link, pitch: pitchFor(f, link, (out.place.primaryTypeDisplayName || {}).text ? (out.place.primaryTypeDisplayName.text).toLowerCase() : '') });
}
