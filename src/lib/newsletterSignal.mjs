/**
 * newsletterSignal — GA4 `newsletter_signup` event, sent only after the subscribe Worker answered
 * success. Never carries the email address. Uses the same `arguments`-object dataLayer push that
 * gtag() itself uses, so GA4 reads it as an event.
 */
export function pushNewsletterSignup(win, { placement = 'unknown', interests = 0, slug = '' } = {}) {
  if (!win) return false;
  const params = { placement, interests_count: interests, page_slug: slug };
  win.dataLayer = win.dataLayer || [];
  if (typeof win.gtag === 'function') win.gtag('event', 'newsletter_signup', params);
  else (function () { win.dataLayer.push(arguments); })('event', 'newsletter_signup', params);
  return true;
}
