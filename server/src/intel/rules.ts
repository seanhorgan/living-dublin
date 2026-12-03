import type { CityEvent } from '../../../shared/model.ts';
import { distM, localDate } from '../core/adapter.ts';
import type { Ctx, Rule } from './engine.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../core/load.ts';
import { CENTER } from '../../../shared/model.ts';
import { M_LAT, M_LON } from '../../../shared/geo.ts';
import { EIKY } from '../adapters/air/_runways.ts';

const T = (t: number) => new Date(t).toLocaleTimeString('en-IE', { timeZone: 'Europe/Dublin', hour: '2-digit', minute: '2-digit', hour12: false });
const KMH = (mps: number) => Math.round(mps * 3.6);
const plural = (n: number, s: string, p = s + 's') => `${n} ${n === 1 ? s : p}`;
const MIN = 60e3, H = 3600e3;
const FENIT = { lat: 52.2707, lon: -9.8636 };

const at = (e: CityEvent, c: Ctx) => {
  if (e.lat != null) return { lat: e.lat, lon: e.lon! };
  const v = e.props.venue ? c.store.entities.get('venues:' + e.props.venue) : undefined;
  return v ? { lat: v.lat, lon: v.lon } : null;
};

let hoods: { n: string; r: [number, number][] }[] | null = null;
/** Kerry local area / townland containing a point, from the baked city's own boundaries. */
export function hoodOf(lat: number, lon: number): string | null {
  if (!hoods) {
    try { hoods = JSON.parse(readFileSync(join(ROOT, 'web/public/city/meta.json'), 'utf8')).hoods; } catch { hoods = []; }
  }
  const x = (lon - CENTER.lon) * M_LON, n = (lat - CENTER.lat) * M_LAT;
  for (const { n: name, r } of hoods!) {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if (r[i][1] > n !== r[j][1] > n && x < ((r[j][0] - r[i][0]) * (n - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    }
    if (c) return name;
  }
  return null;
}

export const isOn = (e: CityEvent, now: number) =>
  e.props.state === 'live'
  || (!!e.start && now > e.start && now < (e.end && e.end > e.start ? e.end : e.start + 2.75 * H) && (!e.end || e.end - e.start < 14 * H));

const ORDINARY = /^(A31|A32|A20N|A21N|A19N|B73|B38|B39|B3[79]M|E17|E19|E75|E90|E29|CRJ|BCS|DH8|AT[47]|B75|B76|A33|B77|B78|A35|C17|C20|PC12|SR2|P28|BE|C5|C6|C7|GL|CL|E5|E55|LJ|F2T|F9|FA|H25|G[1-9]|GA|EC|A109|A139|B06|B407|B429|S76|R44|PC24|HDJT|SF50|C25|C68|PA|DA|M20|TBM|AA5|C82|BD|E3)/;

export const RULES: Rule[] = [
  {
    id: 'event-crowd',
    run(c) {
      // Big match, concert, or theatre performance at Austin Stack Park, Fitzgerald Stadium, Gleneagle INEC, or Siamsa Tíre
      for (const e of c.events('sports', 'concert', 'theater')) {
        const p = at(e, c);
        const v = e.props.venue ? c.store.entities.get('venues:' + e.props.venue) : undefined;
        const cap = Number(v?.props.capacity) || 0;
        if (!p || (cap < 1000 && e.kind !== 'sports')) continue;
        const on = isOn(e, c.now);
        const soon = !!e.start && e.start - c.now > 0 && e.start - c.now < 90 * MIN;
        if (!on && !soon) continue;
        c.emit({
          id: `crowd:${e.id}`, kind: e.kind === 'sports' ? 'sports' : 'culture',
          text: `${e.title} at ${e.place ?? v?.label}${on ? ' is under way' : ` starts at ${T(e.start!)}`}.`,
          certainty: 'observed', ...p, weight: on ? 0.8 : 0.7, evidence: [e],
        });
      }
    },
  },
  {
    id: 'rail-activity',
    run(c) {
      const trains = c.entities('commuter').filter((e) => e.source === 'irishrail-trains' && c.now - e.t < 4 * MIN);
      if (!trains.length) return;
      const delayed = trains.filter((t) => /late/i.test(String(t.props.status ?? '')));
      if (delayed.length) {
        const first = delayed[0];
        c.emit({
          id: 'rail-delay:' + first.id, kind: 'transit',
          text: `${first.label} is ${String(first.props.status).toLowerCase()}${first.props.stop ? ` approaching ${first.props.stop}` : ''}.`,
          certainty: 'observed', lat: first.lat, lon: first.lon, weight: 0.72, evidence: delayed,
        });
      } else {
        const nearTralee = trains.find((t) => distM(t.lat, t.lon, CENTER.lat, CENTER.lon) < 12000);
        if (nearTralee) {
          c.emit({
            id: 'rail-tralee:' + localDate(c.now) + ':' + nearTralee.id, kind: 'transit',
            text: `${nearTralee.label} is running near Tralee${nearTralee.props.to ? ` (${nearTralee.props.to})` : ''}.`,
            certainty: 'observed', lat: nearTralee.lat, lon: nearTralee.lon, weight: 0.45, evidence: [nearTralee],
          });
        }
      }
    },
  },
  {
    id: 'road-corridors',
    run(c) {
      const slow = c.entities('roadsegment').filter((e) => typeof e.props.ratio === 'number' && (e.props.ratio as number) < 0.65);
      if (!slow.length) return;
      const worst = slow.sort((a, b) => Number(a.props.ratio ?? 1) - Number(b.props.ratio ?? 1))[0];
      c.emit({
        id: 'road-slow:' + worst.id, kind: 'traffic',
        text: `Slower traffic reported on ${worst.label}${worst.props.detail ? ` (${worst.props.detail})` : ''}.`,
        certainty: 'observed', lat: worst.lat, lon: worst.lon, weight: 0.68, evidence: slow.slice(0, 4),
      });
    },
  },
  {
    id: 'weather-kerry',
    run(c) {
      const w = c.env('weather');
      if (!w) return;
      const warnings = c.events('weather-alert').filter((e) => e.source === 'met-warnings' && (!e.end || e.end > c.now));
      const rough = (w.gustMps ?? 0) > 16 || (w.precipMmH ?? 0) > 4 || w.wx === 'thunder';
      const tide = c.env('tide');
      const surge = Math.abs(tide?.surgeM ?? 0) > 0.35;
      if (warnings.length) {
        const w0 = warnings[0];
        const bits: string[] = [];
        if ((w.gustMps ?? 0) > 13) bits.push(`gusts to ${KMH(w.gustMps)} km/h`);
        if ((w.precipMmH ?? 0) > 1) bits.push(`rain at ${Number(w.precipMmH).toFixed(1)} mm/h`);
        if (surge && tide?.surgeM) bits.push(`Fenit tide ${tide.surgeM > 0 ? '+' : ''}${Number(tide.surgeM).toFixed(2)} m vs predicted`);
        c.emit({
          id: 'met-warn:' + w0.id, kind: 'weather',
          text: `${w0.title.replace(/\.$/, '')}${bits.length ? `; currently ${bits.join(', ')}` : ''}.`,
          certainty: bits.length ? 'correlation' : 'observed', lat: CENTER.lat, lon: CENTER.lon,
          weight: w0.severity >= 3 ? 0.98 : w0.severity >= 2 ? 0.92 : 0.82,
          evidence: warnings.slice(0, 3), sources: ['met-warnings', 'weather-now'],
        });
      }
      if ((w.gustMps ?? 0) > 14) {
        const tk = c.entities('aircraft').filter((a) => Number(a.alt) < 900 && a.props.onGround !== true && distM(a.lat, a.lon, EIKY.lat, EIKY.lon) < 25000);
        const rw = c.env('runways');
        const rws = rw ? [...new Set([...(rw.arrivals ?? []), ...(rw.departures ?? [])])] : [];
        c.emit({
          id: 'wind', kind: 'weather',
          text: `Atlantic gusts to ${KMH(w.gustMps)} km/h around Tralee${rws.length && tk.length ? `. Kerry Airport traffic is using runway ${rws.join('/')}` : ''}.`,
          certainty: rws.length && tk.length ? 'correlation' : 'observed',
          lat: EIKY.lat, lon: EIKY.lon, weight: rough ? 0.72 : 0.58,
          evidence: tk.slice(0, 3), sources: ['weather-now'],
        });
      }
      if (w.tempC != null) {
        const n = c.env('normals');
        if (n?.highC != null && w.tempC > n.highC + 4.5) {
          c.emit({
            id: 'warm', kind: 'weather',
            text: `${Math.round(w.tempC)}°C in Tralee, ${(w.tempC - n.highC).toFixed(1)}°C above the Kerry seasonal average high.`,
            certainty: 'observed', weight: 0.52, lat: CENTER.lat, lon: CENTER.lon,
            sources: ['weather-now', 'climate-normals'],
          });
        } else if (n?.lowC != null && w.tempC < n.lowC - 4.5) {
          c.emit({
            id: 'cold', kind: 'weather',
            text: `${Math.round(w.tempC)}°C in Tralee, ${(n.lowC - w.tempC).toFixed(1)}°C colder than the Kerry seasonal average low.`,
            certainty: 'observed', weight: 0.52, lat: CENTER.lat, lon: CENTER.lon,
            sources: ['weather-now', 'climate-normals'],
          });
        }
      }
    },
  },
  {
    id: 'tide-and-rivers',
    run(c) {
      const t = c.env('tide');
      const g = c.entities('gauge').find((e) => e.id === 'tide-fenit:fenit');
      if (t?.levelM != null) {
        const nx = (t.next ?? []).find((x: any) => x.t > c.now);
        if (t.floodStageM && t.levelM > t.floodStageM - 0.25) {
          c.emit({
            id: 'fenit-flood', kind: 'harbor',
            text: `Tralee Bay at Fenit Pier is ${t.levelM >= t.floodStageM ? 'above' : 'nearing'} coastal high-water stage at ${Number(t.levelM).toFixed(2)} m LAT.`,
            certainty: 'observed', ...FENIT, weight: 0.94, evidence: g ? [g] : [], sources: ['tide-fenit'],
          });
        } else if (Math.abs(t.surgeM ?? 0) > 0.3) {
          c.emit({
            id: 'fenit-surge', kind: 'harbor',
            text: `Fenit Pier is running ${Math.abs(Number(t.surgeM)).toFixed(2)} m ${t.surgeM > 0 ? 'above' : 'below'} the predicted Atlantic tide.`,
            certainty: 'observed', ...FENIT, weight: 0.62, evidence: g ? [g] : [], sources: ['tide-fenit'],
          });
        }
        if (nx && nx.t - c.now < 40 * MIN) {
          c.emit({
            id: 'turn:' + nx.t, kind: 'harbor',
            text: `${nx.type === 'H' ? 'High' : 'Low'} tide at Fenit Pier at ${T(nx.t)} (${Number(nx.m).toFixed(2)} m LAT).`,
            certainty: 'observed', ...FENIT, weight: 0.48, evidence: g ? [g] : [], sources: ['tide-fenit'], expires: nx.t + 5 * MIN,
          });
        }
      }
      // Track OPW Kerry river gauges for sharp rises vs rolling baseline
      const rivers = c.env('rivers');
      if (Array.isArray(rivers?.gauges)) {
        for (const rg of rivers.gauges) {
          if (typeof rg.stageM !== 'number') continue;
          const b = c.baseline('river:' + rg.id, rg.stageM);
          if (b.n > 60 && rg.stageM > b.mean + Math.max(0.35, 3 * b.sd)) {
            const ent = c.store.entities.get('opw-water:' + rg.id);
            c.emit({
              id: 'river-rise:' + rg.id, kind: 'harbor',
              text: `${rg.name} river gauge is elevated at ${rg.stageM.toFixed(2)} m (${(rg.stageM - b.mean).toFixed(2)} m above recent average).`,
              certainty: 'observed', lat: rg.lat, lon: rg.lon, weight: 0.74,
              evidence: ent ? [ent] : [], sources: ['opw-water'],
            });
          }
        }
      }
    },
  },
  {
    id: 'aircraft-kerry',
    run(c) {
      for (const a of c.entities('aircraft')) {
        const ty = String(a.props.type ?? ''), d = distM(a.lat, a.lon, EIKY.lat, EIKY.lon), vr = Number(a.props.vr ?? 0);
        if (!ty || d > 55000 || a.props.onGround === true || Number(a.alt) > 3500) continue;
        const big = /^(A38|B74|A34|MD11|A225|A124|C17|A400)/.test(ty);
        const odd = !big && !ORDINARY.test(ty);
        if (!(big || odd) || vr > 1.5) continue;
        c.emit({
          id: 'rare:' + a.id, kind: 'air',
          text: `${/^[AEIOU]/.test(String(a.props.typeName ?? ty)) ? 'An' : 'A'} ${a.props.typeName ?? ty}${a.props.airline ? ` (${a.props.airline})` : ''} is low over Kerry${vr < -1.5 && d < 30000 ? ', descending toward Farranfore' : ''}.`,
          certainty: 'observed', lat: a.lat, lon: a.lon, weight: big ? 0.8 : 0.58, evidence: [a],
        });
      }
      const air = c.entities('aircraft').filter((a) => distM(a.lat, a.lon, EIKY.lat, EIKY.lon) < 55000);
      const r = c.env('runways');
      if (r?.arrivals?.length || r?.departures?.length) {
        const parts = [
          r.arrivals?.length ? `landing on runway ${r.arrivals.join('/')}` : '',
          r.departures?.length ? `departing ${r.departures.join('/')}` : '',
        ].filter(Boolean);
        c.emit({
          id: 'rwy:' + (r.arrivals ?? []).join('/') + '>' + (r.departures ?? []).join('/'), kind: 'air',
          text: `Kerry Airport (EIKY) is ${parts.join(' and ')}, based on live ADS-B tracks.`,
          certainty: 'inferred', lat: EIKY.lat, lon: EIKY.lon, weight: 0.44, evidence: air.slice(0, 3),
        });
      }
    },
  },
  {
    id: 'vessels-kerry',
    run(c) {
      for (const v of c.entities('vessel')) {
        const k = String(v.props.class ?? '');
        const len = Number(v.props.length ?? 0);
        const inTraleeBay = v.lat > 52.23 && v.lat < 52.34 && v.lon > -10.02 && v.lon < -9.71;
        const inDingle = v.lat > 52.10 && v.lat < 52.16 && v.lon > -10.32 && v.lon < -10.22;
        if (!(inTraleeBay || inDingle) || (v.speed ?? 0) < 0.8) continue;
        if (len < 20 && !['cargo', 'tanker', 'cruise', 'passenger', 'research', 'fishing'].includes(k)) continue;
        const key = 'bay:' + v.id;
        if (!c.seenBefore(key, 4 * H)) {
          c.emit({
            id: key, kind: 'harbor',
            text: `${v.label}${k ? ` (${k})` : ''} is moving in ${inTraleeBay ? 'Tralee Bay near Fenit' : 'Dingle Harbour'}${len >= 15 ? `, ${Math.round(len)} m long` : ''}.`,
            certainty: 'observed', lat: v.lat, lon: v.lon, weight: len >= 60 ? 0.78 : 0.56,
            evidence: [v], expires: c.now + 2 * H,
          });
        }
      }
    },
  },
  {
    id: 'planning-kerry',
    run(c) {
      const s = c.events('development', 'permit')
        .filter((e) => e.lat != null && c.now - e.t < 7 * 86400e3)
        .sort((a, b) => b.severity - a.severity || b.t - a.t)[0];
      if (s) {
        const hood = hoodOf(s.lat!, s.lon!);
        c.emit({
          id: 'plan:' + s.id, kind: 'development',
          text: `${s.title.replace(/\.$/, '')}${hood && !s.title.toLowerCase().includes(hood.toLowerCase()) ? ` (${hood})` : ''}.`,
          certainty: 'observed', lat: s.lat, lon: s.lon, t: s.t, weight: 0.44, evidence: [s],
        });
      }
    },
  },
  {
    id: 'sky-kerry',
    run(c) {
      for (const e of c.events('satellite-pass')) {
        if (e.start && e.start - c.now < 30 * MIN && (e.end ?? e.start) > c.now && /ISS|space station/i.test(e.title) && !/unseen|not visible|daylight/i.test(e.title)) {
          const w = c.env('weather'), clear = (w?.cloud ?? 1) < 0.5;
          c.emit({
            id: 'iss:' + e.id, kind: 'sky',
            text: `${e.title.replace(/\.$/, '')}${/\d:\d\d/.test(e.title) ? '' : ` at ${T(e.start)}`}. ${clear ? 'Clear breaks over Kerry should let you spot it' : 'Atlantic cloud may hide it'}.`,
            certainty: 'inferred', lat: CENTER.lat, lon: CENTER.lon, weight: 0.75, evidence: [e], sources: ['weather-now'],
          });
        }
      }
      // At 52.3°N (Kerry Dark Sky Reserve / Banna / Kerry Head), Kp >= 5.5 already brings aurora over the northern horizon!
      const a = c.env('aurora');
      if (a?.kp >= 5.5) {
        const w = c.env('weather'), clear = (w?.cloud ?? 1) < 0.45;
        c.emit({
          id: 'aurora', kind: 'sky',
          text: `Geomagnetic storm (Kp ${a.kp}). Aurora is possible north over Banna Strand and Kerry Head${clear ? ' with clear skies' : ' if cloud breaks'}.`,
          certainty: 'inferred', lat: 52.3878, lon: -9.8355, weight: 0.9, sources: ['space-weather', 'weather-now'],
        });
      }
      const q = c.events('earthquake').find((e) => c.now - e.t < 48 * H && /ireland|kerry|munster|irish sea|celtic sea|atlantic/i.test(e.title + ' ' + (e.place ?? '')));
      if (q) c.emit({ id: 'quake:' + q.id, kind: 'earth', text: q.title, certainty: 'observed', lat: q.lat, lon: q.lon, t: q.t, weight: 0.74, evidence: [q] });
    },
  },
  {
    id: 'marine-wildlife',
    run(c) {
      for (const e of c.events('wildlife')) {
        if (/whale|dolphin|basking shark|seal|otter|white-tailed|eagle|puffin|chough|curlew/i.test(e.title) && c.now - e.t < 48 * H) {
          c.emit({
            id: 'wild:' + e.id, kind: 'nature',
            text: e.title.replace(/\.$/, '') + '.',
            certainty: 'observed', lat: e.lat, lon: e.lon, t: e.t, weight: 0.56, evidence: [e],
          });
        }
      }
    },
  },
];
