// POST /api/write {brand, kind, note?, review?} -> pieces ready to approve.
// kind 'compose' {network, type, field, current, note, image|imageUrl|seen, alt?} -> one post for the composer.
import { json, ask, firstJson, clean, RULES, see, imageBytes, member, refuse, count, CREDITS } from './_lib.js';

// Every shape below is valid JSON with quoted strings: a model copies the shape it is shown.
const KINDS = {
  posts: 'Write 4 social posts for this week, 1 to 3 sentences each, one each for Instagram, Facebook, Google and TikTok. Shape: {"pieces":[{"channel":"Instagram","headline":"...","caption":"..."},{"channel":"Facebook","headline":"...","caption":"..."},{"channel":"Google","headline":"...","caption":"..."},{"channel":"TikTok","headline":"...","caption":"..."}]}',
  offer: 'Write 1 post announcing an offer. Do not invent the offer: if the note does not give one, write [YOUR OFFER]. Shape: {"pieces":[{"channel":"Instagram","headline":"...","caption":"..."}]}',
  event: 'Write 1 post announcing an event from the note. Missing details become [DATE] and [TIME]. Shape: {"pieces":[{"channel":"Instagram","headline":"...","caption":"..."}]}',
  product: 'Write 1 post about the product or dish in the note. Shape: {"pieces":[{"channel":"Instagram","headline":"...","caption":"..."}]}',
  google: 'Write 1 Google Business post, 2 sentences, inviting people to visit or call. Shape: {"pieces":[{"channel":"Google","headline":"...","caption":"..."}]}',
  email: 'Write 1 short email to regular customers, the body 3 to 5 sentences. Shape: {"pieces":[{"channel":"Email","subject":"...","caption":"..."}]}',
  reply: 'Write a reply to the customer review given, in the business tone, 1 to 3 sentences, thanking them by first name when the review gives one, answering any complaint calmly without promising anything not in the facts. Shape: {"pieces":[{"channel":"Review reply","caption":"..."}]}'
};

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  const who = await member(request, env, '2dops', '2Dops'); if (!who.ok) return refuse(who);
  let b = {};
  try { b = await request.json(); } catch { /* empty */ }
  if (b.kind === 'compose') return compose(b, env, (n) => count(ctx, who, n));
  const task = KINDS[b.kind];
  if (!task) return json({ error: 'Unknown kind.' }, 400);
  const text = await ask(env,
    'You are 2Dops, writing marketing for one local business in its own voice. ' + RULES + ' A headline is 2 to 5 words printed on the post picture, no full stop. Answer with JSON only: {"pieces":[...]}',
    'Business:\n' + JSON.stringify(b.brand || {}).slice(0, 6000) + (b.note ? '\n\nOwner note: ' + String(b.note).slice(0, 500) : '') +
    (b.review ? '\n\nReview: ' + JSON.stringify(b.review).slice(0, 1500) : '') + '\n\nTask: ' + task);
  if (text == null) return json({ error: 'The writer is not switched on here.' }, 503);
  const out = firstJson(text);
  const pieces = ((out && out.pieces) || []).filter((p) => p && p.caption).map((p) => ({ channel: clean(p.channel || 'Instagram'), subject: p.subject ? clean(p.subject) : undefined, headline: p.headline ? clean(p.headline).replace(/[.]+$/, "").slice(0, 48) : undefined, caption: clean(p.caption) }));
  if (!pieces.length) return json({ error: 'Nothing came back. Try again.' }, 502);
  count(ctx, who, CREDITS.write);
  return json({ pieces });
}

// ---- the composer: one post for one network, of one type, about the picture when there is one.
const NETWORKS = {
  instagram: ['Instagram', '1 to 3 short sentences, warm and visual, then 3 to 5 relevant hashtags on a new line.'],
  facebook: ['Facebook', '1 to 3 friendly sentences with a clear invitation. No hashtags.'],
  google: ['Google Business', '2 plain sentences inviting people to visit or call. No hashtags.'],
  tiktok: ['TikTok', 'A hook in the first five words, 1 or 2 short sentences, then 3 hashtags.'],
  youtube: ['YouTube', 'A short video description: 2 sentences and an invitation to visit or subscribe.'],
  whatsapp: ['WhatsApp', '1 or 2 short, friendly sentences for a WhatsApp status. No hashtags.'],
  x: ['X', 'One or two sentences, at most 240 characters including at most 2 hashtags.'],
  linkedin: ['LinkedIn', '2 to 4 warm, professional sentences about the business. At most 2 hashtags.'],
  pinterest: ['Pinterest', '1 or 2 descriptive sentences full of words people search for. No hashtags.'],
  threads: ['Threads', '1 to 3 conversational sentences. At most 1 hashtag.']
};
const TYPES = {
  offer: 'An offer or promotion. Do not invent the offer: if the note does not give one, write [YOUR OFFER].',
  product: 'A product or dish: what makes it good, and an invitation to come and try it.',
  event: 'An event. Missing details become [DATE] and [TIME].',
  behind: 'Behind the scenes: the making, the people, the place.',
  love: 'Customer love: thank customers warmly. Quote nobody unless the note gives the words.',
  tip: 'A useful tip or idea connected to what the business sells.',
  season: 'A season, holiday or weather moment, tied to the business and to today\'s date.',
  news: 'News from the business. Do not invent news: if the note gives none, write [YOUR NEWS].',
  ad: 'A paid ad: one clear benefit and one clear call to action (visit, order, call or book).'
};
async function compose(b, env, spent) {
  const net = NETWORKS[b.network] || NETWORKS.instagram, type = TYPES[b.type] || TYPES.product;
  const field = b.field === 'headline' || b.field === 'caption' ? b.field : 'both', cur = b.current || {};
  let seen = b.seen ? clean(String(b.seen)).slice(0, 400) : '', seenBy = '';
  if (!seen) { const bytes = await imageBytes(b); if (bytes) { const s = await see(env, bytes); seen = s.text; seenBy = s.by; } }
  const text = await ask(env,
    'You are 2Dops, writing marketing for one local business in its own voice. ' + RULES + ' A headline is 2 to 5 words printed on the post picture, no full stop. Answer with JSON only.',
    'Business:\n' + JSON.stringify(b.brand || {}).slice(0, 6000) +
    '\n\nToday: ' + new Date().toUTCString().slice(0, 16) +
    '\nNetwork: ' + net[0] + '. Style: ' + net[1] +
    '\nType of post: ' + type +
    (seen ? '\nThe post picture is the business\'s own photo. It shows: ' + seen + ' Write about what it shows.' : '') +
    (b.alt ? '\nThe website calls this picture: ' + clean(String(b.alt)).slice(0, 120) : '') +
    (b.note ? '\nOwner note: ' + clean(String(b.note)).slice(0, 500) : '') +
    (field !== 'both' ? '\nCurrent headline: ' + clean(cur.headline || '').slice(0, 60) + '\nCurrent caption: ' + clean(cur.caption || '').slice(0, 800) + '\nWrite a new, different ' + field + ' that fits the rest.' : '') +
    '\n\nTask: Write 1 post. Shape: {"headline":"...","caption":"..."}. The caption is plain sentences on one line: no hashtags, no list of words at the end.');
  if (text == null) return json({ error: 'The writer is not switched on here.' }, 503);
  // The model sometimes breaks lines inside a JSON string: read it as one line.
  const o = firstJson(text) || firstJson(String(text).replace(/\r?\n+/g, ' ')) || {}, p = (o.pieces && o.pieces[0]) || o;
  if (!p.caption && !p.headline) return json(Object.assign({ error: 'Nothing came back. Try again.' }, b.debug ? { raw: String(text).slice(0, 600) } : {}), 502);
  spent(CREDITS.write + (seenBy ? CREDITS.look : 0));
  return json({ pieces: [{ channel: net[0], headline: p.headline ? clean(p.headline).replace(/[.]+$/, '').slice(0, 48) : '', caption: clean(p.caption || '') }], seen, seenBy });
}
