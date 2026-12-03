import { normalizeTesterEmail } from '../nexus/tester-credit.js';
import { BASE } from './surface.js';
export const TESTER_COOKIE = 'hapa_versus_tester_email_v1';
export const TESTER_COOKIE_AGE = 180 * 24 * 60 * 60;
export function readTesterCookie(doc = document) {
  try { const item = doc.cookie.split(';').map(x => x.trim()).find(x => x.startsWith(`${TESTER_COOKIE}=`)); return item ? normalizeTesterEmail(decodeURIComponent(item.slice(TESTER_COOKIE.length + 1))) ?? '' : ''; } catch { return ''; }
}
export function rememberTesterEmail(email, remember, doc = document, path = BASE, secure = location.protocol === 'https:') {
  email = normalizeTesterEmail(email);
  const keep = !!email && remember;
  doc.cookie = `${TESTER_COOKIE}=${keep ? encodeURIComponent(email) : ''}; Path=${path}; Max-Age=${keep ? TESTER_COOKIE_AGE : 0}; SameSite=Strict${secure ? '; Secure' : ''}`;
  return keep && readTesterCookie(doc) === email;
}
