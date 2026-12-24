// POST /api/publish {k, net, page, caption, image} -> posts the finished ad straight to a connected Facebook Page or Instagram account.
import { json, unseal, getJ, postJ, GRAPH, member, refuse } from './_lib.js';

const why = (r) => (r && r.error && r.error.message ? 'Facebook: ' + String(r.error.message).slice(0, 160) : 'Facebook did not answer. Try again.');
function photo(page, bytes, caption, published) {
  const f = new FormData();
  f.append('source', new Blob([bytes], { type: 'image/jpeg' }), 'post.jpg');
  if (caption) f.append('caption', caption);
  f.append('published', String(published));
  f.append('access_token', page.token);
  return postJ(GRAPH + '/' + page.id + '/photos', f);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function onRequestPost({ request, env }) {
  const who = await member(request, env, '2dops', '2Dops', true); if (!who.ok) return refuse(who);
  let b = {};
  try { b = await request.json(); } catch { /* empty */ }
  const s = await unseal(env, b.k || '');
  if (!s || !Array.isArray(s.pages) || !s.pages.length) return json({ error: 'The connection has expired. Connect again.' }, 401);
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(b.image || ''));
  if (!m) return json({ error: 'No picture to post.' }, 400);
  const raw = atob(m[1]);
  if (raw.length > 8e6) return json({ error: 'The picture is too big.' }, 413);
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0)), caption = String(b.caption || '').slice(0, 2200);
  if (b.net === 'facebook') {
    const page = s.pages.find((p) => p.id === b.page) || s.pages[0];
    const r = await photo(page, bytes, caption, true);
    return r.id ? json({ ok: true, id: r.post_id || r.id, where: page.name }) : json({ error: why(r) }, 502);
  }
  if (b.net === 'instagram') {
    const page = s.pages.find((p) => p.id === b.page && p.ig) || s.pages.find((p) => p.ig);
    if (!page) return json({ error: 'None of your Facebook Pages has a professional Instagram account linked.' }, 400);
    // Instagram fetches the picture from an address: park it on the Page, unpublished, and hand Instagram that address.
    const up = await photo(page, bytes, '', false);
    if (!up.id) return json({ error: why(up) }, 502);
    const im = await getJ(GRAPH + '/' + up.id + '?' + new URLSearchParams({ fields: 'images', access_token: page.token }));
    const src = im.images && im.images[0] && im.images[0].source;
    if (!src) return json({ error: 'Instagram could not read the picture.' }, 502);
    const box = await postJ(GRAPH + '/' + page.ig.id + '/media', { image_url: src, caption, access_token: page.token });
    if (!box.id) return json({ error: why(box) }, 502);
    for (let i = 0; i < 10; i++) {
      const st = await getJ(GRAPH + '/' + box.id + '?' + new URLSearchParams({ fields: 'status_code', access_token: page.token }));
      if (st.status_code === 'FINISHED') break;
      if (st.status_code === 'ERROR') return json({ error: 'Instagram refused the picture.' }, 502);
      await wait(env.PUBLISH_WAIT_MS != null ? +env.PUBLISH_WAIT_MS : 1500);
    }
    const pub = await postJ(GRAPH + '/' + page.ig.id + '/media_publish', { creation_id: box.id, access_token: page.token });
    return pub.id ? json({ ok: true, id: pub.id, where: '@' + page.ig.username }) : json({ error: why(pub) }, 502);
  }
  return json({ error: 'Direct posting is not switched on for this network yet.' }, 400);
}
