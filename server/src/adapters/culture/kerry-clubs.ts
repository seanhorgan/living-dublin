import { defineAdapter, localDate, plain, ts, xmlAll, xmlText, type AdapterContext } from '../../core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';
import { matchVenue } from './_venues.ts';

/** Austin Stacks — the Tralee club whose matches and notices the county site does not carry.
 *  WordPress RSS: post titles and excerpts, pinned to Austin Stack Park. */
const FEED = 'https://www.austinstacks.ie/feed/';
const CLUB = 'Austin Stacks';

export default defineAdapter({
  id: 'kerry-clubs',
  intervalMs: 30 * 60e3,
  async poll(ctx: AdapterContext) {
    const xml = await ctx.text(FEED, { timeoutMs: 25e3 });
    const now = Date.now(), ev: CityEvent[] = [];
    const venue = matchVenue('austin stack park');

    for (const item of xmlAll(xml, 'item').slice(0, 15)) {
      const title = plain(xmlText(item.inner, 'title'), 110);
      const desc = plain(xmlText(item.inner, 'description'), 240);
      const link = xmlText(item.inner, 'link');
      const t = ts(xmlText(item.inner, 'pubDate')) ?? now;
      if (!title || now - t > 21 * 864e5) continue;
      ev.push({
        id: `kerry-clubs:${Buffer.from(link || title).toString('base64url').slice(0, 14)}`,
        kind: 'sports',
        source: 'kerry-clubs',
        basis: 'observed',
        title,
        detail: desc || undefined,
        lat: venue?.lat,
        lon: venue?.lon,
        place: CLUB,
        t,
        severity: 0,
        url: link || undefined,
        expires: t + 21 * 864e5,
        props: { club: CLUB, outlet: 'Austin Stacks GAA', fetchedOn: localDate(now) },
      });
    }
    if (!ev.length) throw new Error('no items in the Austin Stacks feed');
    ctx.setEvents(ev);
    ctx.log(`kerry-clubs: ${ev.length} club items`);
  },
});
