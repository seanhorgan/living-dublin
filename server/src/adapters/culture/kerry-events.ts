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

/** Siamsa Tíre (National Folk Theatre of Ireland, Tralee Town Park) live programme & updates. */
const siamsa = defineAdapter({
  id: 'siamsa-tire',
  intervalMs: 60 * 60e3,
  async poll(ctx) {
    const xml = await ctx.text('https://www.siamsatire.com/feed/', { timeoutMs: 25e3 });
    ctx.setEvents(feedEvents(xml, 'siamsa-tire', 'siamsa-tire', 'theater'));
  },
});

/** Kerry GAA (Austin Stack Park & Fitzgerald Stadium) and Kerry FC (Mounthawk Park) live club & match feeds. */
const sports = defineAdapter({
  id: 'kerry-sports',
  intervalMs: 45 * 60e3,
  async poll(ctx) {
    const [gaa, fc] = await Promise.allSettled([
      ctx.text('https://www.kerrygaa.ie/feed/', { timeoutMs: 25e3 }),
      ctx.text('https://kerryfc.com/feed/', { timeoutMs: 25e3 }),
    ]);
    if (gaa.status === 'rejected' && fc.status === 'rejected') throw gaa.reason;
    const ev: CityEvent[] = [];
    if (gaa.status === 'fulfilled') ev.push(...feedEvents(gaa.value, 'kerry-sports', 'austin-stack-park', 'sports').map((e) => ({ ...e, props: { ...e.props, league: 'Kerry GAA' } })));
    if (fc.status === 'fulfilled') ev.push(...feedEvents(fc.value, 'kerry-sports', 'mounthawk-park', 'sports').map((e) => ({ ...e, props: { ...e.props, league: 'Kerry FC' } })));
    ctx.setEvents(ev.slice(0, 24));
  },
});

export default [siamsa, sports];
