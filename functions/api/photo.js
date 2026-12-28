// GET /api/photo?n=places/<id>/photos/<ref> -> a Google Maps photo of the business, without showing the key.
export async function onRequestGet({ request, env }) {
  const n = new URL(request.url).searchParams.get('n') || '';
  if (!/^places\/[\w-]+\/photos\/[\w-]+$/.test(n) || !env.GOOGLE_PLACES_KEY) return new Response('Not found', { status: 404 });
  const r = await fetch('https://places.googleapis.com/v1/' + n + '/media?maxWidthPx=1400&key=' + env.GOOGLE_PLACES_KEY);
  if (!r.ok) return new Response('Not found', { status: 404 });
  return new Response(r.body, { headers: { 'content-type': r.headers.get('content-type') || 'image/jpeg', 'cache-control': 'public, max-age=604800' } });
}
