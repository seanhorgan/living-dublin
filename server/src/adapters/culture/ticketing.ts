import { defineAdapter, ts } from '../../core/adapter.ts';
import { CENTER } from '../../../../shared/model.ts';
import { emit, type Raw } from './_events.ts';

/** Ticketmaster Ireland live gigs & arena shows across Dublin (3Arena, the Aviva, Croke Park, Vicar Street, etc.). */
const ticketmaster = defineAdapter({
  id: 'ticketmaster',
  intervalMs: 4 * 3600e3,
  requires: ['TICKETMASTER_API_KEY'],
  async poll(ctx) {
    const now = Date.now(), iso = (t: number) => new Date(t).toISOString().slice(0, 19) + 'Z';
    const d = await ctx.json<any>(`https://app.ticketmaster.com/discovery/v2/events.json?apikey=${ctx.secret('TICKETMASTER_API_KEY')}&countryCode=IE&geoPoint=${CENTER.lat},${CENTER.lon}&radius=45&unit=km&startDateTime=${iso(now)}&endDateTime=${iso(now + 14 * 864e5)}&size=100&sort=date,asc`, { timeoutMs: 30e3 });
    const raws: Raw[] = (d._embedded?.events ?? []).map((e: any): Raw => {
      const v = e._embedded?.venues?.[0], seg = String(e.classifications?.[0]?.segment?.name ?? '');
      return {
        id: e.id, title: e.name,
        start: ts(e.dates?.start?.dateTime) ?? ts(e.dates?.start?.localDate),
        where: [v?.name, v?.address?.line1].filter(Boolean).join(', '),
        city: v?.city?.name, lat: +v?.location?.latitude || undefined, lon: +v?.location?.longitude || undefined,
        kind: seg === 'Sports' ? 'sports' : seg === 'Music' ? 'concert' : seg === 'Arts & Theatre' ? 'theater' : 'community',
        url: e.url, severity: 1,
      };
    });
    emit(ctx, 'ticketmaster', raws, { kind: 'concert', days: 14 });
  },
});

export default [ticketmaster];
