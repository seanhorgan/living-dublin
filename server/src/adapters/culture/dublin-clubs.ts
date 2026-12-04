import { defineAdapter, localDate, plain, ts, xmlAll, xmlText, type AdapterContext } from '../../core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';
import { matchVenue } from './_venues.ts';

/** Dublin club GAA: the county site carries inter-county fixtures only and its club pages render
 *  client-side, so the clubs' own WordPress feeds are the reliable source for club news and match
 *  reports. These are low-frequency sites — club notes go up every few weeks — so the window is wide
 *  and the newest items stand in as club news rather than a live ticker. */
const CLUBS: { slug: string; name: string; feed: string; ground: string }[] = [
  { slug: 'st-vincents', name: "St Vincent's (Marino)", feed: 'https://www.stvincentsgaa.ie/feed/', ground: 'marino' },
  { slug: 'lucan-sarsfields', name: 'Lucan Sarsfields', feed: 'https://www.lucansarsfields.ie/feed/', ground: 'lucan' },
  { slug: 'thomas-davis', name: 'Thomas Davis (Tallaght)', feed: 'https://www.thomasdavisgaa.ie/feed/', ground: 'tallaght' },
];

export default defineAdapter({
  id: 'dublin-clubs',
  intervalMs: 30 * 60e3,
  async poll(ctx: AdapterContext) {
    const res = await Promise.allSettled(CLUBS.map((c) => ctx.text(c.feed, { timeoutMs: 25e3 })));
    const now = Date.now(), ev: CityEvent[] = [];
    let ok = 0;

    for (let i = 0; i < CLUBS.length; i++) {
      const r = res[i];
      if (r.status !== 'fulfilled') continue;
      ok++;
      const club = CLUBS[i];
      const venue = matchVenue(club.ground);
      for (const item of xmlAll(r.value, 'item').slice(0, 10)) {
        const title = plain(xmlText(item.inner, 'title'), 110);
        const desc = plain(xmlText(item.inner, 'description'), 240);
        const link = xmlText(item.inner, 'link');
        const t = ts(xmlText(item.inner, 'pubDate')) ?? now;
        if (!title || now - t > 120 * 864e5) continue;
        ev.push({
          id: `dublin-clubs:${Buffer.from(link || title).toString('base64url').slice(0, 16)}`,
          kind: 'sports',
          source: 'dublin-clubs',
          basis: 'observed',
          title,
          detail: desc || undefined,
          lat: venue?.lat,
          lon: venue?.lon,
          place: club.name,
          t,
          severity: 0,
          url: link || undefined,
          expires: Math.min(now + 14 * 864e5, t + 120 * 864e5),
          props: { club: club.name, outlet: club.name, fetchedOn: localDate(now) },
        });
      }
    }
    if (!ok) throw new Error('no Dublin club feed reachable');
    ctx.setEvents(ev);
    ctx.log(`dublin-clubs: ${ev.length} items from ${ok}/${CLUBS.length} clubs`);
  },
});
