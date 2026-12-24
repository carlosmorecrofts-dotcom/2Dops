// POST /api/gather {link} -> the business's brand profile, every fact with its source.
import { json, kindOf, readWebsite, readPlace, ask, firstJson, clean, tidyFacts, RULES, member, refuse, count, CREDITS } from './_lib.js';

async function fetchHtml(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; 2Dops by Djinja-C)', accept: 'text/html' }, redirect: 'follow' });
  if (!r.ok) throw new Error('That page answered ' + r.status + '.');
  return (await r.text()).slice(0, 400000);
}

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  const who = await member(request, env, '2dops', '2Dops'); if (!who.ok) return refuse(who);
  let link = '';
  try { link = String((await request.json()).link || '').trim(); } catch { /* empty */ }
  if (!link) return json({ error: 'Paste a link to the business.' }, 400);
  const k = kindOf(link);
  if (k.kind === 'bad') return json({ error: 'That does not look like a link.' }, 400);

  let facts = {}, reviews = [], steps = [], placeId = '';
  if (k.kind === 'maps') {
    if (!env.GOOGLE_PLACES_KEY) return json({ error: 'Google Maps links work as soon as Djinja-C switches Google on. For now, paste the business website or open the sample.', needsKey: true }, 503);
    const p = await readPlace(k.url, env.GOOGLE_PLACES_KEY);
    if (p.error) return json({ error: p.error }, 422);
    facts = p.facts; reviews = p.reviews; placeId = p.placeId || ''; steps.push('Read the Google Maps listing');
    if (facts.website) {
      try { const w = readWebsite(await fetchHtml(facts.website.value), facts.website.value); for (const [key, v] of Object.entries(w)) if (!facts[key]) facts[key] = v; steps.push('Read the website'); } catch { steps.push('The website could not be read'); }
    }
  } else if (k.kind === 'website') {
    try { facts = readWebsite(await fetchHtml(k.url), k.url); steps.push('Read the website'); }
    catch (e) { return json({ error: 'Could not open that website. ' + e.message }, 422); }
  } else {
    // Instagram / Facebook pages cannot be read without the owner's sign-in. Keep the link and the handle.
    facts = { socials: { value: k.url, source: k.kind } };
    if (k.handle) facts.name = { value: k.handle.replace(/[._]/g, ' '), source: k.kind + ' link' };
    steps.push('Saved the ' + k.kind + ' link. Connect ' + k.kind + ' later to read your posts.');
  }

  tidyFacts(facts); // Google writes hours as "7:00 AM (long dash) 8:00 PM": never show or reuse that dash
  let profile = null;
  const known = Object.fromEntries(Object.entries(facts).filter(([key]) => key !== 'photos').map(([key, v]) => [key, v.value]));
  const said = reviews.map((r) => r.rating + ' stars: ' + r.text).join('\n').slice(0, 4000);
  const text = await ask(env,
    'You are 2Dops, a marketing assistant for a local business. ' + RULES + ' Answer with one JSON object only.',
    'Facts:\n' + JSON.stringify(known) + '\n\nCustomer reviews:\n' + (said || 'none') +
    '\n\nReturn exactly this JSON shape, every string in double quotes:\n' +
    '{"pitch":"one line saying what the business is","tone":"three words","toneExamples":["short sentence in that tone","another"],"audiences":["up to 3"],"loves":["up to 3 things customers praise"],"complaints":["up to 2"],"keywords":["up to 6 local search phrases"]}\n' +
    'loves and complaints come from the reviews only. Use [] for anything the facts do not show.');
  const ai = firstJson(text);
  if (ai) {
    profile = {};
    for (const key of ['pitch', 'tone', 'toneExamples', 'audiences', 'loves', 'complaints', 'keywords']) {
      const v = ai[key];
      const has = Array.isArray(v) ? v.length : v;
      if (has) profile[key] = { value: Array.isArray(v) ? v.map(clean) : clean(v), source: key === 'loves' || key === 'complaints' ? 'reviews' : 'written by 2Dops from the facts' };
    }
    steps.push('Wrote the brand profile');
  } else if (env.AI) {
    steps.push('The brand profile could not be written this time. Press Learn again.');
  }
  count(ctx, who, k.kind === 'maps' ? CREDITS.learnMaps : CREDITS.learn);
  return json({ link: k.url, kind: k.kind, placeId, facts, profile: profile || {}, reviews, steps });
}
