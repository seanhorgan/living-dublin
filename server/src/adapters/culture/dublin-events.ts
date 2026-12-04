import { defineAdapter, plain, ts, xmlAll, xmlText } from '../../core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';
import { matchVenue, venue } from './_venues.ts';

function feedEvents(xml: string, source: string, fallbackVenue: string, kind: CityEvent['kind']): CityEvent[] {
  const now = Date.now(), ev: CityEvent[] = [], fv = venue(fallbackVenue);
  for (const item of xmlAll(xml, 'item').slice(0, 15)) {
    const title = plain(xmlText(item.inner, 'title'), 110);
    const desc = plain(xmlText(item.inner, 'description'), 240);
    const link = xmlText(item.inner, 'link');
    const t = ts(xmlText(item.inner, 'pubDate')) ?? now;
    if (!title || now - t > 21 * 864e5) continue;
    const v = matchVenue(`${title} ${desc}`) ?? fv;
    ev.push({
      id: `${source}:${Buffer.from(link || title).toString('base64url').slice(0, 16)}`,
      kind, source, basis: 'observed', title, detail: desc || undefined,
      lat: v?.lat, lon: v?.lon, place: v?.name,
      t, severity: now - t < 48 * 3600e3 ? 1 : 0, expires: t + 21 * 864e5,
      url: link || undefined, props: v ? { venue: v.key } : {},
    });
  }
  return ev;
}

/** Shamrock Rovers — the League of Ireland club in Tallaght, whose news the national feeds barely cover.
 *  WordPress RSS: match reports, ticket news and club notices, pinned to Tallaght Stadium. */
const rovers = defineAdapter({
  id: 'shamrock-rovers',
  intervalMs: 45 * 60e3,
  async poll(ctx) {
    const xml = await ctx.text('https://www.shamrockrovers.ie/feed/', { timeoutMs: 25e3 });
    ctx.setEvents(feedEvents(xml, 'shamrock-rovers', 'tallaght-stadium', 'sports').slice(0, 20));
  },
});

export default [rovers];
