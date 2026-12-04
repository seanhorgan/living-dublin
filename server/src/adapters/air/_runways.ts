import { bearing, distM } from '../../core/adapter.ts';

/** Active runway ends at Dublin Airport (EIDW, OurAirports public domain): ident, threshold lat, lon. */
const PAIRS: [string, number, number, string, number, number][] = [
  ['10L', 53.43716, -6.28062, '28R', 53.43520, -6.24496],
  ['10R', 53.42243, -6.29007, '28L', 53.42030, -6.25058],
  ['16', 53.43700, -6.26198, '34', 53.41990, -6.24959],
];
export const EIDW = { lat: 53.4213, lon: -6.2701 };
export interface RunwayEnd { id: string; lat: number; lon: number; hdg: number; len: number }
export const RUNWAYS: RunwayEnd[] = PAIRS.flatMap(([a, alat, alon, b, blat, blon]) => {
  const len = distM(alat, alon, blat, blon);
  return [{ id: a, lat: alat, lon: alon, hdg: bearing(alat, alon, blat, blon), len }, { id: b, lat: blat, lon: blon, hdg: bearing(blat, blon, alat, alon), len }];
});

export interface Fix { lat: number; lon: number; alt: number; track: number; gs: number; vr: number }
/** Which runway at Dublin Airport, if any, this low fix is approaching or departing. */
export function classify(f: Fix): { op: 'arr' | 'dep'; rwy: string } | undefined {
  if (f.alt > 1200 || f.gs < 40) return;
  let best: { op: 'arr' | 'dep'; rwy: string; score: number } | undefined;
  for (const r of RUNWAYS) {
    const turn = Math.abs(((f.track - r.hdg + 540) % 360) - 180);
    if (turn > 14) continue;
    const d = distM(r.lat, r.lon, f.lat, f.lon), brg = bearing(r.lat, r.lon, f.lat, f.lon) - r.hdg, k = Math.PI / 180;
    const along = d * Math.cos(brg * k), cross = Math.abs(d * Math.sin(brg * k));
    if (along < 300 && along > -16000 && f.vr < 1 && f.alt < -along * 0.08 + 200 && cross < 200 + -along * 0.025) {
      const s = cross + turn * 25; if (!best || s < best.score) best = { op: 'arr', rwy: r.id, score: s };
    } else if (along > r.len * 0.35 && along < r.len + 4500 && f.vr > 2.2 && cross < 220 + Math.max(0, along - r.len) * 0.12) {
      const s = cross + turn * 25; if (!best || s < best.score) best = { op: 'dep', rwy: r.id, score: s };
    }
  }
  return best && { op: best.op, rwy: best.rwy };
}

/** Rolling record of runway use at EIDW; counts once two fixes agree. */
export class RunwayLog {
  private seen = new Map<string, { t: number; n: number; op: 'arr' | 'dep'; rwy: string }>();
  add(hex: string, op: 'arr' | 'dep', rwy: string, t: number) {
    const k = hex + op + rwy, p = this.seen.get(k);
    if (!p) this.seen.set(k, { t, n: 1, op, rwy });
    else if (t > p.t) { p.t = t; p.n++; }
  }
  summary(now = Date.now(), windowMs = 90 * 60e3) {
    const arr: Record<string, number> = {}, dep: Record<string, number> = {}; let last = 0;
    for (const [k, s] of this.seen) {
      if (now - s.t > windowMs) { this.seen.delete(k); continue; }
      if (s.n < 2) continue;
      const o = s.op === 'arr' ? arr : dep; o[s.rwy] = (o[s.rwy] ?? 0) + 1; last = Math.max(last, s.t);
    }
    const ids = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([r]) => r);
    return { arrivals: ids(arr), departures: ids(dep), arrivalCounts: arr, departureCounts: dep, windowMin: windowMs / 60e3, last };
  }
}
