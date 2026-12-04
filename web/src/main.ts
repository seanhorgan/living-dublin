import './style.css';
import * as THREE from 'three';
import { Engine, SoftwareOnly } from './engine/engine.ts';
import { isPhone } from './engine/device.ts';
import { U } from './engine/env.ts';
import { applySky, phenology } from './engine/sky.ts';
import { Weather } from './engine/weather.ts';
import { Live } from './live/store.ts';
import { Fleet } from './live/fleet.ts';
import { World } from './live/world.ts';
import { layer, layerOfEntity } from './live/layers.ts';
import { App, type Poi } from './ui/app.ts';
import { Clock } from './ui/clock.ts';
import { Labels, type Place } from './ui/labels.ts';
import { toX, toZ } from '../../shared/geo.ts';
import { h, hourIn } from './ui/dom.ts';

const boot = document.querySelector('.boot') as HTMLElement, ink = boot.querySelector('.ink') as SVGPathElement;
const prog = (s: string, k: number) => { boot.querySelector('p')!.textContent = s; ink.style.strokeDashoffset = String(1 - Math.min(1, k)); };
prog('Laying out the streets of Dublin', 0.06);
/** Shown when the 3D scene cannot run here, with an option to retry anyway. */
function fallback(why: string, retry: boolean): never {
  const f = h('div', { class: 'fall' }, h('div', {}, h('h1', {}, 'Living Dublin'), h('p', {}, why), retry ? h('button', { onclick: () => { try { sessionStorage.setItem('lt.force', '1'); sessionStorage.removeItem('lt.lost'); } catch { /* ignore */ } location.reload(); } }, 'Try it anyway') : null));
  document.body.append(f); boot.remove(); (window as any).lt = { fallback: why }; throw new Error(why);
}
const sess = (k: string) => { try { return sessionStorage.getItem('lt.' + k); } catch { return null; } };
if (+(sess('lost') ?? 0) >= 2 && !sess('force')) fallback('This device ran out of graphics memory while drawing Dublin.', true);
const pref = (k: string, d: any) => { try { return JSON.parse(localStorage.getItem('lt.' + k) ?? 'null') ?? d; } catch { return d; } };
const canvas = document.getElementById('city') as HTMLCanvasElement;
let en!: Engine;
try { en = new Engine(canvas, !!sess('force')); } catch (e) { fallback(e instanceof SoftwareOnly ? 'This browser is drawing without a graphics card, so the live 3D map would crawl.' : 'Living Dublin needs WebGL 2, which this browser does not offer.', e instanceof SoftwareOnly); }
en.setQuality(sess('lost') ? 'mini' : pref('quality', 'auto')); en.post.dof = pref('dof', true) ? 1 : 0; U.uPlain.value = pref('plain', false) ? 1 : 0;
// First view: open on the city and the bay — the Liffey quays in the foreground, Dublin Bay, the North
// Bull and Howth to the right, the mountains behind. The bake covers 53.17-53.63N, -6.58..-5.95E, whose
// centre is ~5 km north of the GPO in the local metric frame (x east, z south).
const COUNTY = { x: -400, z: -1400 };
const OPENING = isPhone() ? { ...COUNTY, dist: 26000, az: 22, tilt: 32 } : { ...COUNTY, dist: 22000, az: 22, tilt: 36 };
const OPEN_FROM = { dist: OPENING.dist * 1.24, az: OPENING.az - 16, tilt: OPENING.tilt + 5 };
// Shareable camera in the URL hash
const hash = /^#([-\d.]+),([-\d.]+),([\d.]+),([-\d.]+),([\d.]+)/.exec(location.hash);
en.rig.snap(hash ? { x: +hash[1], z: +hash[2], dist: +hash[3], az: +hash[4], tilt: +hash[5] } : { ...OPENING, ...OPEN_FROM });
try { await en.city.init((s) => prog(s === 'terrain' ? 'Raising the Dublin Mountains and Dublin Bay' : s, 0.3)); } catch (e) { prog('The Dublin map tiles could not be loaded. Retrying shortly.', 0.06); setTimeout(() => location.reload(), 12000); throw e; }
prog('Connecting to live Dublin feeds', 0.5);
const live = new Live(), fleet = new Fleet(en), world = new World(en, live, fleet), weather = new Weather(en), labels = new Labels(en), clock = new Clock(live, fleet, world); world.time = () => clock.now();
document.body.insertBefore(labels.el, document.getElementById('ui')); labels.on = pref('labels', true);
// RainViewer radar drape (elevated to 1150 m to clear the Dublin Mountains and the city skyline)
const radar = () => { const on = layer('radar').on, r: any = live.get('radar'), m = weather.radar, u = r?.url, b = r?.bounds; m.visible = false; if (!on || !u || !b || u.includes('{')) return; const [w, s, e, n] = Array.isArray(b) ? b : [b.west, b.south, b.east, b.north]; new THREE.TextureLoader().load('/api/img?u=' + encodeURIComponent(u), (t) => { (m.material as THREE.ShaderMaterial).uniforms.t.value?.dispose?.(); (m.material as THREE.ShaderMaterial).uniforms.t.value = t; const x0 = toX(w), x1 = toX(e), z0 = toZ(n), z1 = toZ(s); m.position.set((x0 + x1) / 2, 1150, (z0 + z1) / 2); m.scale.set(x1 - x0, 1, z1 - z0); m.visible = layer('radar').on; }); };
// Local area outline
const hoodLine = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe9c98c, transparent: true, opacity: 0.9, depthTest: false })); hoodLine.renderOrder = 46; hoodLine.frustumCulled = false; hoodLine.visible = false; en.scene.add(hoodLine);
const drawHood = (r: [number, number][] | null) => { hoodLine.visible = !!r; if (!r) return; const P: number[] = []; for (let i = 0; i + 1 < r.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]) / 60)); for (let k = 0; k < n; k++) for (const f of [k / n, (k + 1) / n]) { const x = r[i][0] + (r[i + 1][0] - r[i][0]) * f, z = -(r[i][1] + (r[i + 1][1] - r[i][1]) * f); P.push(x, en.city.height(x, z) + 4, z); } } hoodLine.geometry.dispose(); hoodLine.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); };
const app = new App(en, live, fleet, world, clock, { radar, drawHood, plain: (v) => (U.uPlain.value = v ? 1 : 0) }); app.hoods = en.city.meta.hoods; app.labelsOn = () => labels.on; app.setLabels = (v) => { labels.on = v; try { localStorage.setItem('lt.labels', JSON.stringify(v)); } catch { /* ignore */ } };
fetch('/api/sources', { priority: 'low' }).then((r) => r.json()).then((l) => app.setNames(l)).catch(() => {});
fetch('/city/places.json?v=' + en.city.version, { priority: 'low' }).then((r) => r.json()).then((d) => {
  const L: Place[] = [];
  const K: Record<string, string> = { museum: 'Museum', attraction: 'Attraction', theatre: 'Theatre', library: 'Library', university: 'University', college: 'College', hospital: 'Hospital', stadium: 'Stadium', park: 'Park', station: 'Station', lighthouse: 'Lighthouse', peak: 'Mountain', bay: 'Bay', monument: 'Monument', memorial: 'Memorial', fort: 'Ringfort', castle: 'Castle', aerodrome: 'Airport', terminal: 'Airport terminal', place_of_worship: 'Church', hotel: 'Hotel', artwork: 'Public art', townhall: 'Council hall', courthouse: 'Courthouse', windmill: 'Windmill' };
  app.poi = d.poi.map((p: any): Poi => ({ n: p.n, k: K[p.k.split('=')[1]] ?? p.k.split('=')[1].replace(/_/g, ' ').replace(/^./, (c: string) => c.toUpperCase()), x: p.x, z: -p.y, w: p.w }));
  for (const p of d.places) app.poi.push({ n: p.n, k: p.k[0].toUpperCase() + p.k.slice(1), x: p.x, z: -p.y, w: p.k === 'city' || p.k === 'town' ? 2 : 1 });
  app.streets = d.streets.map((s: any) => [s[0], s[1], -s[2]]);
  for (const q of en.city.meta.hoods) L.push({ n: q.n, x: q.x, z: -q.y, rank: 20 - Math.min(9, q.a / 4e6), cls: 'hood', lo: 1.5, hi: 26, pad: 22 });
  const names = new Set(en.city.meta.hoods.map((q) => q.n));
  const MAJOR_TOWNS = /^(Howth|Malahide|Swords|Skerries|Balbriggan|Donabate|Portmarnock|Rush|Lusk|Clontarf|Raheny|Sutton|Drumcondra|Glasnevin|Finglas|Ballymun|Santry|Coolock|Artane|Cabra|Phibsborough|Smithfield|Inchicore|Ballyfermot|Crumlin|Drimnagh|Rathmines|Rathgar|Ranelagh|Terenure|Templeogue|Firhouse|Tallaght|Clondalkin|Lucan|Palmerstown|Blanchardstown|Castleknock|Mulhuddart|Ballsbridge|Donnybrook|Sandymount|Ringsend|Irishtown|Blackrock|Booterstown|Stillorgan|Dundrum|Sandyford|D\u00fan Laoghaire|Dalkey|Killiney|Shankill|Rathfarnham|Glencullen|Stepaside|Cabinteely|Clonskeagh|Churchtown)$/i;
  for (const p of d.places) {
    if (p.n === 'Dublin') L.push({ n: 'Dublin', x: p.x, z: -p.y, rank: 0, cls: 'city', lo: 6, hi: 400 });
    else if (p.k === 'city' || p.k === 'town' || MAJOR_TOWNS.test(p.n)) L.push({ n: p.n, x: p.x, z: -p.y, rank: p.k === 'town' ? 6 : 10, cls: 'town', lo: 2, hi: 95 });
    else if (p.k === 'island' || p.k === 'islet') L.push({ n: p.n, x: p.x, z: -p.y, rank: 26, cls: 'isl', lo: 0.8, hi: 16 });
    else if (!names.has(p.n) && ['suburb', 'neighbourhood', 'village', 'quarter', 'hamlet', 'square'].includes(p.k)) L.push({ n: p.n, x: p.x, z: -p.y, rank: p.k === 'village' ? 22 : 34, cls: 'sub', lo: 0.6, hi: p.k === 'village' ? 14 : 5 });
  }
  const WATERS: [string, number, number, number][] = [
    ['Dublin Bay', 53.330, -6.120, 90],
    ['River Liffey', 53.347, -6.320, 12],
    ['River Tolka', 53.368, -6.245, 10],
    ['River Dodder', 53.318, -6.255, 10],
    ['Grand Canal', 53.335, -6.285, 6],
    ['Royal Canal', 53.365, -6.310, 6],
    ['North Bull Island', 53.368, -6.140, 25],
    ['Killiney Bay', 53.255, -6.100, 40],
    ['Dublin Port', 53.345, -6.205, 30],
    ['Howth Sound', 53.390, -6.080, 35],
    ['Dublin Mountains', 53.242, -6.270, 62],
  ];
  for (const [n, lat, lon, hi] of WATERS) L.push({ n, x: toX(lon), z: toZ(lat), rank: 12, cls: n === 'Dublin Mountains' ? 'hood' : 'water', lo: 0.8, hi });
  const top = d.poi.filter((p: any) => p.w && /museum|attraction|stadium|university|library|monument|lighthouse|theatre|park|fort|castle|windmill|peak|aerodrome|college|hospital/.test(p.k)).sort((a: any, b: any) => b.a - a.a);
  const seen = new Set<string>(); let i = 0;
  for (const p of top) {
    if (seen.has(p.n) || p.n.length > 34) continue;
    seen.add(p.n);
    L.push({ n: p.n, x: p.x, z: -p.y, rank: 40 + i++ * 0.01, cls: 'mark', lo: 0, hi: p.a > 50000 ? 6 : p.a > 5000 ? 3.2 : 1.6, pad: 14 });
    if (i > 1200) break;
  }
  for (const s of d.streets) if (s[0].length < 26) L.push({ n: s[0], x: s[1], z: -s[2], rank: 70, cls: 'st', lo: 0, hi: 0.8 });
  labels.set(L);
}).catch(() => {});
live.onEntity.push((e) => { if (clock.isLive) fleet.set(e); }); live.onDrop.push((id) => { if (clock.isLive) fleet.drop(id); }); live.onEnv.push((k) => { if (k === 'radar') radar(); });
fleet.show = (t) => { const l = layerOfEntity(t.e); return !l || l.on || t.e.id === fleet.selected; };
live.start(); void fleet.load().catch(() => {});

// -------------------------------------------------------------- the world follows the data
const S = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cur = { snow: 0, wet: 0, cloud: 0.35, precip: 0, snowf: 0, vis: 16000 };
const PREV: Record<string, any> = { snow: { wx: 'snow', snowMmH: 3, precipMmH: 2, cloud: 0.72, visibilityM: 11000, snowDepthM: 0.12, tempC: -1, windMps: 5 }, rain: { wx: 'rain', precipMmH: 5, rainMmH: 5, cloud: 1, visibilityM: 8000, tempC: 10, windMps: 8 }, fog: { wx: 'fog', visibilityM: 700, cloud: 1, tempC: 8, windMps: 1.5 }, spring: { cloud: 0.25 }, summer: { cloud: 0.2 }, autumn: { cloud: 0.28 } };
let typical = 0.45; const TRAFFIC = [0.08, 0.05, 0.04, 0.04, 0.06, 0.16, 0.40, 0.72, 0.88, 0.68, 0.56, 0.58, 0.64, 0.64, 0.68, 0.78, 0.88, 0.92, 0.74, 0.54, 0.42, 0.34, 0.24, 0.14];
let skyT = 0; function sky(dt: number) {
  const w: any = { ...(clock.weather() ?? {}), ...(clock.preview ? PREV[clock.preview] : {}) }, f: any = clock.env('forecast'), t = clock.lightTime(), k = 1 - Math.exp(-dt * 1.2);
  const ph = phenology(t), recent = (f?.historyDays ?? []).slice(-5).reduce((s: number, d: any) => s + (d.snowMm ?? d.snow ?? 0), 0);
  const depth = w.snowDepthM ?? 0, snowing = (w.snowMmH ?? 0) > 0 || w.wx === 'snow';
  const snow = clock.preview && clock.preview !== 'snow' ? 0 : Math.max(S(0.0, 0.07, depth), snowing && (w.tempC ?? 5) < 1 ? 0.35 : 0, depth > 0 ? Math.min(0.5, recent / 80) : 0);
  const pr = w.precipMmH ?? 0, wet = snowing ? 0.25 : Math.min(1, pr > 0 ? 0.55 + pr * 0.15 : w.wx === 'rain' || w.wx === 'thunder' ? 0.5 : 0);
  cur.snow += (snow - cur.snow) * k; cur.wet += (wet - cur.wet) * (wet > cur.wet ? k : k * 0.15); cur.cloud += ((w.cloud ?? 0.35) - cur.cloud) * k; cur.vis += ((w.visibilityM ?? 16000) - cur.vis) * k;
  const season = clock.preview === 'spring' ? { leaf: 0.75, autumn: 0, spring: 1, grass: 0.95 } : clock.preview === 'summer' ? { leaf: 1, autumn: 0, spring: 0, grass: 1 } : clock.preview === 'autumn' ? { leaf: 0.9, autumn: 1, spring: 0, grass: 0.85 } : clock.preview === 'snow' ? { leaf: 0, autumn: 1, spring: 0, grass: 0.35 } : ph;
  const s = applySky(t, { ...w, cloud: cur.cloud, visibilityM: cur.vis }, { ...season, snow: cur.snow, wet: cur.wet });
  en.night = s.night; en.soft = 1 - S(-1, 9, s.alt); en.exposure = 1.16 + 0.55 * (1 - S(2, 30, s.alt)) + 0.2 * S(0, -10, s.alt) + 0.3 * S(-6, 1, s.alt) * (1 - S(6, 18, s.alt));
  U.uHour.value = hourIn(t); weather.rain = snowing ? 0 : Math.min(1, pr > 0 ? 0.25 + pr * 0.11 : w.wx === 'rain' || w.wx === 'thunder' ? 0.22 : 0);
  weather.snow = snowing ? Math.min(1, 0.25 + (w.snowMmH ?? 0.5) * 0.2) : 0;
  const lt: any = clock.env('lightning'); weather.lightning = clock.preview ? 0 : w.wx === 'thunder' || lt?.active ? 1 : 0;
  const tide: any = clock.env('tide'); U.uTide.value += ((tide?.levelMsl ?? 0) - U.uTide.value) * k;
  const sea: any = clock.env('sea'); if (sea?.waveM != null && !clock.preview) U.uWave.value = Math.min(1, U.uWave.value * 0.5 + sea.waveM * 0.2);
  const hr = hourIn(clock.now()), i = Math.floor(hr), base = TRAFFIC[i % 24] + (TRAFFIC[(i + 1) % 24] - TRAFFIC[i % 24]) * (hr - i), dow = new Date(clock.now()).getDay();
  typical += (base * (dow === 0 || dow === 6 ? 0.78 : 1) - typical) * k;
  let obs = 0, n = 0; for (const e of live.entities.values()) if (e.kind === 'roadsegment' && typeof e.props.ratio === 'number') { obs += e.props.ratio as number; n++; }
  U.uTraffic.value = n > 2 ? typical * 0.5 + (1.15 - obs / n) * 0.6 : typical; U.uTrafficOn.value = layer('traffic').on ? 1 : 0;
  U.uXray.value += (fleet.xray - U.uXray.value) * (1 - Math.exp(-dt * 4)); weather.update(dt, w);
}
en.onFrame.push((dt, now) => {
  clock.tick(dt); sky(dt); fleet.update(now, dt, live.skew); world.update(dt); labels.update(); app.tick(now);
  if ((en.city.loadedOnce || (now > 6500 && en.city.stats().tiles >= 35)) && !boot.classList.contains('out')) {
    boot.classList.add('out'); setTimeout(() => boot.remove(), 1400);
    if (!hash) en.rig.flyTo(OPENING, 7);
    setTimeout(() => app.welcome(), hash ? 2500 : 5200);
  } else if (!boot.classList.contains('out')) prog(live.connected ? 'Shaping Dublin & Dublin' : 'Connecting to live Dublin feeds', 0.5 + 0.5 * Math.min(1, en.city.stats().tiles / 60));
  if (now - skyT > 1500) {
    skyT = now; const p = en.rig.goal, n = `#${p.x.toFixed(0)},${p.z.toFixed(0)},${p.dist.toFixed(0)},${(((p.az % 360) + 360) % 360).toFixed(0)},${p.tilt.toFixed(0)}`;
    if (n !== location.hash && !app.ambient && boot.classList.contains('out')) history.replaceState(null, '', n);
  }
});
setTimeout(() => { if (!boot.classList.contains('out')) { boot.classList.add('out'); setTimeout(() => boot.remove(), 1400); } }, 15000);

// -------------------------------------------------------------- pointing at things
const at = (e: PointerEvent | MouseEvent) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; }; let hov = 0;
canvas.addEventListener('pointermove', (e) => { if (e.buttons || performance.now() - hov < 40) return; hov = performance.now(); const [x, y] = at(e), m = world.pick(x, y), t = m ? null : fleet.pick(x, y, en.rig.cam, canvas.clientWidth, canvas.clientHeight); world.hover = m?.id ?? null; fleet.hover = t?.e.id ?? null; canvas.classList.toggle('hit', !!(m || t)); canvas.title = m ? (m.ev?.title ?? m.e?.label ?? '') : t ? t.e.label : ''; });
canvas.addEventListener('click', (e) => { if (en.rig.wasDrag) return; const [x, y] = at(e), m = world.pick(x, y); if (m) { app.select({ t: m.ev ? 'event' : 'entity', id: m.id }); return; } const t = fleet.pick(x, y, en.rig.cam, canvas.clientWidth, canvas.clientHeight); if (t) { app.select({ t: 'entity', id: t.e.id }); return; } const b = en.mpp < 5 ? en.city.pick(en.rig.ray(e.clientX, e.clientY)) : null; if (b) app.select({ t: 'building', id: b.id, name: b.name, x: b.x, z: b.z, top: b.top, base: b.base }); else app.select(null); });
canvas.addEventListener('dblclick', (e) => { const p = en.city.ground(en.rig.ray(e.clientX, e.clientY)); const [x, y] = at(e), t = fleet.pick(x, y, en.rig.cam, canvas.clientWidth, canvas.clientHeight); if (t) { app.select({ t: 'entity', id: t.e.id }); app.follow(); } else if (p) en.rig.flyTo({ x: p.x, z: p.z, dist: Math.max(400, en.rig.goal.dist * 0.5) }); });
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); try { sessionStorage.setItem('lt.lost', String(+(sess('lost') ?? 0) + 1)); sessionStorage.removeItem('lt.force'); } catch { /* ignore */ } setTimeout(() => location.reload(), 1200); });
en.start(); (window as any).lt = (window as any).lb = { e: en, U, live, fleet, world, app, clock, labels, weather };
