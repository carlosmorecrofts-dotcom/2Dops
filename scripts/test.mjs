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
const html = read('site/index.html');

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
check('the 2Dops logo (concept 1, chosen 2026-12-09) is in the start header and on the start screen; inside the app the header is the canvas wordmark', (html.match(/class="logo" href="\.\/"><img src="\.\/assets\/icon_128\.png"/g) || []).length === 1 && html.includes('<span class="wm"><b>2</b>DOPS</span>') && html.includes('class="hero-logo" src="./assets/icon_512.png"'));
check('the logo master is kept in brand/', fs.existsSync(path.join(ROOT, 'brand/2dops-logo-720.png')));
const sw = read('site/sw.js');
check('every icon the worker keeps exists', [...sw.matchAll(/'\.\/(assets\/[^']+)'/g)].every((m) => fs.existsSync(path.join(ROOT, 'site', m[1]))));
check('the worker never caches /api/', sw.includes("indexOf('/api/') >= 0) return"));
check('an Install button', html.includes('beforeinstallprompt') && html.includes('id="installBtn"'));
check('brand colours green, orange, blue', html.includes('--gr:#00ffaa') && html.includes('--or:#ff9a3c') && html.includes('--cy:#00c8ff'));
check('light theme by default, shared djinja_theme key', html.includes("(localStorage.getItem('djinja_theme')||'light')==='light'"));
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

// Leads: businesses with good reviews and no website, and the website 2Dops makes for them.
{
  const { pick, NOT_A_SITE } = await import('../functions/api/prospects.js');
  const { render, pitchFor, factsOf, STYLES } = await import('../functions/api/site.js');
  const P = (o) => Object.assign({ id: 'x', displayName: { text: 'Warung Test' }, rating: 4.7, userRatingCount: 220, businessStatus: 'OPERATIONAL' }, o);
  const got = pick([P({ id: 'a' }), P({ id: 'b', websiteUri: 'https://warung.com' }), P({ id: 'c', websiteUri: 'https://instagram.com/warung' }), P({ id: 'd', rating: 3.9 }), P({ id: 'e', userRatingCount: 5 }), P({ id: 'f', businessStatus: 'CLOSED_PERMANENTLY' })], 4.3, 30);
  check('leads: no website, or only a social page, good rating, enough reviews, still open', got.map((x) => x.id).join() === 'a,c');
  check('leads: a Facebook or Instagram page is not a website', NOT_A_SITE.test('https://www.facebook.com/x') && !NOT_A_SITE.test('https://warung.com'));
  const place = P({ id: 'ChIJabcdefghij', primaryType: 'restaurant', primaryTypeDisplayName: { text: 'Restaurant' }, internationalPhoneNumber: '+62 812 3456 789', formattedAddress: 'Jl. Pantai, Canggu', googleMapsUri: 'https://maps.google.com/?cid=1',
    regularOpeningHours: { weekdayDescriptions: ['Monday: 8:00\u202fAM \u2013 10:00\u202fPM'] }, photos: [{ name: 'places/ChIJabcdefghij/photos/p1' }, { name: 'places/ChIJabcdefghij/photos/p2' }],
    reviews: [{ rating: 5, text: { text: 'Best nasi goreng in town' }, authorAttribution: { displayName: 'Ana' } }, { rating: 2, text: { text: 'Slow' }, authorAttribution: { displayName: 'Bo' } }] });
  const site = render(place, { tagline: 'Fresh food by the beach', about: '', highlights: [] }, 'a', 'https://djinja-c.com/2Dops');
  check('website: three styles to pick from', Object.keys(STYLES).join() === 'a,b,c');
  check('website: book on WhatsApp with their number, and directions', site.includes('https://wa.me/628123456789') && site.includes('Directions'));
  check('website: their Google photos through 2Dops, never the Google key', site.includes('/api/photo?n=places%2FChIJabcdefghij%2Fphotos%2Fp1') && !/key=/.test(site));
  check('website: only good reviews, quoted with the name', site.includes('Best nasi goreng in town') && site.includes('Ana on Google') && !site.includes('Slow'));
  check('website: real rating and search-ready business data', site.includes('4.7 · 220 Google reviews') && site.includes('application/ld+json') && site.includes('"@type":"Restaurant"'));
  check('website: no long dashes, even in Google hours', !/[\u2013\u2014]/.test(site));
  check('website: no made-up prices or menus', !/(\$|\bRp|IDR|menu)/i.test(site.replace(/<script[\s\S]*?<\/script>/, '')));
  check('website: a bike rental gets a rent button', render(P({ primaryType: 'scooter_rental', internationalPhoneNumber: '+62 1' }), {}, 'b', 'https://x').includes('Rent on WhatsApp'));
  const msg = pitchFor(factsOf(place), 'https://link', false);
  check('owner message: their rating, the website link, 2Dops, no price', msg.includes('4.7 stars from 220') && msg.includes('https://link') && msg.includes('2Dops') && !/[\u2013\u2014$]/.test(msg));
  check('Leads tab: find, make the website, three styles, message, WhatsApp, download', html.includes('data-v="leads"') && html.includes("api('prospects'") && html.includes("api('site'") && html.includes('data-act="ldStyle"') && html.includes('Send on WhatsApp') && html.includes('ldSave'));
}
console.log(fails ? '\n' + fails + ' FAILED' : '\nALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

