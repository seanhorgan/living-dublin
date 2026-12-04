import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadAdapters, loadRegistry, ROOT } from '../server/src/core/load.ts';
import { sunMoon, phenology } from '../web/src/engine/sky.ts';
import { toLat, toLon, toX, toZ } from '../shared/geo.ts';
import { Path, aircraftModel, skyY } from '../web/src/live/fleet.ts';
import { decodeHeight, decodeTile } from '../web/src/engine/codec.ts';
import { LAYERS, layerOfEvent } from '../web/src/live/layers.ts';
import { Intelligence } from '../server/src/intel/engine.ts';
import { askDublin } from '../server/src/intel/gemini.ts';
import { Store } from '../server/src/core/store.ts';
import type { CityEvent, Entity } from '../shared/model.ts';

describe('registry', async () => {
  const reg = loadRegistry(), ad = await loadAdapters();
  it('has unique ids and required fields', () => {
    expect(new Set(reg.map((r) => r.id)).size).toBe(reg.length);
    const bad = reg.filter((r) => !r.name || !r.provider || !r.license || !['live', 'near-real-time', 'scheduled', 'historical', 'static', 'simulated'].includes(r.class) || !['integrated', 'needs-key', 'baked', 'verified', 'restricted', 'unavailable', 'rejected'].includes(r.status));
    expect(bad.map((r) => r.id)).toEqual([]);
  });
  it('describes every adapter', () => {
    const ids = new Set(reg.map((r) => r.id));
    expect(ad.filter((a) => !ids.has(a.id)).map((a) => a.id)).toEqual([]);
  });
  it('never claims an integration that has no adapter', () => {
    const ids = new Set(ad.map((a) => a.id));
    expect(reg.filter((r) => r.status === 'integrated' && !ids.has(r.id) && !ids.has((r.adapter ?? '').split(/[\s,\n]/)[0])).map((r) => r.id)).toEqual([]);
  });
  it('requires keys for everything marked needs-key', () => {
    expect(reg.filter((r) => r.status === 'needs-key').map((r) => r.id).filter((id) => { const a = ad.find((x) => x.id === id); return a && !a.requires?.length; })).toEqual([]);
  });
  it('polls no faster than every 4 seconds', () => expect(ad.filter((a) => a.poll && a.intervalMs < 4000).map((a) => a.id)).toEqual([]));
});

describe('sky (Dublin 53.35 N, 6.26 W)', () => {
  it('puts the sun where the Dublin almanac says', () => {
    // Sunrise 08:21 and sunset 16:07 GMT at Dublin on 1 December (timeanddate, 2026).
    const rise = sunMoon(Date.parse('2026-12-01T08:21:00Z')).sun.alt;
    const set = sunMoon(Date.parse('2026-12-01T16:07:00Z')).sun.alt;
    expect(Math.abs(rise + 0.8)).toBeLessThan(1.5);
    expect(Math.abs(set + 0.8)).toBeLessThan(1.5);
    const noon = sunMoon(Date.parse('2026-06-21T13:30:00+01:00')).sun;
    expect(noon.alt).toBeCloseTo(60.1, 0);
    expect(noon.az).toBeGreaterThan(175);
    expect(noon.az).toBeLessThan(185);
  });
  it('knows the moon phase', () => {
    expect(sunMoon(Date.parse('2026-11-24T14:54:00Z')).illum).toBeGreaterThan(0.98);
    expect(sunMoon(Date.parse('2026-12-09T00:52:00Z')).illum).toBeLessThan(0.03);
  });
  it('turns Dublin leaves in October while keeping winter grass emerald', () => {
    expect(phenology(Date.UTC(2026, 6, 1)).leaf).toBe(1);
    expect(phenology(Date.UTC(2026, 9, 25)).autumn).toBeGreaterThan(0.75);
    expect(phenology(Date.UTC(2026, 11, 10)).leaf).toBeLessThan(0.05);
    expect(phenology(Date.UTC(2026, 0, 15)).grass).toBeGreaterThanOrEqual(0.55);
  });
});

describe('geometry', () => {
  it('round-trips Dublin Airport & Dublin Port coordinates', () => {
    expect(toLon(toX(-6.2701))).toBeCloseTo(-6.2701, 9);
    expect(toLat(toZ(53.4213))).toBeCloseTo(53.4213, 9);
    expect(toLon(toX(-6.2217))).toBeCloseTo(-6.2217, 9);
    expect(toLat(toZ(53.3457))).toBeCloseTo(53.3457, 9);
  });
  it('projects onto a path and back', () => {
    const p = new Path(Float32Array.from([0, 0, 5, 0, 100, 0, 5, 1, 100, 100, 9, 0]));
    expect(p.len).toBe(200);
    const [s, d] = p.project(50, 4); expect(s).toBeCloseTo(50); expect(d).toBeCloseTo(4);
    const o = p.at(150, { x: 0, y: 0, z: 0, tx: 0, tz: 0, u: 0 }); expect([o.x, o.z, o.y]).toEqual([100, 50, 7]);
  });
  it('picks plausible aircraft', () => {
    expect(aircraftModel('B789')).toBe('wide'); expect(aircraftModel('B738')).toBe('narrow');
    expect(aircraftModel('AT76')).toBe('prop'); expect(aircraftModel('', 'A7')).toBe('heli');
    expect(skyY(200)).toBe(200); expect(skyY(10000)).toBeLessThan(2500);
  });
  it('gives every switchable event a layer', () => {
    expect(layerOfEvent({ kind: 'sports', source: 'dublin-sports' } as any)?.id).toBe('sports');
    expect(new Set(LAYERS.map((l) => l.id)).size).toBe(LAYERS.length);
  });
});

const city = ROOT + 'web/public/city';
describe.skipIf(!existsSync(city + '/meta.json'))('baked Dublin & Dublin city', () => {
  const meta = existsSync(city + '/meta.json') ? JSON.parse(readFileSync(city + '/meta.json', 'utf8')) : null;
  it('lists only tiles that exist', () => {
    for (const k of ['g', 'b', 'm', 't', 'f', 'l']) {
      const have = new Set(readdirSync(`${city}/${k}`));
      expect(meta.tiles[k].filter(([x, y]: number[]) => !have.has(`${x}_${y}.bin.gz`))).toEqual([]);
    }
  });
  it('has sane Dublin town buildings with real names', () => {
    const b = gunzipSync(readFileSync(city + '/b/-1_-1.bin.gz')), n = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + n).toString());
    expect(b.subarray(0, 4).toString()).toBe('LBT2');
    expect(head.names).toContain('Dublin Courthouse');
    expect(head.s.info[1] / 7).toBeGreaterThan(500);
  });
  it('decodes tiles into geometry inside their own bounds', () => {
    const z = gunzipSync(readFileSync(city + '/b/0_0.bin.gz')), { s } = decodeTile(z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength) as ArrayBuffer);
    let far = 0; for (let i = 0; i < s.p.length; i += 4) far = Math.max(far, Math.abs(s.p[i] / 16));
    expect(far).toBeGreaterThan(450); expect(far).toBeLessThan(1200);
    expect(Math.max(...Array.from(s.i.subarray(0, 3000) as Uint16Array))).toBeLessThan(s.p.length / 4);
  });
  it('puts Slieve Mish Mountains well above Dublin Bay and Dublin Town', () => {
    const z = gunzipSync(readFileSync(city + '/height.bin.gz')), h = decodeHeight(z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength) as ArrayBuffer, meta.gw, meta.gh);
    const at = (lat: number, lon: number) => h[Math.round((-toZ(lat) - meta.gn0) / meta.cell) * meta.gw + Math.round((toX(lon) - meta.gx0) / meta.cell)] / 16;
    expect(at(52.210, -9.805)).toBeGreaterThan(400); // Slieve Mish (Baurtregaum / Caherconree ridge)
    expect(at(52.258, -9.845)).toBeLessThan(5); // Dublin Bay
    expect(at(52.2713, -9.7016)).toBeLessThan(35); // Dublin Town Centre
  });
});

describe('Dublin intelligence & Ask Dublin', () => {
  const now = Date.now();
  const ev = (id: string, o: Partial<CityEvent>): CityEvent => ({ id, kind: 'weather-alert', source: 'met-warnings', title: 'Status Orange Wind warning for Dublin', t: now - 6e5, severity: 2, basis: 'observed', props: {}, lat: 52.2713, lon: -9.7016, ...o });
  const v = (id: string, o: Partial<Entity>): Entity => ({ id, kind: 'commuter', source: 'irishrail-trains', label: 'Irish Rail A310', lat: 52.2747, lon: -9.6984, t: now, basis: 'observed', props: {}, ...o });
  const run = (f: (s: Store) => void) => { const s = new Store(); f(s); new Intelligence(s, null).tick(now); return [...s.observations.values()]; };

  it('correlates a Met Éireann warning with Atlantic gusts', () => {
    const o = run((s) => {
      s.setEnv({ key: 'weather', value: { gustMps: 22, text: 'Windy' }, t: now, source: 'weather-now', basis: 'observed' });
      s.putEvent(ev('w1', {}));
    }).find((x) => x.id.startsWith('met-warn:'));
    expect(o?.certainty).toBe('correlation');
    expect(o?.text).toMatch(/km\/h/);
  });

  it('says nothing about a calm Dublin day', () => {
    expect(run((s) => s.setEnv({ key: 'weather', value: { gustMps: 3, tempC: 11 }, t: now, source: 'weather-now', basis: 'observed' }))).toEqual([]);
  });

  it('notices a live match at Austin Stack Park', () => {
    const o = run((s) => {
      s.putEntity({ ...v('venues:austin-stack-park', {}), kind: 'venue', label: 'Austin Stack Park', props: { venue: 'austin-stack-park', capacity: 12000 } });
      s.putEvent(ev('g', { kind: 'sports', source: 'dublin-sports', title: 'Dublin v Cork', start: now - 18e5, end: now + 54e5, place: 'Austin Stack Park', lat: 52.2738, lon: -9.6968, props: { venue: 'austin-stack-park' } }));
    });
    expect(o.some((x) => x.id === 'crowd:g' && x.certainty === 'observed')).toBe(true);
  });

  it('calls out a rare heavy near Dublin Airport while ignoring routine 737s', () => {
    const o = run((s) => {
      s.putEntity(v('a', { kind: 'aircraft', lat: 53.425, lon: -6.27, alt: 900, props: { type: 'A388', typeName: 'Airbus A380' } }));
      s.putEntity(v('b', { kind: 'aircraft', lat: 53.425, lon: -6.27, alt: 900, props: { type: 'B738', typeName: 'Boeing 737-800' } }));
    }).filter((x) => x.id.startsWith('rare:'));
    expect(o.length).toBe(1);
    expect(o[0].text).toMatch(/A380/);
  });

  it('provides a factual local telemetry fallback for Ask Dublin without Gemini keys', async () => {
    const prevKey = process.env.GEMINI_API_KEY, prevV = process.env.GOOGLE_GENAI_USE_VERTEXAI;
    delete process.env.GEMINI_API_KEY; delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
    try {
      const s = new Store();
      s.setEnv({ key: 'weather', value: { tempC: 12, text: 'Light rain', windMps: 6 }, t: now, source: 'weather-now', basis: 'observed' });
      s.setEnv({ key: 'tide', value: { levelM: 3.8, trend: 'rising', next: [{ type: 'H', t: now + 3600e3, m: 4.5 }] }, t: now, source: 'tide-dublin', basis: 'observed' });
      const res = await askDublin(s, 'Weather and Dublin Port tide right now?');
      expect(res.mode).toBe('fallback');
      expect(res.answer).toContain('12°C');
      expect(res.answer).toContain('Dublin Port tide');
      expect(res.places.some((p) => /Dublin Port/i.test(p.name))).toBe(true);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
      if (prevV !== undefined) process.env.GOOGLE_GENAI_USE_VERTEXAI = prevV;
    }
  });
});

describe('renderer portability', () => {
  const dir = ROOT + 'web/src/', src = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(dir + f, 'utf8')).join('\n');
  it('avoids shader features that Direct3D emulates slowly or inexactly', () => { expect(src).not.toMatch(/flat varying/); expect(src).not.toMatch(/exp2\(/); });
  it('keeps the default display mode free of extra passes', async () => {
    const { MODES } = await import('../web/src/engine/modes.ts');
    expect(MODES.default).toEqual({ id: 'default', edges: null, overlay: false, mono: false });
    for (const [id, m] of Object.entries(MODES)) {
      expect(m.id).toBe(id);
      if (m.edges) {
        for (const c of [...m.edges.line, ...m.edges.back]) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); }
        expect(m.edges.keep).toBeLessThan(1);
      }
    }
  });
  it('orders quality tiers sensibly', async () => {
    const { SETTINGS, TIERS } = await import('../web/src/engine/device.ts');
    for (let i = 1; i < TIERS.length; i++) {
      const a = SETTINGS[TIERS[i - 1]], b = SETTINGS[TIERS[i]];
      expect(b.maxPx).toBeGreaterThan(a.maxPx); expect(b.city).toBeGreaterThan(a.city); expect(b.budget).toBeGreaterThan(a.budget);
    }
    expect(SETTINGS.high.refl && SETTINGS.high.ao).toBe(true);
  });
});
