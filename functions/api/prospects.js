// POST /api/prospects {kind, what, area} or {kind, what, box:{s,w,n,e}}
// -> the businesses of that kind on Google Maps in that town, or inside that piece of the map: people to sell a website to.
// One press finds as much as Google gives (Carlos, 2027-01-02: "press one button for the category and then we find
// everything"). Google stops at 60 for one question, so a full answer is asked again in the four quarters of the place.
// all:true gives every business; without it only those with no website of their own.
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
export const PHRASE = Object.fromEntries(KINDS.map((k) => [k[0], k[2]]));
export const QUERY = Object.fromEntries(KINDS.map((k) => [k[0], k[2] + ' in ']));
// A Facebook, Instagram or link page is not a website of their own.
export const NOT_A_SITE = /(facebook\.com|fb\.com|instagram\.com|wa\.me|whatsapp\.com|linktr\.ee|tiktok\.com|tripadvisor\.|google\.com|business\.site|g\.page)/i;

// web = a website of their own, social = only a Facebook, Instagram or link page
export function pick(places, minRating, minReviews, all) {
  const own = (p) => !!p.websiteUri && !NOT_A_SITE.test(p.websiteUri);
  return places
    .filter((p) => p.businessStatus !== 'CLOSED_PERMANENTLY' && p.businessStatus !== 'CLOSED_TEMPORARILY')
    .filter((p) => all || !own(p))
    .filter((p) => (p.rating || 0) >= minRating && (p.userRatingCount || 0) >= minReviews)
    .map((p) => ({
      id: p.id,
      name: (p.displayName && p.displayName.text) || 'A business',
      category: (p.primaryTypeDisplayName && p.primaryTypeDisplayName.text) || '',
      rating: p.rating || 0, reviews: p.userRatingCount || 0,
      address: p.formattedAddress || '',
      phone: p.internationalPhoneNumber || p.nationalPhoneNumber || '',
      maps: p.googleMapsUri || '',
      social: p.websiteUri && !own(p) ? p.websiteUri : '', web: own(p) ? p.websiteUri : '',
      lat: p.location ? p.location.latitude : null, lng: p.location ? p.location.longitude : null,
    }))
    .sort((a, b) => b.rating * Math.log10(b.reviews + 1) - a.rating * Math.log10(a.reviews + 1));
}

// A piece of the map, in degrees: south, west, north, east. Three degrees is more than any town.
export function boxOf(b) {
  const [s, w, n, e] = ['s', 'w', 'n', 'e'].map((k) => (b && typeof b[k] === 'number' ? b[k] : NaN));
  return s >= -90 && n <= 90 && w >= -180 && e <= 180 && s < n && w < e && n - s <= 3 && e - w <= 3 ? { s, w, n, e } : null;
}
export function quarters({ s, w, n, e }) {
  const y = (s + n) / 2, x = (w + e) / 2;
  return [{ s, w, n: y, e: x }, { s, w: x, n: y, e }, { s: y, w, n, e: x }, { s: y, w: x, n, e }];
}
// The piece of the map a town's answers lie in. The odd one far away is left out, or the quarters would miss the town.
export function around(places) {
  const at = places.map((p) => p.location).filter(Boolean); if (at.length < 5) return null;
  const ends = (v) => { v.sort((a, b) => a - b); return [v[Math.floor(v.length * 0.04)], v[Math.ceil(v.length * 0.96) - 1]]; };
  const [s, n] = ends(at.map((l) => l.latitude)), [w, e] = ends(at.map((l) => l.longitude));
  return boxOf({ s, w, n, e });
}

const FIELDS = 'places.id,places.displayName,places.primaryTypeDisplayName,places.rating,places.userRatingCount,places.websiteUri,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.googleMapsUri,places.businessStatus,places.location,nextPageToken';
const MOST = 60; // what Google gives for one question: three pages of 20
async function ask(key, textQuery, box) {
  const out = { places: [], pages: 0, status: 0 };
  for (let token = '', i = 0; i < 3; i++) {
    const body = { textQuery, pageSize: 20 };
    if (box) body.locationRestriction = { rectangle: { low: { latitude: box.s, longitude: box.w }, high: { latitude: box.n, longitude: box.e } } };
    if (token) body.pageToken = token;
    let r, j;
    try { r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS }, body: JSON.stringify(body) }); out.status = r.status; j = r.ok ? await r.json() : null; } catch { j = null; }
    if (!j) break;
    out.pages++; out.places.push(...(j.places || []));
    token = j.nextPageToken; if (!token) break;
  }
  out.full = out.places.length >= MOST;
  return out;
}

const between = (v, lo, hi, usual) => (v == null || v === '' || !Number.isFinite(+v) ? usual : Math.min(hi, Math.max(lo, +v)));
export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  const who = await member(request, env, '2dops', '2Dops'); if (!who.ok) return refuse(who);
  let b = {};
  try { b = (await request.json()) || {}; } catch { /* empty */ }
  const box = boxOf(b.box), area = box ? '' : String(b.area || '').trim().slice(0, 80);
  const other = String(b.what || '').replace(/[^\p{L}\p{N} &'-]/gu, '').trim().slice(0, 60);
  const kind = b.kind === 'other' && other ? 'other' : QUERY[b.kind] ? b.kind : 'restaurant';
  const what = kind === 'other' ? other : PHRASE[kind];
  const minRating = between(b.minRating, 0, 5, 4.3), minReviews = between(b.minReviews, 0, 2000, 30);
  if (b.box && !box) return json({ error: 'The map shows too much at once. Zoom in and try again.' }, 400);
  if (!area && !box) return json({ error: 'Type a town or area, for example Canggu.' }, 400);
  if (!env.GOOGLE_PLACES_KEY) return json({ error: 'Google Maps is not switched on.' }, 503);
  const first = await ask(env.GOOGLE_PLACES_KEY, box ? what : what + ' in ' + area, box);
  if (!first.pages) return json({ error: 'Google Maps did not answer' + (first.status ? ' (' + first.status + ')' : '') + '.' }, 502);
  let all = first.places, pages = first.pages, more = first.full;
  const place = first.full && (box || around(all));
  if (place) {
    const four = await Promise.all(quarters(place).map((q) => ask(env.GOOGLE_PLACES_KEY, what, q)));
    for (const q of four) { all = all.concat(q.places); pages += q.pages; }
    more = four.some((q) => q.full || !q.pages);
  }
  const seen = new Set(); all = all.filter((p) => !seen.has(p.id) && seen.add(p.id));
  count(ctx, who, Math.ceil(pages * CREDITS.page));
  // more: there is more here than one press can bring. Zooming in and pressing again finds the rest.
  return json({ area, box: box || undefined, kind, what: kind === 'other' ? other : undefined, looked: all.length, more, leads: pick(all, minRating, minReviews, b.all === true) });
}
