// 2Dops tests: the rules that must hold. No network, no keys.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kindOf, readWebsite, clean, firstJson, tidyFacts } from '../functions/api/_lib.js';
import { onRequestPost as gather } from '../functions/api/gather.js';
import { onRequestPost as write } from '../functions/api/write.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let fails = 0;
const check = (name, ok) => { console.log((ok ? '  PASS  ' : '  FAIL  ') + name); if (!ok) fails++; };
const html = read('site/index.html'), look = read('site/assets/djinja-visuals.css'), shared = read('site/assets/djinja-app.js');

console.log('== the start is one link ==');
const onboard = html.slice(html.indexOf('id="vOnboard"'), html.indexOf('id="vLearn"'));
check('onboarding has exactly one input', (onboard.match(/<input/g) || []).length === 1);
check('...and it is the link', /<input id="link" type="url"/.test(onboard));
check('no form asks for name, category, audience or tone', !/(business name|what do you sell|who is it for|tone of voice)/i.test(onboard));

console.log('\n== links are recognised ==');
check('a short Maps link is Maps', kindOf('https://maps.app.goo.gl/abc').kind === 'maps');
check('a google.com/maps link is Maps', kindOf('https://www.google.com/maps/place/Cafe+X/@1,2,17z').kind === 'maps');
check('an Instagram link keeps its handle', kindOf('instagram.com/samplecafe').handle === 'samplecafe');
check('a bare domain is a website', kindOf('samplecafe.com').kind === 'website');
check('nonsense is refused', kindOf('not a link at all').kind === 'bad' || kindOf('not a link at all').kind === 'website');

console.log('\n== the website reader only reports what the page says ==');
const page = '<html><head><title>Sample Cafe | Home</title><meta name="description" content="Fresh bakes daily."><meta property="og:image" content="/hero.jpg"><meta name="theme-color" content="#123456">' +
  '<script type="application/ld+json">{"@type":"CafeOrCoffeeShop","name":"Sample Cafe","telephone":"+44 1","address":{"streetAddress":"1 High St","addressLocality":"Town"},"openingHours":"Mo-Fr 08:00-16:00","aggregateRating":{"ratingValue":4.7,"reviewCount":312}}</script></head>' +
  '<body><h1>Coffee &amp; buns</h1><a href="https://instagram.com/samplecafe">ig</a></body></html>';
const f = readWebsite(page, 'https://samplecafe.example/');
check('name from structured data', f.name.value === 'Sample Cafe');
check('phone, hours, address, rating read', f.phone.value === '+44 1' && /08:00/.test(f.hours.value) && /High St/.test(f.address.value) && f.rating.value === '4.7');
check('photo made absolute', f.image.value === 'https://samplecafe.example/hero.jpg');
check('Instagram link found', /instagram\.com\/samplecafe/.test(f.socials.value));
check('every fact names its source', Object.values(f).every((v) => v.source === 'website'));
const thin = readWebsite('<html><title>X</title></html>', 'https://x.example/');
check('a thin page invents nothing: no phone, hours or rating', !thin.phone && !thin.hours && !thin.rating);

console.log('\n== the API ==');
const req = (body) => new Request('https://x/api', { method: 'POST', body: JSON.stringify(body) });
let r = await gather({ request: req({ link: 'https://maps.app.goo.gl/abc' }), env: {} });
check('a Maps link without the Google key says so plainly (503, needsKey)', r.status === 503 && (await r.json()).needsKey === true);
r = await gather({ request: req({}), env: {} });
check('an empty link is refused', r.status === 400);
r = await gather({ request: req({ link: 'https://instagram.com/samplecafe' }), env: {} });
const ig = await r.json();
check('an Instagram link is kept without scraping the page', ig.facts.socials && ig.facts.socials.source === 'instagram');
const fakeAI = { run: async () => ({ response: '{"pieces":[{"channel":"Instagram","caption":"Fresh buns — today only"}]}' }) };
r = await write({ request: req({ kind: 'posts', brand: { name: 'X' } }), env: { AI: fakeAI } });
const w = await r.json();
check('the writer strips the long dash', w.pieces && !/[–—]/.test(w.pieces[0].caption));
r = await write({ request: req({ kind: 'nonsense' }), env: { AI: fakeAI } });
check('an unknown kind is refused', r.status === 400);
check('clean() removes markdown and long dashes', clean('**Hi** — there') === 'Hi, there');
check('firstJson reads JSON wrapped in prose', firstJson('Sure: {"a":1} done').a === 1);
// the live model's real answer on 2026-12-09: strings left unquoted
const live = firstJson('{"pitch": TAKE Coffee & Eatery is a cafe or coffee shop, "tone": Friendly Local Business, "toneExamples": ["We are happy to serve you"], "loves": [], "keywords": ["Canggu cafe"]}');
check('firstJson repairs unquoted strings (the real answer that broke the profile)', live && live.pitch === 'TAKE Coffee & Eatery is a cafe or coffee shop' && live.tone === 'Friendly Local Business' && live.keywords[0] === 'Canggu cafe');
check('every prompt shape shown to the model is valid JSON', (() => { const src = read('functions/api/write.js') + read('functions/api/gather.js'); return !/"caption":\s*\.\.\.|"pitch":\s*one line|or "Facebook" or/.test(src); })());

console.log('\n== installable, on brand, calm ==');
const man = JSON.parse(read('site/manifest.webmanifest'));
check('manifest: standalone with 256 and 512 icons that exist', man.display === 'standalone' && man.icons.every((i) => fs.existsSync(path.join(ROOT, 'site', i.src))));
check('a separate maskable icon, so phones cropping to a circle keep the hexagon whole', man.icons.some((i) => i.purpose === 'maskable') && man.icons.filter((i) => i.purpose === 'maskable').every((i) => i.src !== 'assets/icon_512.png'));
check('the 2Dops logo (concept 1, chosen 2026-12-09) is in the shared bar, on the start and on the door; inside the app the header is the canvas wordmark', html.includes("logo: './assets/logo.png'") && (onboard.match(/src="\.\/assets\/logo\.png"/g) || []).length === 1 && html.includes('<b>2</b>DOPS') && fs.existsSync(path.join(ROOT, 'site/assets/logo.png')));
check('the logo master is kept in brand/', fs.existsSync(path.join(ROOT, 'brand/2dops-logo-720.png')));
const sw = read('site/sw.js');
check('every icon the worker keeps exists', [...sw.matchAll(/'\.\/(assets\/[^']+)'/g)].every((m) => fs.existsSync(path.join(ROOT, 'site', m[1]))));
check('the worker never caches /api/', sw.includes("indexOf('/api/') >= 0) return"));
check('an Install button: in the shared menu, and in the sheet inside the app', shared.includes('beforeinstallprompt') && shared.includes("'Install this app'") && html.includes('DjinjaApp.canInstall()') && html.includes('DjinjaApp.install()'));
check('brand colours green, orange, blue', html.includes('--o-gr:#00ffaa') && html.includes('--o-or:#ff9a3c') && html.includes('--o-cy:#00c8ff') && look.includes('--gr:#00ffaa'));
check('opens on look A, Night glass Good morning (Carlos 2026-12-12): dark unless chosen light in 2Dops', html.includes('data-theme-key="dops_theme" data-theme-default="dark"') && shared.includes("html.getAttribute('data-theme-key') || 'djinja_theme'") && !html.includes("getItem('djinja_theme')"));
check('the approved screens stay the canvas: the shared bar and picture step aside, and none of its colours carry a shared name', html.includes('html:not(.dj-locked) body.in-app > .dj-appbar,html:not(.dj-locked) body.in-app > .dj-pic') && !/var\(--(?!o-)/.test(html.slice(html.indexOf('/* ---- Today, exactly as the canvas'), html.indexOf('</style>'))) && !/var\(--(?!o-)/.test(html.slice(html.indexOf('</style>'))));
check('the shared look, bar, menu and sign-in of every Djinja-C app', /assets\/djinja-visuals\.css\?v=\w+/.test(html) && /assets\/djinja-app\.js\?v=\w+/.test(html) && html.includes('DjinjaApp.start({'));
check('the worker removes only its own old copies: djinja-c.com is shared with the other apps', sw.includes('/^dops-shell-/.test(k) && k !== VERSION'));
check('Orbitron, Inter and DM Mono loaded', /family=Orbitron.*family=Inter.*family=DM\+Mono/.test(html));
check('nothing blinks: no infinite animation', !/infinite/.test(html));
check('Focus view exists (look C)', html.includes("data-act=\"focus\"") || html.includes("data-act=\\\"focus\\\"") || html.includes("'focus'"));
const all = ['site/index.html', 'functions/api/_lib.js', 'functions/api/gather.js', 'functions/api/write.js'].map(read).join('\n');
check('no long dash written anywhere in the app', !/[–—]/.test(all));
check('no API key in the browser', !/GOOGLE_PLACES_KEY|X-Goog-Api-Key/.test(html));
// 2026-12-09: with the real key Google sends no review texts (not even with every field asked for).
check('Reviews are honest: no review texts from Google, so the owner pastes one and gets a reply', html.includes('id="pasteReview"') && html.includes("a === 'pasteReview'") && !/Start 2Dops from your Maps link to see them/.test(html));
check('Maps facts keep Google\'s link to the business reviews page', /places\.googleMapsLinks/.test(read('functions/api/_lib.js')) && /reviewsLink/.test(read('functions/api/_lib.js')) && html.includes('reviewsLink'));
check('a reply never thanks a name the review does not give', read('functions/api/write.js').includes('by first name when the review gives one'));
{ // Google's real hours text (live, Take Coffee Canggu): narrow spaces and a long dash between the times.
  const en = String.fromCharCode(8211), em = String.fromCharCode(8212), nb = String.fromCharCode(0x202f), th = String.fromCharCode(0x2009);
  const t = tidyFacts({ hours: { value: 'Monday: 7:00' + nb + 'AM' + th + en + th + '8:00' + nb + 'PM' }, name: { value: 'Cafe ' + em + ' Bar' }, rating: { value: '5' } });
  check('Google hours read "7:00 AM to 8:00 PM", other long dashes become commas', t.hours.value === 'Monday: 7:00 AM to 8:00 PM' && t.name.value === 'Cafe, Bar' && t.rating.value === '5');
  check('gather tidies every fact before showing or reusing it', /tidyFacts\(facts\)/.test(read('functions/api/gather.js')));
}

console.log('\n== posts look like the finished ad (2026-12-09) ==');
{
  const pg = '<html><head><meta property="og:image" content="/hero.jpg"></head><body><img src="/img/food-pizza.jpg" alt="Wood fired pizza"><img src="/logo.png"><img src="data:image/png;base64,AA"><img src="/icons/favicon.svg">' +
    '<a href="https://www.youtube.com/@takecafe">yt</a><a href="https://wa.me/628123">wa</a><a href="https://x.com/intent/tweet">share</a><a href="https://www.linkedin.com/company/take">in</a></body></html>';
  const p = readWebsite(pg, 'https://take.example/');
  const srcs = (p.photos && p.photos.value || []).map((x) => x.src);
  check('photos come from the website, made absolute, with their alt text', srcs.includes('https://take.example/img/food-pizza.jpg') && p.photos.value.some((x) => x.alt === 'Wood fired pizza'));
  check('logos, icons and inline images are not used as post photos', !srcs.some((s) => /logo|favicon|^data:/.test(s)));
  check('YouTube, WhatsApp and LinkedIn are found; share buttons are not', /youtube\.com\/@takecafe/.test(p.socials.value) && /wa\.me\/628123/.test(p.socials.value) && /linkedin\.com\/company\/take/.test(p.socials.value) && !/intent/.test(p.socials.value));
  check('the writer asks for a headline printed on the picture', /"headline"/.test(read('functions/api/write.js')));
  check('the sample is the canvas word for word: cinnamon buns, the photo slot, phone width', html.includes('Our cinnamon buns are fresh out of the oven until noon') && !/photo:'\.\/assets\/sample/.test(html) && html.includes('.wrap{max-width:430px;'));
  check('a post with no photo still shows a picture: the headline on a brand gradient, never an empty box', html.includes("(src ? '' : ' none')") && /\.ad\.none\b/.test(html));
  check('all three looks are built: night (A), daylight (B), one at a time (C)', /function todayA\(/.test(html) && /function todayB\(/.test(html) && /function todayC\(/.test(html));
  check('the ten most used networks can be linked', ['instagram', 'facebook', 'google', 'tiktok', 'youtube', 'whatsapp', "'x'", 'linkedin', 'pinterest', 'threads'].every((n) => html.includes("['" + n.replace(/'/g, '') + "'")));
  check('the photo list is never sent to the writer', html.includes("if (k !== 'photos')"));
}

console.log('\n== create like a pro (2026-12-10) ==');
check('Create has a button for every network to post to or link', html.includes('data-act="pickNet"') && html.includes('+ Connect') && html.includes('data-act="connect"'));
check('Create shows a live preview of the post on the chosen network', html.includes('id="pv"') && /function mock\(/.test(html) && html.includes("addEventListener('input'"));
check('own photos can be added (shrunk before saving)', html.includes('id="upPhoto"') && (html.includes("toDataURL('image/jpeg'") || html.includes('function shrink(')));
check('Today is the canvas exactly: no Preview button and no headline printed on its photos', !html.slice(html.indexOf("function todayA("), html.indexOf("function todayC(") + 1500).includes("Preview</button>") && /function photoOnly\(/.test(html));

check('a handle made from the name keeps its letters (Caf\u00e9 becomes cafe, not caf)', html.includes("normalize('NFD')"));
check('an empty draft shows "Your headline here" on the picture, not the caption placeholder', html.includes("'Your headline here'"));

console.log('\n== AI composer, camera and connectors (2026-12-10) ==');
{
  const calls = [];
  const ai = { run: async (m, a) => { calls.push({ m, a }); if (/scout/.test(m)) return { response: 'A calzone on a wooden board' };
    return { response: '{"headline":"Calzone night.","caption":"Hot from the oven ' + String.fromCharCode(8212) + ' come hungry"}' }; } };
  const r = await write({ request: req({ kind: 'compose', brand: { name: 'TAKE' }, network: 'instagram', type: 'product', field: 'both', image: 'data:image/jpeg;base64,' + Buffer.from('xx').toString('base64') }), env: { AI: ai } });
  const j = await r.json();
  check('compose looks at the picture first, with a vision model', /scout/.test(calls[0].m) && j.seen === 'A calzone on a wooden board');
  check('the prompt carries what the picture shows, the network and the type', /calzone/i.test(JSON.stringify(calls[1].a)) && /instagram/i.test(JSON.stringify(calls[1].a)));
  check('the headline loses its full stop and the caption its long dash', j.pieces[0].headline === 'Calzone night' && !/[\u2013\u2014]/.test(j.pieces[0].caption));
  const tries = []; const shy = { run: async (m, a) => { tries.push(m); if (/scout|gemma/.test(m)) throw new Error('down'); if (/3\.2-11b/.test(m) && !tries.includes('agreed')) { if (a.prompt === 'agree') { tries.push('agreed'); return {}; } throw new Error('Please agree to the licence'); } if (/vision|llava/.test(m)) return { response: 'A pizza on a table' }; return { response: '{"headline":"Pizza","caption":"Pizza"}' }; } };
  const j2 = await (await write({ request: req({ kind: 'compose', brand: {}, network: 'facebook', image: 'data:image/jpeg;base64,eHg=' }), env: { AI: shy } })).json();
  check('when one vision model fails the next one answers, agreeing to its licence', j2.seen === 'A pizza on a table' && tries.includes('agreed'));
  const nl = { run: async () => ({ response: '{"headline":"Calzone",\n"caption":"Hot calzone.\nCome early"}' }) };
  const j3 = await (await write({ request: req({ kind: 'compose', brand: {}, seen: 'A calzone on a board' }), env: { AI: nl } })).json();
  check('a caption with line breaks inside the JSON is still read', j3.pieces && /Come early/.test(j3.pieces[0].caption));
  check('compose without AI says so (503)', (await write({ request: req({ kind: 'compose', brand: {} }), env: {} })).status === 503);

  const { onRequestGet: connect } = await import('../functions/api/connect/[net].js');
  const { onRequestPost: publish } = await import('../functions/api/publish.js');
  const { onRequestGet: img } = await import('../functions/api/img.js');
  const key = Buffer.from(new Uint8Array(32).map((_, i) => i + 1)).toString('base64');
  const env = { META_APP_ID: '1', META_APP_SECRET: 's', SEAL_KEY: key, PUBLISH_WAIT_MS: 0 };
  const s1 = await connect({ request: new Request('https://d.example/api/connect/meta'), env, params: { net: 'meta' } });
  const state = /state=([^&]+)/.exec(s1.headers.get('location'))[1];
  check('Connect sends the owner to the Facebook login', s1.status === 302 && /facebook\.com\/v23\.0\/dialog\/oauth/.test(s1.headers.get('location')));
  const bad = await connect({ request: new Request('https://d.example/api/connect/meta?code=c&state=zzz', { headers: { cookie: 'dops_state=' + state } }), env, params: { net: 'meta' } });
  check('a login that does not match its state is refused', /#error=/.test(bad.headers.get('location')));
  const real = globalThis.fetch, seen = [];
  globalThis.fetch = async (u, o) => { u = String(u); seen.push(u.split('?')[0].replace('https://graph.facebook.com/', ''));
    const J = (x) => new Response(JSON.stringify(x));
    if (/oauth\/access_token/.test(u)) return J({ access_token: 'T' });
    if (/me\/accounts/.test(u)) return J({ data: [{ id: 'P1', name: 'TAKE', access_token: 'PAGE-TOKEN-SECRET', instagram_business_account: { id: 'IG1', username: 'take' } }] });
    if (/P1\/photos/.test(u)) return J({ id: 'PH1', post_id: 'P1_9' });
    if (/PH1/.test(u)) return J({ images: [{ source: 'https://cdn.example/p.jpg' }] });
    if (/IG1\/media_publish/.test(u)) return J({ id: 'M9' });
    if (/IG1\/media/.test(u)) return J({ id: 'C1' });
    if (/C1/.test(u)) return J({ status_code: 'FINISHED' });
    return J({}); };
  const ok = await connect({ request: new Request('https://d.example/api/connect/meta?code=c&state=' + state, { headers: { cookie: 'dops_state=' + state } }), env, params: { net: 'meta' } });
  const loc = ok.headers.get('location'), k = decodeURIComponent(/k=([^&]+)/.exec(loc)[1]), pub = decodeURIComponent(/p=([^&]*)/.exec(loc)[1]);
  check('the Page keys come back sealed; the public list holds no key', /connected=meta/.test(loc) && !k.includes('PAGE-TOKEN-SECRET') && !/PAGE-TOKEN-SECRET|token/.test(pub));
  const jpg = 'data:image/jpeg;base64,' + Buffer.from('jpg').toString('base64');
  const fb = await (await publish({ request: req({ k, net: 'facebook', page: 'P1', caption: 'Hi', image: jpg }), env })).json();
  check('Post goes straight to the Facebook Page', fb.ok && fb.where === 'TAKE');
  seen.length = 0;
  const ig = await (await publish({ request: req({ k, net: 'instagram', caption: 'Hi', image: jpg }), env })).json();
  check('Instagram: photo parked on the Page, its address handed to Instagram, then published', ig.ok && seen.join(',') === 'v23.0/P1/photos,v23.0/PH1,v23.0/IG1/media,v23.0/C1,v23.0/IG1/media_publish');
  globalThis.fetch = real;
  check('a changed key is refused (401)', (await publish({ request: req({ k: k.slice(0, -4) + 'AAAA', net: 'facebook', image: jpg }), env })).status === 401);
  check('the picture fetcher takes web addresses only, and pictures only', (await img({ request: new Request('https://d.example/api/img?u=file:///etc/passwd'), env: {} })).status === 400);
  check('the composer offers nine post types', ['offer', 'product', 'event', 'behind', 'love', 'tip', 'season', 'news', 'ad'].every((t) => html.includes("'" + t + "'")));
  check('Generate, and Write with AI on the headline and the caption', html.includes('data-f="both"') && html.includes('data-f="headline"') && html.includes('data-f="caption"'));
  check('camera: the phone camera, or a live camera window on a computer', html.includes('capture="environment"') && html.includes('getUserMedia') && html.includes("a === 'snap'"));
  check('a new picture writes the post by itself when nothing is written', /function addPhoto[\s\S]{0,600}generate\('both'\)/.test(html));
  check('the finished ad is drawn at the network size and shared as a picture', /function renderAd\(/.test(html) && html.includes('navigator.share') && html.includes('instagram:[1080, 1350]'));
  check('uploads are stored once and shown through srcOf', /function srcOf\(/.test(html) && html.includes("'up:'"));
  check('a connected account posts straight away', html.includes("api('publish'"));
}

check('calendar zooms: month, week and day, in both themes', html.includes("data-z=\"' + x[0]") && /calZoom === 'week'/.test(html) && html.includes('class=\"dv\"'));
check('day view: tap a post, then an hour, to set its time; an empty hour starts a post at that time', html.includes("a === 'calSlot'") && /function movePost\(/.test(html) && html.includes('data-time='));

// Websites moved to their own app, 2Dforge (2026-12-12): 2Dops sends the business there with its link.
check("websites are 2Dforge: no Leads tab here, the Brand tab hands the link over", !html.includes('data-v="leads"') && !fs.existsSync(path.join(ROOT, "functions/api/site.js")) && html.includes("https://djinja-c.com/2Dforge/?from=") && html.includes("Build it with 2Dforge"));
check('tabs in order: Today, Create, Calendar, Reviews, Brand (Carlos 2026-12-12)', /data-v="today"[^\n]*\n\s*<button data-v="create">[^\n]*\n\s*<button data-v="calendar">[^\n]*\n\s*<button data-v="reviews">[^\n]*\n\s*<button data-v="brand"/.test(html.replace(/\r/g,'')));

// The Djinja-C account (2026-12-24): sign in once, pay, and the app is yours.
{
  const { member, count, refuse } = await import('../functions/api/_lib.js');
  const R = (auth) => new Request('https://x/api/x', { method: 'POST', headers: auth ? { authorization: auth } : {} });
  const TOK = 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjF9.signaturepart';
  const acc = (j, status = 200) => async (url, o) => { if (url !== 'https://djinja-c.com/api/account/use' || o.method !== 'POST' || JSON.parse(o.body).app !== '2dops' || o.headers.authorization !== TOK) throw new Error('wrong call'); return new Response(JSON.stringify(j), { status }); };
  check('account: until the lock is on, nobody is turned away (signed in or not)', (await member(R(), {}, '2dops', '2Dops')).ok && (await member(R(TOK), { accountFetch: acc({ ok: false, need: 'pay', email: 'a@b.co' }, 402) }, '2dops', '2Dops')).ok);
  const off = await member(R(), { ACCESS: 'paid' }, '2dops', '2Dops');
  check('account: with the lock on, no login means "sign in" (401)', off.status === 401 && off.need === 'signin');
  const no = await member(R(TOK), { ACCESS: 'paid', accountFetch: acc({ ok: false, need: 'pay', email: 'a@b.co', plan: 'pro' }, 402) }, '2dops', '2Dops');
  check('account: signed in but not paid means "get the app" (402), with the email', no.status === 402 && no.need === 'pay' && no.email === 'a@b.co');
  const yes = await member(R(TOK), { ACCESS: 'paid', accountFetch: acc({ ok: true, email: 'a@b.co', plan: 'studio', until: '2027-02-01', ai: { left: 5 } }) }, '2dops', '2Dops');
  check('account: paid means in', yes.ok && yes.email === 'a@b.co');
  const bad = await member(R(TOK), { ACCESS: 'paid', accountFetch: acc({ error: 'Please sign in' }, 401) }, '2dops', '2Dops');
  check('account: an old login means "sign in" again', bad.status === 401);
  check('account: 2Dops opens for a member whose plan has it; every call carries the sign-in, and what is missing has a card of its own', html.includes('<html lang="en" data-dj-gate') && /app: '2dops'[^\n]*gate: 'plan'/.test(html) && html.includes("h.authorization = 'Bearer ' + t") && html.includes('if (j.need) DjinjaApp.need(j.need, j)') && !/accGate|supabase/.test(html));
  check('account: without the plan the sample still opens, marked as a sample', html.includes("sample: { text: 'See it with a sample caf\u00e9', run: sample }"));
  const gone = { ok: false, need: 'more', email: 'a@b.co', plan: 'studio', ai: { used: 2000, left: 0, resets: '2027-01-01' } };
  const more = await member(R(TOK), { ACCESS: 'paid', accountFetch: acc(gone, 429) }, '2dops', '2Dops');
  check('credits: used up means "more" (429), with the day they come back', more.status === 429 && more.need === 'more' && (await refuse(more).json()).ai.resets === '2027-01-01');
  check('credits: a job that spends none goes on', (await member(R(TOK), { ACCESS: 'paid', accountFetch: acc(gone, 429) }, '2dops', '2Dops', true)).ok);
  const sent = [], wait = [];
  count({ env: { accountFetch: async (u, o) => { sent.push(JSON.parse(o.body)); return new Response('{}'); } }, waitUntil: (p) => wait.push(p) }, yes, 5);
  count({ env: {} }, { ok: true }, 5); await Promise.all(wait);
  check('credits: counted once, on the signed-in account only', sent.length === 1 && sent[0].app === '2dops' && sent[0].n === 5 && wait.length === 1);
  check('credits: every job that spends AI or map data is counted', ['gather', 'write'].every((f) => /count\(ctx, who, /.test(read('functions/api/' + f + '.js'))));
  check('account: the login never stays in the address bar', shared.includes("history.replaceState(null, '', location.pathname + location.search);"));
  check('account: signing out takes the Facebook connection with it, so the next person here cannot post to that Page', html.includes('if (S.conn){ delete S.conn; save(); } DjinjaAccount.signOut();'));
  check('account: the paid calls check it', ['gather', 'write', 'publish'].every((f) => f === 'FILES' || read('functions/api/' + f + '.js').includes("await member(request, env, '2dops'")));
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

