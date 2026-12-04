import { describe, expect, it } from 'vitest';
import { gaaDate, parseFixtures, toEvents } from '../server/src/adapters/culture/dublin-gaa.ts';
import { parseMeeting } from '../server/src/adapters/culture/greyhounds.ts';
import { startupSchedule } from '../server/src/core/runtime.ts';

/** Markup copied from dublingaa.ie inter-county fixtures & results (4 Dec 2026), trimmed to the parts the
 *  parser reads. The date is an <h3>; sport, competition, fixture and grade share one <p> split by comments
 *  and <br/>; the throw-in (or score) and venue follow as separate elements. */
const GAA = `
<div class="grid">
 <article>
  <h3 class="font-heading text-xl">Sat, 23rd January 2027</h3>
  <p>Mens Football, <!-- -->Allianz National Football League<!-- -->,<br/>Louth vs Dublin<!-- --> (Senior)</p>
  <div class="mt-[33px]"><span>14.30</span></div>
  <p>Inniskeen</p>
 </article>
 <article>
  <h3 class="font-heading text-xl">Sun, 12th July 2026</h3>
  <p>Mens Football, <!-- -->All-Ireland SFC Semi-Final<!-- -->,<br/>Dublin vs Kerry<!-- --> (Senior)</p>
  <div class="mt-[33px]"><span>0-20  |  2-18</span></div>
  <p>Croke Park</p>
  <a href="/match-report">Match Report</a>
 </article>
</div>`;

/** Markup copied from grireland.ie results for Shelbourne Park (track SPK), trimmed to the fields read. */
const DOGS = `
<h3>28-Nov-25 Results for Shelbourne Park:</h3>
<h4>Race 1 - Failte Go dti Staid Na gCon 525&nbsp;&nbsp;(Grade : A9/10) Flat 525</h4>
<table class='igb-tbl' border=0>
 <tr><th scope="col">Pos.</th><th scope="col">Trap</th><th scope="col">Greyhound</th></tr>
 <tr><td align=center>1.</td ><td align=center><img src="t1.png"></td ><td align=left>CAPE LIBERTY</td ><td align=left>DEERJET SYDNEY</td ><td align=left>FAIREST STREET</td ><td align=left>&euro;500.00</td ><td align=left>78</td ><td align=left>29.68</td ></tr>
 <tr><td align=center>2.</td ><td align=center><img src="t2.png"></td ><td align=left>MILLRIDGE AREIL</td ><td align=left>BROADSTRAND BONO</td ><td align=left>MILLRIDGE ALLIE</td ><td align=left>&euro;100.00</td ><td align=left>58</td ><td align=left>30.13</td ></tr>
</table>
<h4>Race 2 - RCETS Traceability App Stakes Heat 1&nbsp;(Grade : ON2) Flat 525</h4>
<table class='igb-tbl'><tr><th>Pos.</th></tr>
 <tr><td>1.</td ><td></td ><td>BALLYMAC CASHOUT</td ><td>ARDFERT SAM</td ><td>ARDFERT JOSIE</td ><td>&euro;300.00</td ><td>69</td ><td>28.96</td ></tr>
</table>`;

describe('Dublin GAA fixtures parser', () => {
  it('reads the date headings', () => {
    expect(gaaDate('Sat, 23rd January 2027')).toBe('2027-01-23');
    expect(gaaDate('Sunday 22nd November 2026')).toBe('2026-11-22');
    expect(gaaDate('no date here')).toBeUndefined();
  });

  it('extracts teams, competition, time, score and venue', () => {
    const f = parseFixtures(GAA);
    expect(f).toHaveLength(2);
    expect(f[0]).toMatchObject({
      date: '2027-01-23', sport: 'Mens Football', competition: 'Allianz National Football League',
      grade: 'Senior', home: 'Louth', away: 'Dublin', time: '14:30', venue: 'Inniskeen',
    });
    expect(f[1]).toMatchObject({ date: '2026-07-12', competition: 'All-Ireland SFC Semi-Final', home: 'Dublin', away: 'Kerry', score: '0-20 | 2-18', venue: 'Croke Park' });
  });

  it('turns a result into a map event pinned to Croke Park', () => {
    const ev = toEvents(parseFixtures(GAA), { now: Date.parse('2026-07-12T02:00:00Z') });
    expect(ev.length).toBe(1);                 // the January fixture is beyond the three-week horizon
    expect(ev[0].source).toBe('dublin-gaa');
    expect(ev[0].title).toBe('Dublin v Kerry');
    expect(ev[0].place).toBe('Croke Park');
    expect(ev[0].lat).toBeCloseTo(53.3607, 2);
    expect(ev[0].severity).toBe(1);            // a semi-final
    expect(ev[0].detail).toContain('0-20 | 2-18');
  });

  it('keeps an away fixture when it is in range, falling back to the venue name', () => {
    const ev = toEvents(parseFixtures(GAA), { now: Date.parse('2027-01-20T12:00:00Z') });
    expect(ev[0]).toMatchObject({ title: 'Louth v Dublin', place: 'Inniskeen' });
    expect(ev[0].detail).toContain('14:30');
  });

  it('drops fixtures that are long past or far out', () => {
    const ev = toEvents(parseFixtures(GAA), { now: Date.parse('2027-06-01T00:00:00Z') });
    expect(ev).toHaveLength(0);
  });
});

describe('greyhound results parser', () => {
  it('reads the meeting and each race winner', () => {
    const races = parseMeeting(DOGS);
    expect(races).toHaveLength(2);
    expect(races[0]).toMatchObject({ n: 1, dog: 'CAPE LIBERTY', time: '29.68' });
    expect(races[0].name).toContain('Staid Na gCon');
    expect(races[1]).toMatchObject({ n: 2, dog: 'BALLYMAC CASHOUT', time: '28.96' });
  });
});

describe('cold-start stagger', () => {
  const mk = (id: string, extra: any = {}) => ({ id, intervalMs: 600e3, ...extra }) as any;

  it('connects streams immediately and spreads polling adapters across the window', () => {
    const list = [mk('a'), mk('stream1', { stream: async () => {} }), mk('b'), mk('c'), mk('d')];
    const d = startupSchedule(list, 90_000, []);
    expect(d[1]).toBeLessThanOrEqual(4000);                 // the stream
    const polls = [d[0], d[2], d[3], d[4]];
    expect(Math.min(...polls)).toBe(0);
    expect(Math.max(...polls)).toBe(90_000);
    expect(polls.every((x, i) => i === 0 || x >= polls[i - 1])).toBe(true);
  });

  it('holds the heavy pages to the back of the window', () => {
    const list = [mk('heavy'), mk('b'), mk('c'), mk('d'), mk('e')];
    const d = startupSchedule(list, 90_000, ['heavy']);
    expect(d[0]).toBeGreaterThanOrEqual(54_000);
    expect(d[0]).toBeGreaterThan(d[1]);
  });

  it('respects zero spread (all at once, as before)', () => {
    const d = startupSchedule([mk('a'), mk('b'), mk('c')], 0, []);
    expect(d).toEqual([0, 0, 0]);
  });
});
