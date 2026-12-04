import { defineAdapter, plain, ts, xmlAll, xmlText } from '../../core/adapter.ts';
import { CENTER, type CityEvent } from '../../../../shared/model.ts';
import { matchVenue } from './_venues.ts';

const FEEDS: [string, string, string][] = [
  ['rte-dublin', 'RTÉ News · Dublin', 'https://www.rte.ie/feeds/rss/?index=/news/dublin/'],
  ['the-liberty', 'The Liberty', 'https://www.theliberty.ie/feed/'],
  ['extra-ie', 'Extra.ie', 'https://extra.ie/feed'],
];

/** County Dublin journalism: RTÉ's Dublin desk, the Liberties' own paper, and Extra.ie (Dublin-based but
 *  national, so only items naming a Dublin place are kept). Pinned to the landmark or district mentioned. */
export default defineAdapter({
  id: 'local-news',
  intervalMs: 20 * 60e3,
  async poll(ctx) {
    const res = await Promise.allSettled(FEEDS.map(([, , url]) => ctx.text(url, { timeoutMs: 25e3 })));
    const now = Date.now(), ev: CityEvent[] = [];
    const PLACE = /dublin|liffey|clontarf|howth|malahide|swords|skerries|balbriggan|tallaght|clondalkin|lucan|blanchardstown|finglas|ballymun|rathmines|ranelagh|dun laoghaire|dalkey|killiney|blackrock|sandymount|drumcondra|phibsborough|cabra|inchicore|ballyfermot|crumlin|terenure|donnybrook|croke park|aviva|shelbourne park|oconnell|grafton|temple bar|busaras|poolbeg|bull island|portmarnock|raheny|santry|coolock|artane|castleknock|stillorgan|dundrum|sandyford|templeogue|firhouse|blanchardstown|swords|rush|lusk|donabate|sutton|booterstown|shankill|dollymount/i;
    for (let i = 0; i < FEEDS.length; i++) {
      const r = res[i]; if (r.status !== 'fulfilled') continue;
      const [slug, outlet] = FEEDS[i];
      for (const item of xmlAll(r.value, 'item').slice(0, 20)) {
        const title = plain(xmlText(item.inner, 'title'), 110);
        const desc = plain(xmlText(item.inner, 'description'), 240);
        const link = xmlText(item.inner, 'link');
        const t = ts(xmlText(item.inner, 'pubDate')) ?? now;
        if (!title || now - t > 72 * 3600e3) continue;
        const v = matchVenue(`${title} ${desc}`);
        const isDublin = PLACE.test(`${title} ${desc}`);
        // RTÉ's feed is already Dublin-only; the national outlets have to earn their place.
        if (!v && !isDublin && slug !== 'rte-dublin') continue;
        ev.push({
          id: `local-news:${slug}-${Buffer.from(link || title).toString('base64url').slice(0, 14)}`,
          kind: 'news', source: 'local-news', basis: 'observed', title, detail: desc || undefined,
          lat: v?.lat ?? CENTER.lat, lon: v?.lon ?? CENTER.lon,
          place: v?.name ?? (isDublin ? 'Dublin' : 'Co. Dublin'),
          t, severity: 0, expires: t + 72 * 3600e3, url: link || undefined,
          props: { outlet, ...(v ? { venue: v.key } : {}) },
        });
      }
    }
    if (!ev.length && res.every((r) => r.status === 'rejected')) throw (res[0] as PromiseRejectedResult).reason;
    ctx.setEvents(ev.sort((a, b) => b.t - a.t).slice(0, 30));
  },
});
