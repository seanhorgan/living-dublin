import type { CityEvent, Entity, EntityKind, EventKind } from '../../../shared/model.ts';

/** What can be switched on and off. Anything not listed here still exists in search and the feed. */
export interface Layer { id: string; name: string; group: 'Moving' | 'Bay & sky' | 'Roads' | 'Town life' | 'Nature' | 'World'; on: boolean; kinds?: EntityKind[]; events?: EventKind[]; icon: string; color: string; /** hide glyphs beyond this metres/pixel */ far: number; note?: string; sources?: RegExp; notSources?: RegExp }
export const LAYERS: Layer[] = [
  { id: 'commuter', name: 'Irish Rail', group: 'Moving', on: true, kinds: ['commuter', 'amtrak', 'subway', 'lightrail'], icon: 'train', color: '#00843d', far: 99 },
  { id: 'bus', name: 'Bus Éireann & Local Link', group: 'Moving', on: true, kinds: ['bus', 'silverline', 'shuttle'], icon: 'bus', color: '#d9272e', far: 99 },
  { id: 'air', name: 'Aircraft & Dublin Airport', group: 'Moving', on: true, kinds: ['aircraft', 'helicopter'], icon: 'plane', color: '#7d9db5', far: 99 },
  { id: 'sea', name: 'Vessels & Dublin Port ferries', group: 'Moving', on: true, kinds: ['ferry', 'vessel'], icon: 'boat', color: '#2f86a6', far: 99 },
  { id: 'traffic', name: 'Ambient road traffic', group: 'Moving', on: true, icon: 'car', color: '#8d8a86', far: 99, note: 'simulated' },
  { id: 'stations', name: 'Rail stations', group: 'Moving', on: true, kinds: ['station'], icon: 'T', color: '#00843d', far: 24 },
  { id: 'transitalerts', name: 'Transit alerts', group: 'Moving', on: true, events: ['transit-alert', 'elevator-outage'], icon: 'alert', color: '#d98a2b', far: 12 },
  { id: 'buoys', name: 'Tides, OPW rivers & buoys', group: 'Bay & sky', on: true, kinds: ['buoy', 'gauge'], icon: 'wave', color: '#3f8fa8', far: 26 },
  { id: 'marine', name: 'Marine notices', group: 'Bay & sky', on: true, events: ['marine', 'port-call', 'bridge'], icon: 'anchor', color: '#4d6f8f', far: 14 },
  { id: 'sky', name: 'Sky, ISS & aurora', group: 'Bay & sky', on: true, events: ['astronomy', 'satellite-pass', 'launch'], icon: 'star', color: '#8f86c9', far: 99 },
  { id: 'weatheralerts', name: 'Met Éireann warnings & floods', group: 'Bay & sky', on: true, events: ['weather-alert', 'flood', 'lightning', 'emergency-alert'], icon: 'alert', color: '#c9574d', far: 99 },
  { id: 'radar', name: 'Precipitation radar', group: 'Bay & sky', on: false, icon: 'cloud', color: '#5b93c9', far: 99 },
  { id: 'roads', name: 'Traffic & road notices', group: 'Roads', on: true, events: ['traffic', 'road-closure', 'snow-emergency', 'flight-delay', 'construction', 'public-works'], icon: 'cone', color: '#d9772b', far: 12 },
  { id: 'speed', name: 'Dublin road corridors', group: 'Roads', on: true, kinds: ['roadsegment', 'sign'], icon: 'car', color: '#9a9a4d', far: 99 },
  { id: 'ev', name: 'EV charging stations', group: 'Roads', on: false, kinds: ['ev', 'parking'], events: ['parking', 'street-cleaning'], icon: 'bolt', color: '#4a9a6a', far: 10 },
  { id: 'sports', name: 'GAA, League of Ireland & sport', group: 'Town life', on: true, events: ['sports'], icon: 'ball', color: '#00843d', far: 22 },
  { id: 'stage', name: 'Theatres, gigs & festivals', group: 'Town life', on: true, events: ['concert', 'theater', 'film', 'fireworks', 'parade', 'festival', 'museum', 'lecture', 'university'], icon: 'note', color: '#b0568f', far: 14 },
  { id: 'community', name: 'Local news & council', group: 'Town life', on: true, events: ['community', 'market', 'demonstration', 'news', 'public-meeting'], icon: 'flag', color: '#5f9a7a', far: 10, notSources: /osm/ },
  { id: 'venues', name: 'Dublin landmarks & venues', group: 'Town life', on: true, kinds: ['venue', 'art'], icon: 'venue', color: '#8a6f5a', far: 12 },
  { id: 'dev', name: 'Dublin planning applications', group: 'Town life', on: true, events: ['development', 'permit', 'business'], icon: 'crane', color: '#b8864d', far: 8 },
  { id: 'outages', name: 'Outages & infrastructure', group: 'Town life', on: true, events: ['power-outage', 'water-main', 'internet-outage'], icon: 'bolt', color: '#d98a2b', far: 18 },
  { id: 'wildlife', name: 'Dublin wildlife sightings', group: 'Nature', on: true, kinds: ['wildlife'], events: ['wildlife'], icon: 'bird', color: '#5f8f4d', far: 16 },
  { id: 'air-sensors', name: 'Air, beaches & seismic', group: 'Nature', on: false, kinds: ['sensor'], events: ['water-quality', 'air-quality', 'earthquake'], icon: 'sensor', color: '#5f9a9a', far: 28 },
  { id: 'infra', name: 'Internet, radio & OSM', group: 'World', on: false, kinds: ['radio', 'satellite', 'place', 'other', 'camera', 'bikeshare'], events: ['other', '311', 'crash', 'crime-report', 'fire-report'], icon: 'sensor', color: '#7a6fb0', far: 24, sources: /./ },
];
const eMap = new Map<string, Layer[]>(), vMap = new Map<string, Layer[]>();
for (const l of LAYERS) { for (const k of l.kinds ?? []) eMap.set(k, [...(eMap.get(k) ?? []), l]); for (const k of l.events ?? []) vMap.set(k, [...(vMap.get(k) ?? []), l]); }
const choose = (ls: Layer[] | undefined, src: string) => ls?.find((l) => (!l.sources || l.sources.test(src)) && (!l.notSources || !l.notSources.test(src)));
export const layerOfEntity = (e: Entity) => choose(eMap.get(e.kind), e.source);
export const layerOfEvent = (e: CityEvent) => choose(vMap.get(e.kind), e.source);
const KEY = 'lt.layers';
try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); for (const l of LAYERS) if (l.id in s) l.on = !!s[l.id]; } catch { /* private mode */ }
export const layer = (id: string) => LAYERS.find((l) => l.id === id)!;
export const saveLayers = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(LAYERS.map((l) => [l.id, l.on])))); } catch { /* ignore */ } };
