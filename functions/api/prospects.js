// POST /api/prospects {area, kind:'restaurant'|'bike', minRating, minReviews}
// -> businesses on Google Maps with good reviews and no website of their own: people to sell a website (and 2Dops) to.
import { json, member, refuse, count, CREDITS } from './_lib.js';

// Business types the Leads tab offers. "other" searches for whatever the user typed.
export const KINDS = [
  ['restaurant', 'Restaurants', 'restaurants'], ['cafe', 'Cafes and coffee', 'cafes and coffee shops'], ['bar', 'Bars', 'bars'], ['bakery', 'Bakeries', 'bakeries'],
  ['bike', 'Bike and scooter rental', 'scooter and bike rental'], ['car', 'Car rental', 'car rental'], ['stay', 'Guesthouses and villas', 'guesthouses villas and homestays'], ['hotel', 'Hotels and hostels', 'hotels and hostels'],
  ['spa', 'Spas and massage', 'spa and massage'], ['beauty', 'Beauty and nail salons', 'beauty salons and nail salons'], ['hair', 'Hair salons and barbers', 'hair salons and barbers'], ['tattoo', 'Tattoo studios', 'tattoo studios'],
  ['yoga', 'Yoga and pilates', 'yoga and pilates studios'], ['gym', 'Gyms and fitness', 'gyms and fitness studios'], ['surf', 'Surf schools', 'surf schools'], ['dive', 'Dive centres', 'dive centres'],
  ['tour', 'Tours and drivers', 'tour operators and private drivers'], ['dentist', 'Dentists and clinics', 'dentists and clinics'], ['vet', 'Vets and pet grooming', 'veterinarians and pet grooming'],
  ['laundry', 'Laundry', 'laundry services'], ['shop', 'Shops and boutiques', 'shops and boutiques'], ['florist', 'Florists', 'florists'], ['photo', 'Photographers', 'photographers'],
  ['coworking', 'Coworking', 'coworking spaces'], ['realestate', 'Real estate', 'real estate agents'], ['repair', 'Repair and workshops', 'repair shops and workshops'],
];
export const QUERY = Object.fromEntries(KINDS.map((k) => [k[0], k[2] + ' in ']));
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
      lat: p.location ? p.location.latitude : null, lng: p.location ? p.location.longitude : null,
    }))
    .sort((a, b) => b.rating * Math.log10(b.reviews + 1) - a.rating * Math.log10(a.reviews + 1));
}

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  const who = await member(request, env, '2dops', '2Dops'); if (!who.ok) return refuse(who);
  let b = {};
  try { b = await request.json(); } catch { /* empty */ }
  const area = String(b.area || '').trim().slice(0, 80);
  const other = String(b.what || '').replace(/[^\p{L}\p{N} &'-]/gu, '').trim().slice(0, 60);
  const kind = b.kind === 'other' && other ? 'other' : QUERY[b.kind] ? b.kind : 'restaurant';
  const phrase = kind === 'other' ? other + ' in ' : QUERY[kind];
  const minRating = Math.min(5, Math.max(3, +b.minRating || 4.3));
  const minReviews = Math.min(2000, Math.max(1, +b.minReviews || 30));
  if (!area) return json({ error: 'Type a town or area, for example Canggu.' }, 400);
  if (!env.GOOGLE_PLACES_KEY) return json({ error: 'Google Maps is not switched on.' }, 503);
  const fields = 'places.id,places.displayName,places.primaryTypeDisplayName,places.rating,places.userRatingCount,places.websiteUri,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.googleMapsUri,places.businessStatus,places.location,nextPageToken';
  let all = [], token = '', looked = 0;
  for (let page = 0; page < 3; page++) {
    const body = { textQuery: phrase + area, pageSize: 20 };
    if (token) body.pageToken = token;
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': env.GOOGLE_PLACES_KEY, 'X-Goog-FieldMask': fields }, body: JSON.stringify(body) });
    if (!r.ok) { if (page === 0) return json({ error: 'Google Maps did not answer (' + r.status + ').' }, 502); break; }
    const j = await r.json();
    all = all.concat(j.places || []); looked += (j.places || []).length;
    token = j.nextPageToken; if (!token) break;
  }
  count(ctx, who, CREDITS.search);
  return json({ area, kind, what: kind === 'other' ? other : undefined, looked, leads: pick(all, minRating, minReviews) });
}
