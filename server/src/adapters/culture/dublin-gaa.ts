import { defineAdapter, localTime, type AdapterContext } from '../../core/adapter.ts';
import { CENTER, type CityEvent } from '../../../../shared/model.ts';
import { matchVenue } from './_venues.ts';

/** Dublin GAA's inter-county fixtures & results, one page per code (football, hurling, ladies football,
 *  camogie). The site is server-rendered but has no GMS markup and no public API, so this reads the
 *  flattened text in document order: a date heading, the sport, the competition, the fixture, the grade,
 *  then either a throw-in time or a score, then the venue. Club fixtures on the same site render
 *  client-side and are not available here. */
const PAGES: [string, string][] = [
  ['https://www.dublingaa.ie/mens-football/inter-county-fixtures-results', 'Mens Football'],
  ['https://www.dublingaa.ie/hurling/inter-county-fixtures-results', 'Hurling'],
  ['https://www.dublingaa.ie/ladies-football/inter-county-fixtures-results', 'Ladies Football'],
  ['https://www.dublingaa.ie/camogie/inter-county-fixtures-results', 'Camogie'],
];

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

/** "23rd January 2027" → "2027-01-23" */
export function gaaDate(text: string): string | undefined {
  const m = /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?\s+(\d{4})/.exec(text);
  if (!m) return undefined;
  const mm = MONTHS[m[2].slice(0, 3).toLowerCase()];
  return mm ? `${m[3]}-${mm}-${m[1].padStart(2, '0')}` : undefined;
}

export interface Fixture {
  date?: string;
  sport?: string;
  competition?: string;
  grade?: string;
  home: string;
  away: string;
  time?: string;
  score?: string;
  venue?: string;
}

const DATE_LINE = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+\d{1,2}(?:st|nd|rd|th)\s+[A-Za-z]+\s+\d{4}$/;
const STOP = /^(Upcoming Matches|Upcoming Fixtures|Results|No recent results|Archive|Hide Archive|Match Report|Save \d|get the)/i;
const decode = (s: string) => s.replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/\s+/g, ' ').trim();

/** Flatten server-rendered HTML into one text line per element, then read fixture blocks in order. */
export function parseFixtures(html: string): Fixture[] {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n');
  const lines = text.split('\n').map(decode).filter(Boolean);
  const out: Fixture[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (!DATE_LINE.test(lines[i])) continue;
    const date = gaaDate(lines[i]);
    if (!date) continue;
    const block: string[] = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      if (DATE_LINE.test(lines[j]) || STOP.test(lines[j])) break;
      block.push(lines[j]);
    }
    i = j - 1;

    let b = block.slice();
    const sport = b.length && b[0].endsWith(',') ? b.shift()!.replace(/,$/, '').trim() : undefined;
    // The competition runs across one or more lines and is closed by a lone comma cell.
    const comp: string[] = [];
    while (b.length && b[0] !== ',') { comp.push(b.shift()!); if (comp.length > 3) break; }
    if (b[0] === ',') b.shift();
    const competition = decode(comp.join(' ').replace(/,$/, '')) || undefined;
    const fix = /^(.+?)\s+vs\.?\s+(.+)$/.exec(b.shift() ?? '');
    if (!fix) continue;
    const grade = /^\(([^)]+)\)$/.exec(b[0] ?? '')?.[1];
    if (grade) b.shift();
    let time: string | undefined, score: string | undefined;
    const t = /^(\d{1,2})[.:](\d{2})$/.exec(b[0] ?? '');
    if (t) { time = `${t[1].padStart(2, '0')}:${t[2]}`; b.shift(); }
    else if (/^\d+-\d+(\s*\|\s*\d+-\d+)?$/.test(b[0] ?? '')) { score = b.shift(); }
    const venue = b[0] && !/^vs$/i.test(b[0]) ? b[0] : undefined;
    out.push({ date, sport, competition, grade, home: fix[1].trim(), away: fix[2].trim(), time, score, venue });
  }
  return out;
}

/** Fixtures worth showing: played within the last few hours, or due in the next two months. */
export function toEvents(fixtures: Fixture[], store: { now: number }): CityEvent[] {
  // The GAA calendar is quiet for weeks at a time (club championships end in November, the leagues
  // start in late January), so upcoming fixtures get a two-month horizon; results still fall away fast.
  const now = store.now, horizon = now + 60 * 864e5, grace = now - 8 * 36e5;
  const ev: CityEvent[] = [];
  for (const f of fixtures) {
    const iso = f.date ? (f.time ? `${f.date}T${f.time}` : f.date) : undefined;
    const start = iso ? localTime(iso) : undefined;
    if (start !== undefined && (start < grace || start > horizon)) continue;
    if (start === undefined && (!f.date || Date.parse(f.date) < now - 864e5)) continue;
    const v = matchVenue(f.venue) ?? matchVenue(f.competition);
    const played = !!f.score;
    ev.push({
      id: `dublin-gaa:${Buffer.from(`${f.date}|${f.home}|${f.away}`).toString('base64url').slice(0, 18)}`,
      kind: 'sports',
      source: 'dublin-gaa',
      basis: 'observed',
      title: `${f.home} v ${f.away}`,
      detail: [f.sport, f.competition, f.grade, played ? f.score : f.time].filter(Boolean).join(' · ') || undefined,
      lat: v?.lat ?? CENTER.lat,
      lon: v?.lon ?? CENTER.lon,
      place: v?.name ?? f.venue ?? 'Co. Dublin',
      t: start ?? Date.parse(f.date ?? '') ?? now,
      start,
      end: start ? start + 4 * 36e5 : undefined,
      severity: /final|semi-?final|championship/i.test(f.competition ?? '') ? 1 : 0,
      expires: (start ?? now) + 6 * 36e5,
      props: { sport: f.sport, competition: f.competition, grade: f.grade, venue: f.venue, home: f.home, away: f.away, score: f.score, time: f.time },
    });
  }
  const seen = new Set<string>();
  return ev.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))).sort((a, b) => (a.start ?? a.t) - (b.start ?? b.t)).slice(0, 80);
}

const NEWS = 'https://www.dublingaa.ie/';

/** Dublin GAA's newsroom: the county board's own match reports, fixture announcements and club notes.
 *  The homepage is server-rendered with one anchor per story and its full title as the anchor text. */
const news = defineAdapter({
  id: 'dublin-gaa-news',
  intervalMs: 45 * 60e3,
  async poll(ctx: AdapterContext) {
    const html = await ctx.text(NEWS, { timeoutMs: 30e3, maxBytes: 4e6 });
    const now = Date.now(), ev: CityEvent[] = [];
    const seen = new Set<string>();
    for (const m of html.matchAll(/<a[^>]+href="(\/news\/[^"#?]+)"[^>]*>([\s\S]{4,240}?)<\/a>/g)) {
      const slug = m[1], title = decode(m[2].replace(/<[^>]+>/g, ' '));
      if (!title || title.length < 12 || seen.has(slug)) continue;
      seen.add(slug);
      const v = matchVenue(title);
      ev.push({
        id: `dublin-gaa-news:${slug}`, kind: 'sports', source: 'dublin-gaa-news', basis: 'observed',
        title: title.slice(0, 110), lat: v?.lat ?? CENTER.lat, lon: v?.lon ?? CENTER.lon,
        place: v?.name ?? 'Dublin GAA',
        t: now, severity: 0, url: NEWS.slice(0, -1) + slug, expires: now + 4 * 864e5,
        props: { outlet: 'Dublin GAA' },
      });
      if (ev.length >= 12) break;
    }
    if (!ev.length) throw new Error('no Dublin GAA news items parsed');
    ctx.setEvents(ev);
  },
});

const fixtures = defineAdapter({
  id: 'dublin-gaa',
intervalMs: 30 * 60e3,
  async poll(ctx: AdapterContext) {
    const res = await Promise.allSettled(PAGES.map(([url]) => ctx.text(url, { timeoutMs: 35e3, maxBytes: 4e6 })));
    const fixtures: Fixture[] = [];
    let ok = 0;
    for (const r of res) {
      if (r.status !== 'fulfilled') continue;
      ok++;
      fixtures.push(...parseFixtures(r.value));
    }
    if (!ok) throw new Error('no Dublin GAA fixtures page fetched');
    if (!fixtures.length) throw new Error('no fixtures parsed');
    ctx.setEvents(toEvents(fixtures, { now: Date.now() }));
    ctx.log(`dublin-gaa: ${fixtures.length} fixtures across ${ok}/${PAGES.length} codes`);
  },
});

export default [fixtures, news];
