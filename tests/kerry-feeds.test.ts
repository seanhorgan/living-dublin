import { describe, expect, it } from 'vitest';
import { gaaDate, parseFixtures, toEvents } from '../server/src/adapters/culture/kerry-gaa.ts';
import { parseMeeting } from '../server/src/adapters/culture/greyhounds.ts';
import { startupSchedule } from '../server/src/core/runtime.ts';

/** Markup copied from kerrygaa.ie/fixtures-results/ (4 Dec 2026), trimmed to the fields the parser reads. */
const GAA = `
<div class="data_data" id="fixtures-list">
 <h3 class="fix_res_date py-2 text-center mb-0">Friday 4th Dec 2026</h3>
 <div class="competition">
  <div class="d-flex"><div class="competition-name flex-fill text-center p-2">
    <a href="/fixtures-results/football/club/senior/x/">County Senior Football League - Final</a></div></div>
  <div class="d-flex comp_details">
   <div class="home_team col"><a class="ajax-listing-link" href="/x/">Austin Stacks</a></div>
   <div class="home_score rounded">1-12</div>
   <div class="time rounded">19:30</div>
   <div class="away_score rounded">0-9</div>
   <div class="away_team col"><a href="/y/">Kerins O'Rahillys</a></div>
  </div>
  <div class="more_info text-center pb-2"><p><strong>Venue:</strong>
    <a href="/fixtures-results/venue/austin-stack-park/1/">Austin Stack Park</a>
    <span class="ml-2"><strong>Referee:</strong> TBC</span></p></div>
 </div>
 <h3 class="fix_res_date py-2 text-center mb-0">Sunday 6th Dec 2026</h3>
 <div class="competition">
  <div class="d-flex"><div class="competition-name flex-fill text-center p-2">
    <a href="/fixtures-results/hurling/club/junior/x/">Junior Hurling Championship</a></div></div>
  <div class="d-flex comp_details">
   <div class="home_team col"><a href="/z/">Ballyduff</a></div>
   <div class="home_score rounded">0-0</div>
   <div class="time rounded">TBC</div>
   <div class="away_score rounded">0-0</div>
   <div class="away_team col"><a href="/w/">Causeway</a></div>
  </div>
  <div class="more_info"><p><strong>Venue:</strong> <a href="/v/">Ballyduff</a></p></div>
 </div>
</div>`;

/** Markup copied from grireland.ie results for Tralee (28 Nov 2025). */
const DOGS = `
<h3>28-Nov-25 Results for Tralee:</h3>
<h4>Race 1 - F&aacute;ilte Go Dt&iacute; Staid Na gCon Tr&aacute; L&iacute; 525&nbsp;&nbsp;(Grade : A9/10) Flat 525</h4>
<table class='igb-tbl' border=0>
 <tr><th scope="col">Pos.</th><th scope="col">Trap</th><th scope="col">Greyhound</th></tr>
 <tr><td align=center>1.</td ><td align=center><img src="t1.png"></td ><td align=left>CAPE LIBERTY</td ><td align=left>DEERJET SYDNEY</td ><td align=left>FAIREST STREET</td ><td align=left>&euro;500.00</td ><td align=left>78</td ><td align=left>29.68</td ></tr>
 <tr><td align=center>2.</td ><td align=center><img src="t2.png"></td ><td align=left>MILLRIDGE AREIL</td ><td align=left>BROADSTRAND BONO</td ><td align=left>MILLRIDGE ALLIE</td ><td align=left>&euro;100.00</td ><td align=left>58</td ><td align=left>30.13</td ></tr>
</table>
<h4>Race 2 - RCETS Traceability App Stakes Heat 1&nbsp;(Grade : ON2) Flat 525</h4>
<table class='igb-tbl'><tr><th>Pos.</th></tr>
 <tr><td>1.</td ><td></td ><td>ARDFERT SAM</td ><td>BALLYMAC CASHOUT</td ><td>ARDFERT JOSIE</td ><td>&euro;300.00</td ><td>69</td ><td>28.96</td ></tr>
</table>`;

describe('Kerry GAA fixtures parser', () => {
  it('reads the date headings', () => {
    expect(gaaDate('Friday 4th Dec 2026')).toBe('2026-12-04');
    expect(gaaDate('Sunday 22nd November 2026')).toBe('2026-11-22');
    expect(gaaDate('no date here')).toBeUndefined();
  });

  it('extracts teams, competition, score, time and venue', () => {
    const f = parseFixtures(GAA);
    expect(f).toHaveLength(2);
    expect(f[0]).toMatchObject({
      date: '2026-12-04', competition: 'County Senior Football League - Final',
      home: 'Austin Stacks', away: "Kerins O'Rahillys", time: '19:30', score: '1-12', venue: 'Austin Stack Park',
    });
    expect(f[1]).toMatchObject({ date: '2026-12-06', home: 'Ballyduff', away: 'Causeway', time: 'TBC', venue: 'Ballyduff' });
  });

  it('turns fixtures into map events pinned to the venue', () => {
    const now = Date.parse('2026-12-04T12:00:00Z');
    const ev = toEvents(parseFixtures(GAA), { now });
    expect(ev.length).toBe(2);
    expect(ev[0].source).toBe('kerry-gaa');
    expect(ev[0].title).toBe('Austin Stacks v Kerins O\'Rahillys');
    expect(ev[0].place).toBe('Austin Stack Park');
    expect(ev[0].lat).toBeCloseTo(52.2738, 2);
    expect(ev[0].severity).toBe(1);            // a final
    expect(ev[0].detail).toContain('1-12');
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
    expect(races[1]).toMatchObject({ n: 2, dog: 'ARDFERT SAM', time: '28.96' });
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
