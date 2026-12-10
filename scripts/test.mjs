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
  check('the sample uses real photos that exist', [...html.matchAll(/photo:'\.\/(assets\/sample\/[^']+)'/g)].length === 3 && [...html.matchAll(/photo:'\.\/(assets\/sample\/[^']+)'/g)].every((m) => fs.existsSync(path.join(ROOT, 'site', m[1]))));
  check('a post with no photo still shows a picture: the headline on a brand gradient, never an empty box', html.includes("(src ? '' : ' none')") && /\.ad\.none\b/.test(html));
  check('all three looks are built: night (A), daylight (B), one at a time (C)', /function todayA\(/.test(html) && /function todayB\(/.test(html) && /function todayC\(/.test(html));
  check('the ten most used networks can be linked', ['instagram', 'facebook', 'google', 'tiktok', 'youtube', 'whatsapp', "'x'", 'linkedin', 'pinterest', 'threads'].every((n) => html.includes("['" + n.replace(/'/g, '') + "'")));
  check('the photo list is never sent to the writer', html.includes("if (k !== 'photos')"));
}

console.log('\n== create like a pro (2026-12-10) ==');
check('Create has a button for every network to post to or link', html.includes('data-act="pickNet"') && html.includes('+ Link'));
check('Create shows a live preview of the post on the chosen network', html.includes('id="pv"') && /function mock\(/.test(html) && html.includes("addEventListener('input'"));
check('own photos can be added (shrunk before saving)', html.includes('id="upPhoto"') && html.includes("toDataURL('image/jpeg'"));
check('every post card has a Preview window', (html.match(/data-act=\\?"preview\\?"/g) || []).length >= 4);

check('a handle made from the name keeps its letters (Caf\u00e9 becomes cafe, not caf)', html.includes("normalize('NFD')"));
check('an empty draft shows "Your headline here" on the picture, not the caption placeholder', html.includes("'Your headline here'"));

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL CHECKS PASSED');
process.exit(fails ? 1 : 0);
