import { defineAdapter, localDate, plain, type AdapterContext } from '../../core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';
import { matchVenue } from './_venues.ts';

/** Greyhound racing at Shelbourne Park (Ringsend, Dublin 4 — track code SPK, the sport's Irish HQ).
 *  Greyhound Racing Ireland publish each meeting as server-rendered tables — there is no public JSON —
 *  so this reads the most recent meeting in the last week and summarises it as one event.
 *  Shelbourne races Wednesday and Saturday nights, so a 60-minute poll is generous. */
const TRACK = 'SPK';
const BASE = 'https://www.grireland.ie/results/view-results/';
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "28-Nov-2025" — the format the site's date parameter wants. */
function siteDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${Number(d)}-${MONTH[Number(m) - 1]}-${y}`;
}

export interface Race { n: number; name: string; dog?: string; time?: string }

/** The winner of each race: first row whose position cell is "1". */
export function parseMeeting(html: string): Race[] {
  const races: Race[] = [];
  // The heading level has moved between site revisions (h3 in 2025, h4 in 2026), so accept both.
  const heads = [...html.matchAll(/<h[2-5][^>]*>\s*Race\s+(\d+)\s*[-–]\s*([\s\S]*?)<\/h[2-5]>/gi)];
  for (let i = 0; i < heads.length; i++) {
    const n = Number(heads[i][1]);
    const name = plain(heads[i][2], 110);
    const body = html.slice(heads[i].index! + heads[i][0].length, heads[i + 1]?.index ?? html.length);
    const race: Race = { n, name };
    for (const row of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      // The winning rows omit closing </td> tags, so split on cell openings, not closings.
      const cells: string[] = [];
      const opens = [...row[1].matchAll(/<t[dh][^>]*>/gi)].map((m) => m.index!);
      for (let k = 0; k < opens.length; k++) {
        const from = row[1].indexOf('>', opens[k]) + 1;
        const to = k + 1 < opens.length ? opens[k + 1] : row[1].length;
        cells.push(plain(row[1].slice(from, to), 60));
      }
      if (!/^1\.?$/.test(cells[0] ?? '')) continue;
      race.dog = cells[2] || undefined;
      race.time = cells.find((c) => /^\d{2}\.\d{2}$/.test(c)) ?? undefined;
      break;
    }
    if (race.dog || race.name) races.push(race);
  }
  return races;
}

/** The most recent meeting date in the last week that has results, or undefined. */
async function latestMeeting(ctx: AdapterContext): Promise<{ date: string; races: Race[] } | undefined> {
  for (let back = 0; back < 7; back++) {
    const iso = localDate(Date.now() - back * 864e5);
    const html = await ctx.text(`${BASE}?track=${TRACK}&date=${siteDate(iso)}`, { timeoutMs: 25e3 });
    if (!/Results for Shelbourne Park/i.test(html)) continue;
    const races = parseMeeting(html);
    if (races.length) return { date: iso, races };
  }
  return undefined;
}

export default defineAdapter({
  id: 'greyhounds',
  intervalMs: 60 * 60e3,
  async poll(ctx: AdapterContext) {
    const meeting = await latestMeeting(ctx);
    if (!meeting) throw new Error('no SPK meeting in the last week');

    const v = matchVenue('shelbourne park') ?? matchVenue('ringsend');
    const winners = meeting.races.filter((r) => r.dog).slice(0, 3)
      .map((r) => `Race ${r.n}: ${r.dog}${r.time ? ` (${r.time}s)` : ''}`);
    const ev: CityEvent = {
      id: `greyhounds:${meeting.date}`,
      kind: 'sports',
      source: 'greyhounds',
      basis: 'observed',
      title: `Shelbourne Park — ${meeting.races.length} races, ${meeting.date}`,
      detail: winners.length ? `${winners.join(' · ')}${meeting.races.length > winners.length ? ` · +${meeting.races.length - winners.length} more` : ''}` : undefined,
      lat: v?.lat,
      lon: v?.lon,
      place: 'Shelbourne Park, Ringsend',
      t: Date.parse(`${meeting.date}T22:00:00Z`),
      start: Date.parse(`${meeting.date}T19:30:00Z`),
      severity: 0,
      url: `${BASE}?track=${TRACK}&date=${siteDate(meeting.date)}`,
      expires: Date.now() + 7 * 864e5,
      props: { track: TRACK, races: meeting.races.length, winners: winners.length, source: 'Greyhound Racing Ireland' },
    };
    ctx.setEvents([ev]);
    ctx.log(`greyhounds: ${meeting.races.length} races from ${meeting.date}`);
  },
});
