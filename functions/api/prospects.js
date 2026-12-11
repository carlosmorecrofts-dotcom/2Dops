// POST /api/prospects {area, kind:'restaurant'|'bike', minRating, minReviews}
// -> businesses on Google Maps with good reviews and no website of their own: people to sell a website and 2Dops to.
import { json } from './_lib.js';

export const QUERY = { restaurant: 'restaurants in ', bike: 'scooter and bike rental in ' };
// A Facebook, Instagram or link page is not a website of their own.
export const NOT_A_SITE = /(facebook\.com|fb\.com|instagram\.com|wa\.me|whatsapp\.com|linktr\.ee|tiktok\.com|tripadvisor\.|google\.com|business\.site|g\.page)/i;

export function pick(places, minRating, minReviews) {
  return places
    .filter((p) => p.businessStatus !== 'CLOSED_PERMANENTLY' && p.businessStatus !== 'CLOSED_TEMPORARILY')
    .filter((p) => !p.websiteUri || NOT_A_SITE.test(p.websiteUri))
    .filter((p) => (p.rating || 0) >= minRating && (p.userRatingCount || 0) >= minReviews)
    .map((p) => ({
      id: p.id,
      name: (p.displayName && p.displayName.text) || 'A business',
      category: (p.primaryTypeDisplayName && p.primaryTypeDisplayName.text) || '',
      rating: p.rating, reviews: p.userRatingCount,
      address: p.formattedAddress || '',
      phone: p.internationalPhoneNumber || p.nationalPhoneNumber || '',
      maps: p.googleMapsUri || '',
      social: p.websiteUri || '',
    }))
    .sort((a, b) => b.rating * Math.log10(b.reviews + 1) - a.rating * Math.log10(a.reviews + 1));
}

export async function onRequestPost({ request, env }) {
  let b = {};
  try { b = await request.json(); } catch { /* empty */ }
  const area = String(b.area || '').trim().slice(0, 80);
  const kind = QUERY[b.kind] ? b.kind : 'restaurant';
  const minRating = Math.min(5, Math.max(3, +b.minRating || 4.3));
  const minReviews = Math.min(2000, Math.max(1, +b.minReviews || 30));
  if (!area) return json({ error: 'Type a town or area, for example Canggu.' }, 400);
  if (!env.GOOGLE_PLACES_KEY) return json({ error: 'Google Maps is not switched on.' }, 503);
  const fields = 'places.id,places.displayName,places.primaryTypeDisplayName,places.rating,places.userRatingCount,places.websiteUri,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.googleMapsUri,places.businessStatus,nextPageToken';
  let all = [], token = '', looked = 0;
  for (let page = 0; page < 3; page++) {
    const body = { textQuery: QUERY[kind] + area, pageSize: 20 };
    if (token) body.pageToken = token;
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': env.GOOGLE_PLACES_KEY, 'X-Goog-FieldMask': fields }, body: JSON.stringify(body) });
    if (!r.ok) { if (page === 0) return json({ error: 'Google Maps did not answer (' + r.status + ').' }, 502); break; }
    const j = await r.json();
    all = all.concat(j.places || []); looked += (j.places || []).length;
    token = j.nextPageToken; if (!token) break;
  }
  return json({ area, kind, looked, leads: pick(all, minRating, minReviews) });
}
