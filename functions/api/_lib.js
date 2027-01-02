// 2Dops by Djinja-C: shared helpers for the API. No key ever reaches the browser.
export const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// Never the long dash, never markdown, in anything the AI writes.
// The two dashes are built from their codes so no file ever contains them.
const LONG_DASH = new RegExp('\\s*[' + String.fromCharCode(8211, 8212) + ']\\s*', 'g');
export function clean(s) {
  return String(s == null ? '' : s)
    .replace(LONG_DASH, ', ').replace(/,\s*,/g, ',')
    .replace(/\*\*|__|`|^#+\s*/gm, '').trim();
}

export function kindOf(link) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(link) ? link : 'https://' + link); } catch { return { kind: 'bad' }; }
  const h = u.hostname.replace(/^www\./, '');
  if (/^(maps\.app\.goo\.gl|goo\.gl)$/.test(h) || (/(^|\.)google\.[a-z.]+$/.test(h) && u.pathname.startsWith('/maps'))) return { kind: 'maps', url: u.href };
  if (/(^|\.)instagram\.com$/.test(h)) return { kind: 'instagram', url: u.href, handle: u.pathname.split('/').filter(Boolean)[0] || '' };
  if (/(^|\.)facebook\.com$/.test(h)) return { kind: 'facebook', url: u.href, handle: u.pathname.split('/').filter(Boolean)[0] || '' };
  return { kind: 'website', url: u.href };
}

const decode = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const meta = (html, re) => { const m = html.match(re); return m ? decode(m[1]) : ''; };

// Read what a website states about itself. Pure: takes the HTML, returns facts with their source.
export function readWebsite(html, url) {
  const facts = {};
  const put = (k, v) => { if (v && !facts[k]) facts[k] = { value: v, source: 'website' }; };
  for (const block of html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) || []) {
    try {
      const body = JSON.parse(block.replace(/^<script[^>]*>|<\/script>$/gi, ''));
      for (const it of [].concat(body['@graph'] || body)) {
        if (!it || typeof it !== 'object') continue;
        const type = String([].concat(it['@type'] || [])[0] || '');
        // A page describing itself (WebPage, WebSite, BreadcrumbList...) is not the business.
        if (/^(WebPage|WebSite|BreadcrumbList|ItemList|FAQPage|ImageObject|Organization|Menu|Offer|Product)$/.test(type) || !type) continue;
        put('name', it.name);
        put('category', type.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/ Or /g, ' or '));
        if (it.address) put('address', typeof it.address === 'string' ? it.address : [it.address.streetAddress, it.address.addressLocality, it.address.addressCountry].filter(Boolean).join(', '));
        if (it.address && typeof it.address === 'object') put('city', it.address.addressLocality);
        put('phone', it.telephone);
        if (it.openingHours) put('hours', [].concat(it.openingHours).join('; '));
        if (it.aggregateRating) { put('rating', String(it.aggregateRating.ratingValue || '')); put('reviewCount', String(it.aggregateRating.reviewCount || it.aggregateRating.ratingCount || '')); }
        put('priceLevel', it.priceRange);
      }
    } catch { /* a broken block is skipped */ }
  }
  put('name', meta(html, /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i) || meta(html, /<title[^>]*>([^<]+)/i).split(/\s[|\-:]\s/)[0]);
  put('about', meta(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i) || meta(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)/i));
  const img = meta(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i);
  if (img) { try { put('image', new URL(img, url).href); } catch { /* skip */ } }
  // Their own photos for the post previews: og:image plus the page's pictures, never logos or icons.
  // Google sends no photos for this account (checked 2026-12-09), so the website is the source.
  const seen = new Set(), photos = [];
  const addPhoto = (src, alt) => {
    let abs; try { abs = new URL(decode(src), url).href; } catch { return; }
    if (seen.has(abs) || !/^https?:/.test(abs) || /\.svg(\?|$)|logo|icon|favicon|sprite|avatar|badge|flag|qr|pixel|spacer/i.test(abs)) return;
    seen.add(abs); photos.push({ src: abs, alt: decode(alt || '') });
  };
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    const src = (tag.match(/\ssrc=["']([^"']+)["']/i) || [])[1];
    if (src && !/^data:/i.test(src)) addPhoto(src, (tag.match(/\salt=["']([^"']*)["']/i) || [])[1]);
  }
  if (img) addPhoto(img, 'og');
  if (photos.length) facts.photos = { value: photos.slice(0, 24), source: 'website' };
  put('color', meta(html, /<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)/i));
  const socials = [...new Set((html.match(/https?:\/\/(?:www\.)?(?:(?:instagram|facebook|tiktok|youtube|x|twitter|linkedin|threads)\.(?:com|net)|pinterest\.[a-z.]+|wa\.me)\/(?:company\/|in\/|@)?[A-Za-z0-9_.\-]+/gi) || []).filter(u => !/\/(?:sharer|share|intent|plugins|dialog)\b/i.test(u)))].slice(0, 10);
  if (socials.length) put('socials', socials.join(' '));
  const heads = (html.match(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi) || []).map((h) => decode(h.replace(/<[^>]+>/g, ''))).filter((t) => t.length > 2 && t.length < 90).slice(0, 6);
  if (heads.length) put('headlines', heads.join(' | '));
  facts.website = { value: url, source: 'website' };
  return facts;
}

// Facts arrive with long dashes (Google's hours are "7:00 AM (dash) 8:00 PM"). In hours the dash
// becomes " to ", anywhere else a comma. Google's narrow spaces before AM/PM become plain spaces.
const FACT_DASH = new RegExp('\\s*[' + String.fromCharCode(8211, 8212) + ']\\s*', 'g');
const NARROW_SPACE = new RegExp('[' + String.fromCharCode(0x202f, 0x2009) + ']', 'g');
export function tidyFacts(facts) {
  for (const [k, f] of Object.entries(facts || {})) {
    if (f && typeof f.value === 'string') f.value = f.value.replace(NARROW_SPACE, ' ').replace(FACT_DASH, k === 'hours' ? ' to ' : ', ');
  }
  return facts;
}

// Google Places API (New): only with the server key. Returns facts plus reviews (shown, never stored).
// Checked 2026-12-09 with the real key: Google sends no review texts and no photos for this
// account, even when every field is asked for, so reviews usually come back empty. The facts
// keep Google's link to the business's reviews page; the owner pastes a review to get a reply.
export async function readPlace(link, key) {
  let final = link;
  try { const r = await fetch(link, { redirect: 'follow' }); final = r.url || link; } catch { /* keep the link */ }
  const at = final.match(/\/place\/([^/@]+)/);
  const q = at ? decodeURIComponent(at[1].replace(/\+/g, ' ')) : '';
  const ll = final.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (!q) return { error: 'Could not read a place from that Maps link. Open the business on Google Maps, press Share, and paste that link.' };
  const fields = 'places.id,places.displayName,places.primaryTypeDisplayName,places.formattedAddress,places.nationalPhoneNumber,places.rating,places.userRatingCount,places.websiteUri,places.regularOpeningHours,places.editorialSummary,places.reviews,places.priceLevel,places.googleMapsLinks,places.addressComponents';
  const body = { textQuery: q, maxResultCount: 1 };
  if (ll) body.locationBias = { circle: { center: { latitude: +ll[1], longitude: +ll[2] }, radius: 500 } };
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields }, body: JSON.stringify(body) });
  if (!r.ok) return { error: 'Google Maps did not answer (' + r.status + ').' };
  const p = ((await r.json()).places || [])[0];
  if (!p) return { error: 'Google Maps found no business for that link.' };
  const f = {}; const put = (k, v) => { if (v) f[k] = { value: String(v), source: 'Google Maps' }; };
  put('name', p.displayName && p.displayName.text); put('category', p.primaryTypeDisplayName && p.primaryTypeDisplayName.text);
  put('address', p.formattedAddress); put('phone', p.nationalPhoneNumber); put('rating', p.rating); put('reviewCount', p.userRatingCount);
  put('website', p.websiteUri); put('about', p.editorialSummary && p.editorialSummary.text);
  put('reviewsLink', p.googleMapsLinks && p.googleMapsLinks.reviewsUri);
  const town = (p.addressComponents || []).find((c) => (c.types || []).includes('locality')) || (p.addressComponents || []).find((c) => (c.types || []).some((t) => /sublocality|administrative_area_level_3/.test(t)));
  put('city', town && town.longText);
  if (p.regularOpeningHours) put('hours', (p.regularOpeningHours.weekdayDescriptions || []).join('; '));
  const reviews = (p.reviews || []).map((v) => ({ author: (v.authorAttribution && v.authorAttribution.displayName) || 'A customer', rating: v.rating, text: (v.text && v.text.text) || '', when: v.relativePublishTimeDescription || '' }));
  return { facts: f, reviews, placeId: p.id };
}

export async function ask(env, system, user) {
  if (!env.AI) return null;
  const out = await env.AI.run(MODEL, { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 1200 });
  const v = out && (out.response != null ? out.response : out.result);
  // Some models hand back JSON already parsed: give the callers text either way.
  return v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v);
}

export function firstJson(text) {
  // The model may wrap the object in prose or code fences: try every balanced {...} from the first.
  const s = String(text || '');
  for (let i = s.indexOf('{'); i >= 0; i = s.indexOf('{', i + 1)) {
    let depth = 0, inStr = false, esc = false;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) {
        const chunk = s.slice(i, j + 1);
        try { return JSON.parse(chunk); } catch { /* try the repair below */ }
        try { return JSON.parse(repairJson(chunk)); } catch { break; }
      }
    }
  }
  return null;
}

// A model sometimes writes "pitch": A cafe in town, with the text unquoted. Quote such values.
export function repairJson(s) {
  // The value must START with a character that cannot begin JSON (so the space after the colon
  // cannot be taken as the start of the value, which wrapped arrays in quotes).
  return s.replace(/(:\s*)(?!true\b|false\b|null\b)([^\s"\[{\d\-][^,}\]\n]*?)(\s*[,}\]])/g,
    (m, a, v, b) => a + JSON.stringify(v.trim()) + b);
}

export const RULES = 'Use ONLY the facts given. Never invent a fact, a price, an offer, a number or a quote. If something is unknown, leave it out. No long dashes. No markdown, no hashtags unless asked, no emoji.';

// ---- reading a photo: Cloudflare's vision models, tried in order until one answers.
const SEE = 'Describe this photo in one or two plain sentences for writing a social media post: what food, drink, product, people or place it shows, the colours and the mood. Only what you can see. No names, prices or places unless they are written in the photo.';
function toB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
export async function see(env, bytes) {
  if (!env.AI || !bytes || !bytes.length) return { text: '', by: '' };
  const url = 'data:image/jpeg;base64,' + toB64(bytes), ints = () => Array.from(bytes);
  const chat = (m) => () => env.AI.run(m, { messages: [{ role: 'user', content: [{ type: 'text', text: SEE }, { type: 'image_url', image_url: { url } }] }], max_tokens: 160 });
  const tries = [
    ['llama-4-scout', chat('@cf/meta/llama-4-scout-17b-16e-instruct')],
    ['gemma-3', chat('@cf/google/gemma-3-12b-it')],
    ['llama-3.2-vision', async () => {
      const m = '@cf/meta/llama-3.2-11b-vision-instruct', arg = { messages: [{ role: 'user', content: SEE }], image: ints(), max_tokens: 160 };
      try { return await env.AI.run(m, arg); } catch (e) { if (!/agree/i.test(String(e && e.message))) throw e; await env.AI.run(m, { prompt: 'agree' }); return env.AI.run(m, arg); }
    }],
    ['llava', () => env.AI.run('@cf/llava-hf/llava-1.5-7b-hf', { image: ints(), prompt: SEE, max_tokens: 160 })]
  ];
  for (const [by, run] of tries) {
    try { const o = await run(); const v = o && (o.response || o.description || o.result); if (v && String(v).trim().length > 10) return { text: clean(String(v)).replace(/\s+/g, ' ').slice(0, 400), by }; } catch { /* next model */ }
  }
  return { text: '', by: '' };
}
// The picture sent with a request: a data URL from the phone, or the address of a photo on the web.
export async function imageBytes(b) {
  const m = /^data:image\/[a-z+]+;base64,(.+)$/i.exec(String(b.image || ''));
  if (m) { const s = atob(m[1]); if (s.length > 6e6) return null; return Uint8Array.from(s, (c) => c.charCodeAt(0)); }
  if (/^https?:\/\//i.test(String(b.imageUrl || ''))) {
    try { const r = await fetch(b.imageUrl, { headers: { 'user-agent': 'Mozilla/5.0 (2Dops picture reader)' } }); if (!r.ok || !/^image\//i.test(r.headers.get('content-type') || '')) return null; const buf = new Uint8Array(await r.arrayBuffer()); return buf.length > 6e6 ? null : buf; } catch { return null; }
  }
  return null;
}

// ---- connectors: the owner's keys are sealed with SEAL_KEY and only ever opened here.
export const GRAPH = 'https://graph.facebook.com/v23.0';
const b64u = (u8) => toB64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function sealKey(env) { return env.SEAL_KEY ? crypto.subtle.importKey('raw', Uint8Array.from(atob(env.SEAL_KEY), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt', 'decrypt']) : null; }
export async function seal(env, obj) {
  const k = await sealKey(env); if (!k) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64u(out);
}
export async function unseal(env, s) {
  try { const k = await sealKey(env); const b = unb64u(s); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)))); } catch { return null; }
}
export async function getJ(u) { try { const r = await fetch(u); return await r.json(); } catch { return {}; } }
export async function postJ(u, form) { try { const r = await fetch(u, { method: 'POST', body: form instanceof FormData ? form : new URLSearchParams(form) }); return await r.json(); } catch { return {}; } }


// ---- The Djinja-C account (2026-12-24) ----
// One payment, one plan, every app: people sign in once at djinja-c.com (auth.html) and every app sends that login
// as "Authorization: Bearer <token>". djinja-c.com/api/account/use says who it is, whether their plan opens this
// app, and how many of the month's AI credits are left (one pot for all the apps).
// ACCESS = "paid" (a Pages variable) turns the lock on: then only an account whose plan opens the app gets the work
// done. Until then nobody is turned away; the work of someone who has a plan is counted either way.
export const ACCOUNT_USE = 'https://djinja-c.com/api/account/use';
// What a job costs, in AI credits. One credit is one US cent of AI and map data at most.
export const CREDITS = { write: 1, look: 1, learn: 1, learnMaps: 5, site: 1, siteMaps: 8, page: 3.5 }; // page: 20 businesses from Google Maps; a lead search takes 1 to 15 of them
function account(env, auth, body) {
  return (env.accountFetch || fetch)(ACCOUNT_USE, { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
// free: this job spends no credits, so it goes on when they are used up.
export async function member(request, env, app, name, free) {
  const lock = String(env.ACCESS || '').toLowerCase() === 'paid';
  const auth = request.headers.get('authorization') || '';
  const signin = { status: 401, need: 'signin', error: 'Sign in with your Djinja-C account to use ' + name + '.' };
  if (!/^Bearer\s+[\w.-]{20,4000}$/.test(auth)) return lock ? signin : { ok: true };
  let who = null;
  try { who = await (await account(env, auth, { app })).json(); } catch { who = null; }
  if (!who || !who.email) return lock ? signin : { ok: true };
  if (who.ok || (free && who.need === 'more')) return { ok: true, email: who.email, plan: who.plan, until: who.until || null, count: { auth, app } };
  if (!lock) return { ok: true, email: who.email };
  if (who.need === 'more') return { status: 429, need: 'more', email: who.email, ai: who.ai, error: 'The AI credits of this month are used up.' };
  return { status: 402, need: 'pay', email: who.email, plan: who.plan, error: name + ' is for the Djinja-C team.' };
}
export function refuse(m) { return json({ error: m.error, need: m.need, email: m.email, plan: m.plan, ai: m.ai }, m.status); }
// The job is done: count its credits, after the answer has gone. A job that failed never gets here.
export function count(ctx, who, n) {
  if (!who.count || !n) return;
  const p = account(ctx.env, who.count.auth, { app: who.count.app, n }).catch((e) => console.log('credits not counted', String((e && e.message) || e)));
  if (ctx.waitUntil) ctx.waitUntil(p);
}
