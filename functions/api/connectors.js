// GET /api/connectors -> which networks 2Dops can post to directly right now.
import { json } from './_lib.js';
export function onRequestGet({ env }) {
  return json({ meta: !!(env.META_APP_ID && env.META_APP_SECRET && env.SEAL_KEY) });
}
