/** Opt-in credit metadata. Never a verified identity, game rule, model input or public label. */
export const TESTER_CREDIT_NOTICE = 'tester-credit/1';
export function normalizeTesterEmail(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') throw Object.assign(Error('Enter a valid email address or leave it blank.'), { status: 400 });
  const email = value.trim();
  if (!email) return null;
  if (email.length > 254 || !/^[^\s@<>\x00-\x1f\x7f]+@[^\s@<>\x00-\x1f\x7f]+\.[^\s@<>\x00-\x1f\x7f]+$/.test(email)) throw Object.assign(Error('Enter a valid email address or leave it blank.'), { status: 400 });
  return email;
}
export function testerCredit(email, notice, now = new Date().toISOString()) {
  email = normalizeTesterEmail(email);
  if (!email) return null;
  if (notice !== TESTER_CREDIT_NOTICE) throw Object.assign(Error('Please reload the page and review the tester-credit notice.'), { status: 400 });
  return { email, purpose: 'recognize-playtest-contributions', noticeVersion: notice, suppliedAt: now, source: 'optional-browser-field', verified: false };
}
