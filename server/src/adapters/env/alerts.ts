import { defineAdapter, ts, plain, xmlAll, xmlText } from '../../core/adapter.ts';
import { CENTER, type CityEvent } from '../../../../shared/model.ts';

const LEVEL_SEV: Record<string, 0 | 1 | 2 | 3> = { yellow: 1, orange: 2, red: 3 };
const DUBLIN = /\b(dublin|irish sea|leinster|ireland|all counties|howth head|dublin bay|bray head|rockabill|lambay|dublin port)\b/i;

/** Official Met Éireann Weather Warnings (JSON Open Data + RSS fallback), filtered to County Dublin & the Irish Sea. */
const warnings = defineAdapter({
  id: 'met-warnings',
  intervalMs: 2 * 60e3,
  staleAfterMs: 15 * 60e3,
  async poll(ctx) {
    const now = Date.now(), ev: CityEvent[] = [];
    const list = await ctx.json<any[]>('https://www.met.ie/Open_Data/json/warning_IRELAND.json');
    if (Array.isArray(list)) {
      for (const w of list) {
        const regions = Array.isArray(w.regions) ? w.regions.join(', ') : String(w.regions ?? '');
        const text = `${w.headline ?? ''} ${w.description ?? ''} ${regions}`;
        if (regions && !DUBLIN.test(text)) continue;
        const end = ts(w.expiry); if (end && end < now) continue;
        const start = ts(w.onset) ?? ts(w.issued) ?? now;
        const lvl = String(w.level ?? 'yellow').toLowerCase();
        const sev = LEVEL_SEV[lvl] ?? 1;
        ev.push({
          id: 'met-warnings:' + (w.id ?? `${w.type}-${start}`),
          kind: /marine|gale|small craft|coastal/i.test(text) ? 'marine' : 'weather-alert',
          source: 'met-warnings', basis: 'observed', severity: sev,
          title: plain(w.headline || `Status ${lvl[0].toUpperCase() + lvl.slice(1)} ${w.type || 'weather'} warning for Dublin`, 110),
          detail: plain(w.description, 600) || undefined,
          lat: CENTER.lat, lon: CENTER.lon, place: regions || 'Co. Dublin',
          t: ts(w.issued) ?? now, start, end, expires: end ?? now + 12 * 3600e3,
          url: 'https://www.met.ie/warnings-today.html',
          props: { level: w.level, type: w.type, certainty: w.certainty, regions },
        });
      }
    }
    // Supplement with Met Éireann RSS if JSON is empty (e.g. marine advisories)
    if (!ev.length) {
      const rss = await ctx.text('https://www.met.ie/warningsxml/rss.xml').catch(() => '');
      for (const item of xmlAll(rss, 'item')) {
        const title = plain(xmlText(item.inner, 'title'), 110);
        const desc = plain(xmlText(item.inner, 'description'), 500);
        const link = xmlText(item.inner, 'link');
        const t = ts(xmlText(item.inner, 'pubDate')) ?? now;
        if (!title || !DUBLIN.test(`${title} ${desc}`) || now - t > 48 * 3600e3) continue;
        const sev: 1 | 2 | 3 = /red/i.test(title) ? 3 : /orange/i.test(title) ? 2 : 1;
        ev.push({
          id: 'met-warnings:rss-' + Buffer.from(title).toString('base64url').slice(0, 14),
          kind: /marine|gale|small craft/i.test(title) ? 'marine' : 'weather-alert',
          source: 'met-warnings', basis: 'observed', severity: sev, title, detail: desc || undefined,
          lat: CENTER.lat, lon: CENTER.lon, place: 'Co. Dublin', t, expires: now + 6 * 3600e3,
          url: link || 'https://www.met.ie/warnings-today.html', props: {},
        });
      }
    }
    ctx.setEvents(ev);
  },
});

export default [warnings];
