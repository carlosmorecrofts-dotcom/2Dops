// GET /api/img?u=<photo address> -> the photo from our own address, so the browser may turn it into the finished ad file.
export async function onRequestGet({ request }) {
  const u = new URL(request.url).searchParams.get('u') || '';
  if (!/^https?:\/\//i.test(u)) return new Response('Not a photo address.', { status: 400 });
  let r;
  try { r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (2Dops picture reader)' } }); } catch { return new Response('The photo did not load.', { status: 502 }); }
  const type = r.headers.get('content-type') || '';
  if (!r.ok || !/^image\//i.test(type)) return new Response('Not a photo.', { status: 415 });
  if (+(r.headers.get('content-length') || 0) > 8e6) return new Response('The photo is too big.', { status: 413 });
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=86400' } });
}
