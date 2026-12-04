import { defineAdapter, localTime, plain, type AdapterContext } from '../../core/adapter.ts';
import { CENTER, type CityEvent } from '../../../../shared/model.ts';
import { matchVenue } from './_venues.ts';

/** Kerry GAA's county fixtures & results page: every grade, football and hurling, club and county.
 *  Server-rendered HTML (the GMS API behind it is not public), so this parses a token stream rather
 *  than a nested DOM: each field is pulled out by its own class name and read in document order. */
const PAGE = 'https://www.kerrygaa.ie/fixtures-results/';

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

/** "Friday 4th Dec 2026" → "2026-12-04" */
export function gaaDate(text: string): string | undefined {
  const m = /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?\s+(\d{4})/.exec(text);
  if (!m) return undefined;
  const mm = MONTHS[m[2].slice(0, 3).toLowerCase()];
  return mm ? `${m[3]}-${mm}-${m[1].padStart(2, '0')}` : undefined;
}

export interface Fixture {
  date?: string;
  competition?: string;
  home: string;
  away: string;
  time?: string;
  score?: string;
  venue?: string;
}

/** One regex over the fields we want, in document order. Nested markup inside a field is flattened. */
const FIELD = new RegExp(
  [
    '<h3[^>]*class="[^"]*fix_res_date[^"]*"[^>]*>([\\s\\S]*?)</h3>',      // date heading
    '<div[^>]*class="competition-name[^"]*"[^>]*>([\\s\\S]*?)</div>',    // competition title
    '<div[^>]*class="home_team[^"]*"[^>]*>([\\s\\S]*?)</div>',
    '<div[^>]*class="home_score[^"]*"[^>]*>([\\s\\S]*?)</div>',
    '<div[^>]*class="time[^"]*"[^>]*>([\\s\\S]*?)</div>',
    '<div[^>]*class="away_score[^"]*"[^>]*>([\\s\\S]*?)</div>',
    '<div[^>]*class="away_team[^"]*"[^>]*>([\\s\\S]*?)</div>',
    '<div[^>]*class="more_info[^"]*"[^>]*>([\\s\\S]*?)</div>',
  ].join('|'),
  'gi',
);

export function parseFixtures(html: string): Fixture[] {
  const out: Fixture[] = [];
  let date: string | undefined, competition: string | undefined;
  let cur: Partial<Fixture> | null = null;

  const flush = () => {
    if (cur?.home && cur?.away) out.push({ date, competition, home: cur.home, away: cur.away, time: cur.time, score: cur.score, venue: cur.venue } as Fixture);
    cur = null;
  };

  for (const m of html.matchAll(FIELD)) {
    if (m[1] !== undefined) { flush(); date = gaaDate(plain(m[1], 60)); competition = undefined; continue; }
    if (m[2] !== undefined) { flush(); competition = plain(m[2], 90) || undefined; continue; }
    if (m[3] !== undefined) { flush(); cur = { home: plain(m[3], 70) }; continue; }
    if (m[4] !== undefined) { if (cur) cur.score = plain(m[4], 20) || undefined; continue; }
    if (m[5] !== undefined) { if (cur) cur.time = plain(m[5], 12) || undefined; continue; }
    if (m[6] !== undefined) { if (cur) cur.score = cur.score && cur.score !== '0-0' ? cur.score : plain(m[6], 20) || cur.score; continue; }
    if (m[7] !== undefined) { if (cur) { cur.away = plain(m[7], 70); flush(); } continue; }
    if (m[8] !== undefined) {
      const text = plain(m[8], 160);
      const v = /Venue:\s*([^,·|]+?)(?:\s+Referee:|\s*$)/i.exec(text);
      const venue = v ? v[1].trim() : undefined;
      const last = out[out.length - 1];
      if (venue && last && !last.venue) last.venue = venue;
      continue;
    }
  }
  flush();
  return out;
}

/** Fixtures worth showing: played within the last few hours, or due in the next three weeks. */
export function toEvents(fixtures: Fixture[], store: { now: number }): CityEvent[] {
  const now = store.now, horizon = now + 21 * 864e5, grace = now - 8 * 36e5;
  const ev: CityEvent[] = [];
  for (const f of fixtures) {
    const iso = f.date ? (f.time && /^\d{1,2}:\d{2}$/.test(f.time) ? `${f.date}T${f.time}` : f.date) : undefined;
    const start = iso ? localTime(iso) : undefined;
    if (start !== undefined && (start < grace || start > horizon)) continue;
    if (start === undefined && (!f.date || Date.parse(f.date) < now - 864e5)) continue;
    const v = matchVenue(f.venue) ?? matchVenue(f.competition);
    const played = !!f.score && f.score !== '0-0';   // 0-0 is the placeholder before a ball is kicked
    ev.push({
      id: `kerry-gaa:${Buffer.from(`${f.date}|${f.home}|${f.away}`).toString('base64url').slice(0, 18)}`,
      kind: 'sports',
      source: 'kerry-gaa',
      basis: 'observed',
      title: `${f.home} v ${f.away}`,
      detail: [f.competition, played ? f.score : f.time].filter(Boolean).join(' · ') || undefined,
      lat: v?.lat ?? CENTER.lat,
      lon: v?.lon ?? CENTER.lon,
      place: v?.name ?? f.venue ?? 'Co. Kerry',
      t: start ?? Date.parse(f.date ?? '') ?? now,
      start,
      end: start ? start + 4 * 36e5 : undefined,
      severity: /final|semi-?final|championship/i.test(f.competition ?? '') ? 1 : 0,
      expires: (start ?? now) + 6 * 36e5,
      props: { competition: f.competition, venue: f.venue, home: f.home, away: f.away, score: f.score, time: f.time },
    });
  }
  return ev.sort((a, b) => (a.start ?? a.t) - (b.start ?? b.t)).slice(0, 60);
}

export default defineAdapter({
  id: 'kerry-gaa',
  intervalMs: 30 * 60e3,
  async poll(ctx: AdapterContext) {
    const html = await ctx.text(PAGE, { timeoutMs: 35e3, maxBytes: 8e6 });
    const fixtures = parseFixtures(html);
    if (!fixtures.length) throw new Error('no fixtures parsed');
    ctx.setEvents(toEvents(fixtures, { now: Date.now() }));
    ctx.log(`kerry-gaa: ${fixtures.length} fixtures on the page`);
  },
});
