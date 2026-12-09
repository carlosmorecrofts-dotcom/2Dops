// POST /api/write {brand, kind, note?, review?} -> pieces ready to approve.
import { json, ask, firstJson, clean, RULES } from './_lib.js';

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

export async function onRequestPost({ request, env }) {
  let b = {};
  try { b = await request.json(); } catch { /* empty */ }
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
  return json({ pieces });
}
