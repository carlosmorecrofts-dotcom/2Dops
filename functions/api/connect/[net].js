// GET /api/connect/meta -> Facebook login; Facebook sends the owner back here with a code.
// The Page keys are sealed and handed to the browser in the address fragment, which never reaches a server.
import { json, seal, getJ, GRAPH } from '../_lib.js';

const SCOPES = 'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish,business_management';
const COOKIE = '; Path=/api/connect; HttpOnly; Secure; SameSite=Lax';
// The login comes back to the copy of 2Dops that started it: 2dops.pages.dev or djinja-c.com/2Dops.
const HOMES = /^https:\/\/(2dops\.pages\.dev\/|(www\.)?djinja-c\.com\/2Dops\/)$/;
const homeOf = (request, url) => { const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)dops_home=([^;]+)/), h = url.searchParams.get('home') || (m ? decodeURIComponent(m[1]) : ''); return HOMES.test(h) ? h : url.origin + '/'; };
const back = (home, frag) => { const hd = new Headers({ location: home + '#' + frag }); hd.append('set-cookie', 'dops_state=; Max-Age=0' + COOKIE); hd.append('set-cookie', 'dops_home=; Max-Age=0' + COOKIE); return new Response(null, { status: 302, headers: hd }); };

export async function onRequestGet({ request, env, params }) {
  const url = new URL(request.url);
  const home = homeOf(request, url), fail = (h, msg) => back(h, 'error=' + encodeURIComponent(msg));
  if (params.net !== 'meta') return json({ error: 'No direct connector for this network yet.' }, 404);
  if (!env.META_APP_ID || !env.META_APP_SECRET || !env.SEAL_KEY) return fail(home, 'Direct posting to Instagram and Facebook is not switched on yet.');
  const redirect = url.origin + '/api/connect/meta', code = url.searchParams.get('code');
  if (!code) {
    if (url.searchParams.get('error')) return fail(home, 'Facebook did not connect: ' + String(url.searchParams.get('error_description') || url.searchParams.get('error')).slice(0, 140));
    const state = crypto.randomUUID(), hd = new Headers({ location: 'https://www.facebook.com/v23.0/dialog/oauth?' + new URLSearchParams({ client_id: env.META_APP_ID, redirect_uri: redirect, state, scope: SCOPES, response_type: 'code' }) });
    hd.append('set-cookie', 'dops_state=' + state + '; Max-Age=600' + COOKIE);
    hd.append('set-cookie', 'dops_home=' + encodeURIComponent(home) + '; Max-Age=600' + COOKIE);
    return new Response(null, { status: 302, headers: hd });
  }
  const c = (request.headers.get('cookie') || '').match(/(?:^|;\s*)dops_state=([^;]+)/);
  if (!c || c[1] !== url.searchParams.get('state')) return fail(home, 'That login took too long. Tap Connect again.');
  const app = { client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET };
  const short = await getJ(GRAPH + '/oauth/access_token?' + new URLSearchParams({ ...app, redirect_uri: redirect, code }));
  if (!short.access_token) return fail(home, 'Facebook did not give 2Dops access. Try again.');
  const long = await getJ(GRAPH + '/oauth/access_token?' + new URLSearchParams({ ...app, grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token }));
  const acc = await getJ(GRAPH + '/me/accounts?' + new URLSearchParams({ fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '50', access_token: long.access_token || short.access_token }));
  const pages = (acc.data || []).filter((p) => p.id && p.access_token).map((p) => ({ id: p.id, name: p.name, token: p.access_token,
    ig: p.instagram_business_account ? { id: p.instagram_business_account.id, username: p.instagram_business_account.username } : null }));
  if (!pages.length) return fail(home, 'No Facebook Page was shared with 2Dops. Instagram posting needs a Facebook Page linked to a professional Instagram account.');
  const k = await seal(env, { net: 'meta', pages, at: Date.now() });
  return back(home, 'connected=meta&k=' + k + '&p=' + encodeURIComponent(JSON.stringify(pages.map((p) => ({ id: p.id, name: p.name, ig: p.ig && p.ig.username })))));
}
