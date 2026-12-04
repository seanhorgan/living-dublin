import { defineAdapter, plain, ts, xmlAll, xmlText } from '../../core/adapter.ts';
import { CENTER, type CityEvent } from '../../../../shared/model.ts';
import { matchVenue } from './_venues.ts';

const FEEDS: [string, string, string][] = [
  ['tralee-today', 'Tralee Today', 'https://traleetoday.ie/feed/'],
  ['radio-kerry', 'Radio Kerry', 'https://www.radiokerry.ie/feed'],
  ['killarney-advertiser', 'Killarney Advertiser', 'https://www.killarneyadvertiser.ie/feed/'],
];

/** Local County Kerry journalism (Tralee Today and Radio Kerry RSS), pinned to mentioned landmarks/towns. */
export default defineAdapter({
  id: 'local-news',
  intervalMs: 20 * 60e3,
  async poll(ctx) {
    const res = await Promise.allSettled(FEEDS.map(([, , url]) => ctx.text(url, { timeoutMs: 25e3 })));
    const now = Date.now(), ev: CityEvent[] = [];
    for (let i = 0; i < FEEDS.length; i++) {
      const r = res[i]; if (r.status !== 'fulfilled') continue;
      const [slug, outlet] = FEEDS[i];
      for (const item of xmlAll(r.value, 'item').slice(0, 15)) {
        const title = plain(xmlText(item.inner, 'title'), 110);
        const desc = plain(xmlText(item.inner, 'description'), 240);
        const link = xmlText(item.inner, 'link');
        const t = ts(xmlText(item.inner, 'pubDate')) ?? now;
        if (!title || now - t > 72 * 3600e3) continue;
        const v = matchVenue(`${title} ${desc}`);
        const isTralee = /tralee|fenit|blennerville|banna|ardfert|ballyheigue|oakpark|caherslee|ballymullen|mounthawk|stack park|siamsa/i.test(`${title} ${desc}`);
        if (!v && !isTralee && (slug === 'radio-kerry' || slug === 'killarney-advertiser')) continue;
        ev.push({
          id: `local-news:${slug}-${Buffer.from(link || title).toString('base64url').slice(0, 14)}`,
          kind: 'news', source: 'local-news', basis: 'observed', title, detail: desc || undefined,
          lat: v?.lat ?? CENTER.lat, lon: v?.lon ?? CENTER.lon,
          place: v?.name ?? (isTralee ? 'Tralee' : 'Co. Kerry'),
          t, severity: 0, expires: t + 72 * 3600e3, url: link || undefined,
          props: { outlet, ...(v ? { venue: v.key } : {}) },
        });
      }
    }
    if (!ev.length && res.every((r) => r.status === 'rejected')) throw (res[0] as PromiseRejectedResult).reason;
    ctx.setEvents(ev.sort((a, b) => b.t - a.t).slice(0, 30));
  },
});
