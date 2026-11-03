// 2Dops (src/index.html, was 2Doppe / Djinja-C Desk): content drafts and posts on your own AI key.
//
// Carlos, 2026-10-05: "I need content drafts and posts ... once I run out of
// credit ... it takes about one month to renew. I ain't got all that time. ...
// No agent names ... just discipline names."
//
// Runs the real code: the block between DESK-PURE markers is sliced out of the
// page and run in Node. Rename the markers and this throws.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(REPO, 'src/index.html'), 'utf8').replace(/\r\n/g, '\n');
// The AI provider layer is generated from 2DSUITE's; checked only when that repo is on this machine.
const SUITE = process.env.TWODSUITE_REPO || 'C:/Users/carlo/OneDrive/Djinja/Djinja';
const desktop = fs.existsSync(path.join(SUITE, 'src/index.html')) ? fs.readFileSync(path.join(SUITE, 'src/index.html'), 'utf8').replace(/\r\n/g, '\n') : null;
let failures = 0;
function check(name, ok, detail){
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (!ok && detail ? '   <- ' + detail : ''));
  if(!ok) failures++;
}
function slice(src, a, b){
  const i = src.indexOf(a); if(i < 0) throw new Error('anchor missing: ' + a);
  const j = src.indexOf(b, i); if(j < 0) throw new Error('anchor missing: ' + b);
  return src.slice(i, j);
}
const pure = slice(page, '// <<< DESK-PURE:BEGIN', '// >>> DESK-PURE:END');
const K = new Function(pure + '\nreturn { DESK_PLATFORMS, DESK_DISCIPLINES, DESK_BRAND_FIELDS, DESK_RULES, DESK_STARTER, deskFind, deskBrandText, deskBuildPrompt, deskRefinePrompt, deskClean, deskParsePieces, deskPlatformOf, deskCount, deskBlanks, deskComposeUrl, deskMonthKey, deskDayKey, deskWeekDays, deskAllowed, deskTokensText, deskExportData, deskImportData, deskMerge };')();

console.log('--- the desks ---');
const labels = K.DESK_DISCIPLINES.map(d => d.label);
check('four desks, named for the work', labels.join(' | ') === 'Social Media | Copywriting | Email Marketing | SEO', labels.join(' | '));
check('no persona names: a desk is a discipline, a task is a thing to make',
  K.DESK_DISCIPLINES.every(d => /^[A-Z][A-Za-z ]+$/.test(d.label) && d.tasks.every(t => !/\b(meet|hi,? i am|your helper|assistant named)\b/i.test(t.label + t.hint + t.ask)))
  && !/\b(Sintra|Dexter|Soshie|Penn|Emmie|Seomi|Milli|Cassie|Buddy|Vizzy|Scouty|Commet|Gigi)\b/.test(page), 'a named helper is in the page');
const tasks = K.DESK_DISCIPLINES.reduce((a, d) => a.concat(d.tasks.map(t => ({ d: d.id, t }))), []);
check('every task says what to make and asks for at least one thing', tasks.length >= 14 && tasks.every(x => x.t.ask.length > 60 && x.t.fields.some(f => f.need)), tasks.length + ' tasks');
check('every blank in a task\'s text has a box in its form', tasks.every(x => (x.t.ask.match(/\{([a-z]+)\}/g) || []).every(m => x.t.fields.some(f => '{' + f.k + '}' === m))),
  tasks.filter(x => !(x.t.ask.match(/\{([a-z]+)\}/g) || []).every(m => x.t.fields.some(f => '{' + f.k + '}' === m))).map(x => x.d + '.' + x.t.id).join(' '));
check('ids are unique inside a desk', K.DESK_DISCIPLINES.every(d => new Set(d.tasks.map(t => t.id)).size === d.tasks.length));
check('an unknown desk or task is found as nothing, not a crash', K.deskFind('nope', 'x').desk === null && K.deskFind('social', 'nope').task === null && K.deskBuildPrompt('social', 'nope', {}) === null);

console.log('\n--- what the writer is told ---');
const brand = { name: 'Acme Pipes', what: 'Pipe supports for plant rooms.', proof: 'Used on 40 projects.', tone: 'Dry and plain.' };
let p = K.deskBuildPrompt('social', 'post', { values: { topic: 'new bracket', goal: '' }, platforms: ['linkedin', 'x', 'nonsense'], brand, language: 'Portuguese (Portugal)' });
check('the rules forbid invented facts and give the blank to use', /Never invent a number, a price, a customer, a testimonial/.test(p.system) && /\[ADD: what is needed\]/.test(p.system));
check('the rules forbid the long dash', /Never use the long dash/.test(p.system));
check('the Brand goes with every request, as written', /NAME:\nAcme Pipes/i.test(p.brand.replace('BUSINESS OR PRODUCT NAME', 'NAME')) && /Used on 40 projects\./.test(p.brand) && /Dry and plain\./.test(p.brand));
check('the desk and the language are named', /^DESK: Social Media\nWRITE IN: Portuguese \(Portugal\)/.test(p.user));
check('what was typed is in the request', /about: new bracket\./.test(p.user));
check('a box left empty is said to be empty, not passed as a blank string', /Goal for the reader: \(not given: use your judgement, and do not invent facts\)/.test(p.user));
check('each ticked platform is listed with its own limits, and an unknown one is dropped',
  /- LinkedIn: about 1200 characters, never over 3000, hashtags 3 to 5/.test(p.user) && /- X: about 240 characters, never over 280/.test(p.user) && !/nonsense/.test(p.user));
check('a short task goes to the short model, a long one to the long model',
  p.size === 'short' && K.deskBuildPrompt('copy', 'blog', { values: { title: 'x' } }).size === 'long' && K.deskBuildPrompt('email', 'seq', { values: { aim: 'x' } }).maxTokens > p.maxTokens);
check('with no Brand the writer is told to leave blanks for every fact', /nothing has been filled in yet[\s\S]*\[ADD: \.\.\.\] blanks/.test(K.deskBuildPrompt('seo', 'meta', { values: { page: 'x' } }).brand));
check('the SEO desk is told not to make up search volumes', /do NOT give search volumes or difficulty, you do not know them/.test(K.deskFind('seo', 'keywords').task.ask));
const r = K.deskRefinePrompt('Old text [ADD: price]', 'shorter', { brand, deskLabel: 'Social Media', platformLabel: 'LinkedIn' });
check('a rewrite carries the piece, the change, the Brand and the rules', /Old text \[ADD: price\]/.test(r.user) && /Change it like this: shorter/.test(r.user) && /for LinkedIn/.test(r.user) && /Acme Pipes/.test(r.brand) && r.system === p.system);
check('...and keeps unanswered blanks', /Keep every \[ADD: \.\.\.\] blank/.test(r.user));

console.log('\n--- what comes back ---');
const raw = '=== PIECE: LinkedIn ===\nFound too late — on site. Costs 5–10 hours.\n**Try** it.\n\n\n\n#BIM\n=== PIECE: Instagram ===\n## Stop\nhunting – now.\n=== PIECE: Empty ===\n   \n';
const parts = K.deskParsePieces(raw);
check('pieces are split on their marker lines, an empty one dropped', parts.length === 2 && parts[0].label === 'LinkedIn' && parts[1].label === 'Instagram', JSON.stringify(parts.map(x => x.label)));
check('the long dash never reaches the page', !/[—–]/.test(parts.map(x => x.text).join('')) && /Found too late, on site\./.test(parts[0].text));
check('a range of numbers stays a range', /5 to 10 hours/.test(parts[0].text));
check('markdown marks are taken out', !/\*\*|^#{1,6}\s/m.test(parts.map(x => x.text).join('\n')) && /^Try it\./m.test(parts[0].text) && /^Stop$/m.test(parts[1].text));
check('blank lines are tidied', !/\n{3,}/.test(parts[0].text));
check('text with no marker is one piece', K.deskParsePieces('Just a post.').length === 1 && K.deskParsePieces('Just a post.')[0].label === '' && K.deskParsePieces('   ').length === 0);
check('a label names its platform', K.deskPlatformOf('LinkedIn') === 'linkedin' && K.deskPlatformOf('Monday, Instagram') === 'instagram' && K.deskPlatformOf('X') === 'x' && K.deskPlatformOf('Twitter / X') === 'x'
  && K.deskPlatformOf('YouTube Shorts') === 'youtube' && K.deskPlatformOf('TikTok') === 'tiktok' && K.deskPlatformOf('Facebook') === 'facebook');
check('...and a word with an x in it is not X', K.deskPlatformOf('Option 6') === '' && K.deskPlatformOf('Next steps') === '' && K.deskPlatformOf('Email 1, day 0') === '');
check('a post over its platform\'s limit is flagged', K.deskCount('a'.repeat(281), 'x').over && !K.deskCount('a'.repeat(280), 'x').over && !K.deskCount('a'.repeat(9000), 'facebook').over && K.deskCount('a'.repeat(3001), 'linkedin').over);
check('an emoji counts as one character', K.deskCount('\u{1F600}', 'x').chars === 1);
check('blanks left for the user are counted', K.deskBlanks('It saves [ADD: hours] and costs [ADD: price].') === 2 && K.deskBlanks('none') === 0);

console.log('\n--- posting: copy and open, nothing sent ---');
check('X and LinkedIn open with the text in the link', K.deskComposeUrl('x', 'Hi & bye') === 'https://twitter.com/intent/tweet?text=Hi%20%26%20bye' && K.deskComposeUrl('linkedin', 'A b').endsWith('&text=A%20b'));
check('the others open their own page for the user to paste', K.deskComposeUrl('instagram', 'x') === 'https://www.instagram.com/' && K.deskComposeUrl('tiktok', 'x') === 'https://www.tiktok.com/upload' && K.deskComposeUrl('nope', 'x') === '');
check('every compose link is https on the platform\'s own site', Object.values(K.DESK_PLATFORMS).every(d => /^https:\/\/(www\.)?(linkedin|instagram|facebook|tiktok|twitter)\.com\/|^https:\/\/studio\.youtube\.com\//.test(d.compose)));
check('the page posts nothing by itself: no platform API is called',
  !/graph\.facebook\.com|api\.linkedin\.com|api\.twitter\.com|api\.x\.com|open\.tiktokapis/.test(page) && /window\.open\(deskComposeUrl\(p\.platform, p\.text\), '_blank', 'noopener'\)/.test(page));

console.log('\n--- the limit you set yourself ---');
check('no limit means always allowed', K.deskAllowed(5e9, 0).ok && K.deskAllowed(5e9, '').left === Infinity);
check('under the limit: allowed, with what is left', K.deskAllowed(400000, 500).ok && K.deskAllowed(400000, 500).left === 100000 && Math.abs(K.deskAllowed(400000, 500).share - 0.8) < 1e-9);
check('at the limit: stopped', !K.deskAllowed(500000, 500).ok && K.deskAllowed(600000, 500).left === 0);
check('a request is refused before the network when the limit is reached', /var a = deskAllowed\(monthUse\(\)\.in \+ monthUse\(\)\.out[\s\S]{0,120}if\(!a\.ok\) throw new Error\('Your monthly limit is reached/.test(page)
  && page.indexOf("if(!a.ok) throw new Error('Your monthly limit") < page.indexOf("var res = await llmFetch("));
check('token counts read simply', K.deskTokensText(950) === '950' && K.deskTokensText(42000) === '42k' && K.deskTokensText(2500000) === '2.5M');

console.log('\n--- dates ---');
const wk = K.deskWeekDays(new Date(2026, 9, 7));                // Wednesday 7 October 2026
check('a week is Monday to Sunday', wk.length === 7 && K.deskDayKey(wk[0]) === '2026-10-05' && K.deskDayKey(wk[6]) === '2026-10-11' && wk[0].getDay() === 1);
check('a Sunday belongs to the week that ends on it', K.deskDayKey(K.deskWeekDays(new Date(2026, 9, 11))[0]) === '2026-10-05');
check('a week across a month end', K.deskDayKey(K.deskWeekDays(new Date(2026, 8, 30))[6]) === '2026-10-04' && K.deskMonthKey(new Date(2026, 0, 3)) === '2026-01');

console.log('\n--- backup ---');
const state = { brand: { name: 'Acme', tone: 'Plain' }, pieces: [{ id: 'p1', desk: 'social', task: 'post', label: 'LinkedIn', platform: 'linkedin', text: 'Hello', status: 'approved', date: '2026-10-06', created: '2026-10-05T08:00:00Z', brief: 'b', versions: [{ text: 'Hi', at: 'x', how: 'longer' }] }] };
const exp = K.deskExportData(state), back = K.deskImportData(JSON.parse(JSON.stringify(exp)));
check('a backup comes back as it went', back.pieces.length === 1 && back.pieces[0].text === 'Hello' && back.pieces[0].status === 'approved' && back.pieces[0].date === '2026-10-06' && back.pieces[0].versions.length === 1 && back.brand.name === 'Acme');
check('a backup never holds a key', !/key|sk-|token/i.test(Object.keys(exp).join(' ')) && !/djinja_api_key|coachos_key|djinja_key_/.test(slice(page, 'function deskExportData', 'function deskImportData')));
check('a file that is not a backup is refused', K.deskImportData({ pieces: [] }) === null && K.deskImportData(null) === null && K.deskImportData({ app: 'djinja-c-desk', pieces: 'x' }) === null);
check('a damaged piece is left out and odd values are made safe',
  K.deskImportData({ app: 'djinja-c-desk', pieces: [{ id: 'a', text: 't', status: 'weird', date: 'tomorrow' }, { id: 5, text: 't' }, { id: 'b' }] }).pieces.map(x => x.id + ':' + x.status + ':' + x.date).join() === 'a:draft:');
const merged = K.deskMerge([{ id: 'a', text: 'old', created: '1' }, { id: 'b', text: 'mine', created: '3' }], [{ id: 'a', text: 'new', created: '2' }]);
check('importing adds to what is here; the same piece is replaced, not doubled', merged.length === 2 && merged.filter(x => x.id === 'a')[0].text === 'new' && merged[0].id === 'b');

console.log('\n--- the Brand starter and the page ---');
check('the starter states only what djinja-c.com says, and invents no figure', !/\d{2,}%|\bsave[sd]? \d|£\s?\d|\$\s?\d/.test(JSON.stringify(K.DESK_STARTER)) && K.DESK_STARTER.proof === '' && /Check the current prices/.test(K.DESK_STARTER.offers));
check('...in the site\'s own words', /2DSUITE is an AI desktop app that watches your screen, reads your BIM documents/.test(K.DESK_STARTER.what) );
if (desktop) {
const a = desktop.indexOf('// ── MULTI-PROVIDER LLM LAYER'), b = desktop.indexOf('var S   = {', a);
const want = desktop.slice(a, b).replace(/\s+$/, '') + '\n';
const got = slice(page, '// <<< LLM-LAYER:BEGIN', '// >>> LLM-LAYER:END');
check('the AI providers are the desktop app\'s own, generated, not a copy that can drift', got.slice(got.indexOf('\n') + 1) === want, 'run: node scripts/sync-web-llm-layer.js');
}
check('every request names its model, so any provider with a key can write', /model: m\.provider === 'anthropic' \? m\.model : m\.id/.test(page) && /var res = await llmFetch\('https:\/\/api\.anthropic\.com\/v1\/messages'/.test(page));
check('the rules and the Brand are cached, so they are paid for once', /system: \[\{ type:'text', text: p\.system \+ '\\n\\n' \+ p\.brand, cache_control:\{ type:'ephemeral' \} \}\]/.test(page));
check('a model whose provider has no key is never chosen', /var hit = all\.filter\(function\(m\)\{ return m\.id === want && m\.hasKey; \}\)\[0\];/.test(page) && /var usable = all\.filter\(function\(m\)\{ return m\.hasKey; \}\);\s*if\(!usable\.length\) return null;/.test(page));
check('a key typed in is saved and the box emptied, never shown again', /setKey\(p, k\); e\.target\.value = '';/.test(page) && /type="password" autocomplete="off"/.test(page));
check('an earlier version is kept on every rewrite', /p\.versions = \(p\.versions \|\| \[\]\)\.concat\(\[\{ text: p\.text, at: new Date\(\)\.toISOString\(\), how: how \}\]\)/.test(page));
check('deleting asks first, in the page', /data-sure/.test(page) && !/[^A-Za-z_.]confirm\(/.test(page.replace(/\/\/[^\n]*/g, '')) && !/[^A-Za-z_.]prompt\(/.test(slice(page, '// ── state', '</script>').replace(/\/\/[^\n]*/g, '')));
// the sweep between views and the breathing button come from the shared stylesheet (visual-rules.md 5a)
check('only the "writing" wheel turns in the page itself', (page.match(/animation:/g) || []).length === 1 && (page.match(/@keyframes /g) || []).length === 1);
// (inside the script the long dash appears only in the patterns that REMOVE it, and in the generated provider names, which are cleaned before they are shown)
check('no long dash in what the page itself says', !/[\u2014\u2013]/.test(page.replace(/<script>[\s\S]*<\/script>/, '')) && /label\.replace\(\/\\s\*\[[^\]]+\]\\s\*\/g, ', '\)/.test(page));
check('it works on a phone: one column under 860 px', /@media \(max-width:860px\)\{\s*\.grid,\.two\{grid-template-columns:1fr\}/.test(page) && /name="viewport"/.test(page));

console.log(failures ? '\nFAILURES: ' + failures : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
