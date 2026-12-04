import { GoogleGenAI, Type } from '@google/genai';
import type { Observation } from '../../../shared/model.ts';
import type { Db } from '../core/db.ts';
import type { Store } from '../core/store.ts';
import { VENUES } from '../adapters/culture/_venues.ts';

export interface GeminiStatus {
  enabled: boolean;
  mode: 'vertex' | 'api-key' | 'disabled';
  model: string;
  models: string[];
  lastBriefingAt: number | null;
  lastError: string | null;
}

export interface AskPlace {
  name: string;
  lat: number;
  lon: number;
}

export interface AskResult {
  answer: string;
  model: string;
  mode: 'vertex' | 'api-key' | 'fallback';
  grounded: boolean;
  sources: string[];
  webSources: { title: string; url: string }[];
  places: AskPlace[];
  t: number;
}

const KNOWN_PLACES: AskPlace[] = [
  { name: 'Dublin City Centre', lat: 53.3498, lon: -6.2603 },
  { name: 'Dublin Bay', lat: 53.330, lon: -6.120 },
  { name: 'Dublin Mountains', lat: 53.245, lon: -6.245 },
  { name: 'Howth Head', lat: 53.3729, lon: -6.056 },
  { name: 'Malahide', lat: 53.444, lon: -6.164 },
  { name: 'Swords', lat: 53.458, lon: -6.220 },
  { name: 'Clontarf & Bull Island', lat: 53.366, lon: -6.150 },
  { name: 'Dun Laoghaire', lat: 53.293, lon: -6.134 },
  { name: 'Tallaght', lat: 53.284, lon: -6.374 },
  { name: 'Blanchardstown', lat: 53.387, lon: -6.376 },
  { name: 'Dublin Airport', lat: 53.4213, lon: -6.2701 },
  { name: 'Phoenix Park', lat: 53.359, lon: -6.320 },
  { name: 'Croke Park', lat: 53.3607, lon: -6.2514 },
  { name: 'Aviva Stadium', lat: 53.3352, lon: -6.2284 },
];

const DEFAULT_MODEL = 'gemini-3.8-flash';
/** Tried in order when the primary model is unavailable (retired, or not served in this region). */
const DEFAULT_MODEL_FALLBACKS = 'gemini-3.5-flash,gemini-3.5-flash-lite';

/**
 * Ordered model candidates for every Gemini call: `GEMINI_MODEL` first, then
 * `GEMINI_MODEL_FALLBACKS` (comma-separated). Google retires model IDs on a schedule
 * (`gemini-2.5-flash` went away on 20 Oct 2026) and availability differs by region, so a
 * single hard-coded ID turns a routine retirement into a dead feature.
 */
export function modelChain(env: NodeJS.ProcessEnv = process.env): string[] {
  const primary = (env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const extra = (env.GEMINI_MODEL_FALLBACKS ?? DEFAULT_MODEL_FALLBACKS)
    .split(',').map((s) => s.trim()).filter(Boolean);
  return [...new Set([primary, ...extra].filter(Boolean))];
}

/** True when the error means "this model ID is not available to us", i.e. try the next one. */
export function isModelUnavailable(e: unknown): boolean {
  const msg = String((e as any)?.message ?? e);
  return /NOT_FOUND|Publisher model|not found or your project does not have access|^\D*404\D/i.test(msg);
}

function getConfig(): { mode: 'vertex' | 'api-key' | 'disabled'; models: string[] } {
  const models = modelChain();
  const useVertex = /^(1|true|yes)$/i.test(process.env.GOOGLE_GENAI_USE_VERTEXAI ?? '');
  if (useVertex && process.env.GOOGLE_CLOUD_PROJECT) return { mode: 'vertex', models };
  if (process.env.GEMINI_API_KEY) return { mode: 'api-key', models };
  return { mode: 'disabled', models };
}

let cachedClient: { key: string; ai: GoogleGenAI } | null = null;
function getClient(): { ai: GoogleGenAI; mode: 'vertex' | 'api-key'; models: string[] } | null {
  const cfg = getConfig();
  if (cfg.mode === 'disabled') return null;
  const sig = cfg.mode === 'vertex'
    ? `v:${process.env.GOOGLE_CLOUD_PROJECT}:${process.env.GOOGLE_CLOUD_LOCATION || 'europe-west1'}`
    : `k:${process.env.GEMINI_API_KEY?.slice(0, 8)}`;
  if (!cachedClient || cachedClient.key !== sig) {
    const ai = cfg.mode === 'vertex'
      ? new GoogleGenAI({
        vertexai: true,
        project: process.env.GOOGLE_CLOUD_PROJECT!,
        location: process.env.GOOGLE_CLOUD_LOCATION || 'europe-west1',
      })
      : new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    cachedClient = { key: sig, ai };
  }
  return { ai: cachedClient.ai, mode: cfg.mode, models: cfg.models };
}

const ieTime = (t: number) =>
  new Date(t).toLocaleTimeString('en-IE', { timeZone: 'Europe/Dublin', hour: '2-digit', minute: '2-digit', hour12: false });

/** Compact, strictly factual summary of current Living Dublin telemetry for Gemini prompts. */
export function buildTelemetryContext(store: Store) {
  const now = Date.now();
  const usedSources = new Set<string>();
  const env = <T = any>(k: string): T | undefined => {
    const r = store.envs.get(k);
    if (r) usedSources.add(r.source);
    return r?.value as T | undefined;
  };

  const w = env('weather');
  const f = env('forecast');
  const n = env('normals');
  const air = env('air');
  const uv = env('uv');
  const tide = env('tide');
  const sea = env('sea');
  const rivers = env('rivers');
  const aurora = env('aurora');
  const runways = env('runways');

  const entities = [...store.entities.values()];
  const events = [...store.events.values()];
  const trains = entities.filter((e) => e.source === 'irishrail-trains' || e.source === 'tfi-vehicles').slice(0, 8);
  const aircraft = entities.filter((e) => e.kind === 'aircraft' || e.kind === 'helicopter').slice(0, 12);
  const vessels = entities.filter((e) => e.kind === 'vessel' || e.kind === 'ferry').slice(0, 10);
  const buoys = entities.filter((e) => e.kind === 'buoy').slice(0, 6);
  const corridors = entities.filter((e) => e.kind === 'roadsegment').slice(0, 8);
  const evChargers = entities.filter((e) => e.kind === 'ev').length;

  for (const e of [...trains, ...aircraft, ...vessels, ...buoys, ...corridors]) usedSources.add(e.source);

  const warnings = events.filter((e) => e.kind === 'weather-alert' && (!e.end || e.end > now)).slice(0, 6);
  const sportsCulture = events.filter((e) => ['sports', 'concert', 'theater', 'festival'].includes(e.kind)).sort((a, b) => b.t - a.t).slice(0, 8);
  const news = events.filter((e) => e.kind === 'news' || e.kind === 'public-works').sort((a, b) => b.t - a.t).slice(0, 8);
  const planning = events.filter((e) => e.kind === 'development' || e.kind === 'permit').sort((a, b) => b.t - a.t).slice(0, 6);
  const wildlife = events.filter((e) => e.kind === 'wildlife').sort((a, b) => b.t - a.t).slice(0, 5);
  const passes = events.filter((e) => e.kind === 'satellite-pass' && (!e.end || e.end > now)).slice(0, 3);
  for (const e of [...warnings, ...sportsCulture, ...news, ...planning, ...wildlife, ...passes]) usedSources.add(e.source);

  const okSources = [...store.health.values()].filter((h) => h.state === 'ok').length;

  const snapshot = {
    localTimeDublin: new Date(now).toLocaleString('en-IE', { timeZone: 'Europe/Dublin', dateStyle: 'medium', timeStyle: 'short' }),
    activeSourcesOk: okSources,
    weather: w ? {
      tempC: w.tempC, feelsC: w.feelsC, condition: w.text || w.wx,
      windKmh: w.windMps != null ? Math.round(w.windMps * 3.6) : undefined,
      gustKmh: w.gustMps != null ? Math.round(w.gustMps * 3.6) : undefined,
      windDirDeg: w.windDir, humidityPct: w.humidity, pressureHpa: w.pressureHpa,
      rainMmH: w.precipMmH, cloudPct: w.cloud != null ? Math.round(w.cloud * 100) : undefined,
      sources: w.sources,
    } : null,
    next6hForecast: Array.isArray(f?.hourly) ? f.hourly.slice(0, 6).map((h: any) => ({
      at: ieTime(h.t), tempC: h.tempC, wx: h.wx, popPct: h.pop != null ? Math.round(h.pop * 100) : undefined,
      windKmh: h.windMps != null ? Math.round(h.windMps * 3.6) : undefined,
    })) : [],
    seasonalAverageDublin: n ? { highC: n.highC, lowC: n.lowC } : null,
    airQuality: air ? { europeanAqi: air.aqi, category: air.category, pm25: air.pm25, uv: uv?.uv } : null,
    metWarnings: warnings.map((e) => ({ title: e.title, severity: e.severity, detail: e.detail?.slice(0, 140) })),
    portTide: tide ? {
      levelLatM: tide.levelM, levelOdMalinM: tide.levelMsl, predictedLatM: tide.predictedM, surgeM: tide.surgeM,
      trend: tide.trend, waterTempC: tide.waterTempC,
      nextTurns: (tide.next ?? []).slice(0, 3).map((x: any) => ({ type: x.type === 'H' ? 'High' : 'Low', at: ieTime(x.t), latM: x.m })),
    } : null,
    dublinBaySea: sea ? { waveHeightM: sea.waveM, wavePeriodS: sea.wavePeriodS, seaTempC: sea.waterTempC, station: sea.station } : null,
    opwDublinRivers: Array.isArray(rivers?.gauges) ? rivers.gauges.slice(0, 12).map((g: any) => ({ name: g.name, stageM: g.stageM, odM: g.odM })) : [],
    atlanticBuoys: buoys.map((b) => ({ name: b.label, readings: b.props.readings })),
    dublinAirportAndSky: {
      runways: runways ? { arrivals: runways.arrivals, departures: runways.departures } : null,
      aircraftCount: aircraft.length,
      aircraft: aircraft.slice(0, 8).map((a) => ({ label: a.label, type: a.props.typeName || a.props.type, altM: a.alt != null ? Math.round(a.alt) : undefined, speedKt: a.speed != null ? Math.round(a.speed / 0.514444) : undefined })),
      auroraKp: aurora?.kp,
      upcomingPasses: passes.map((p) => p.title),
    },
    railAndTransit: trains.map((t) => ({ label: t.label, status: t.props.status, to: t.props.to, stop: t.props.stop })),
    vessels: vessels.map((v) => ({ label: v.label, class: v.props.class, speedKt: v.speed != null ? +(v.speed / 0.514444).toFixed(1) : undefined, status: v.props.status })),
    roadCorridors: corridors.map((r) => ({ name: r.label, detail: r.props.detail, ratio: r.props.ratio })),
    evChargersInDublin: evChargers,
    sportsAndArts: sportsCulture.map((e) => ({ kind: e.kind, title: e.title, place: e.place, start: e.start ? ieTime(e.start) : undefined })),
    localNews: news.map((e) => ({ source: e.source, title: e.title, place: e.place })),
    recentPlanning: planning.map((e) => ({ title: e.title, place: e.place })),
    recentWildlife: wildlife.map((e) => ({ title: e.title, place: e.place })),
    activeObservations: [...store.observations.values()].filter((o) => !o.id.startsWith('gemini:')).slice(0, 6).map((o) => o.text),
  };

  return { snapshot, sources: [...usedSources] };
}

function extractPlaces(text: string): AskPlace[] {
  const low = text.toLowerCase();
  const out: AskPlace[] = [];
  const seen = new Set<string>();
  const aliases: [string, AskPlace][] = [
    ['howth', { name: 'Howth Head', lat: 53.3729, lon: -6.056 }],
    ['malahide', { name: 'Malahide Castle', lat: 53.444, lon: -6.164 }],
    ['swords', { name: 'Swords Castle', lat: 53.458, lon: -6.220 }],
    ['skerries', { name: 'Skerries Mills & Harbour', lat: 53.582, lon: -6.108 }],
    ['balbriggan', { name: 'Balbriggan Harbour', lat: 53.610, lon: -6.183 }],
    ['portmarnock', { name: 'Portmarnock, Velvet Strand', lat: 53.415, lon: -6.130 }],
    ['clontarf', { name: 'Clontarf & Bull Island', lat: 53.366, lon: -6.150 }],
    ['bull island', { name: 'North Bull Island', lat: 53.370, lon: -6.150 }],
    ['dollymount', { name: 'Dollymount Strand', lat: 53.365, lon: -6.150 }],
    ['croke park', { name: 'Croke Park', lat: 53.3607, lon: -6.2514 }],
    ['aviva', { name: 'Aviva Stadium', lat: 53.3352, lon: -6.2284 }],
    ['lansdowne', { name: 'Aviva Stadium', lat: 53.3352, lon: -6.2284 }],
    ['shelbourne park', { name: 'Shelbourne Park', lat: 53.3360, lon: -6.2253 }],
    ['tallaght', { name: 'Tallaght Stadium', lat: 53.2836, lon: -6.3735 }],
    ['phoenix park', { name: 'Phoenix Park', lat: 53.359, lon: -6.320 }],
    ['trinity', { name: 'Trinity College Dublin', lat: 53.3438, lon: -6.2546 }],
    ['guinness', { name: 'Guinness Storehouse', lat: 53.3419, lon: -6.2867 }],
    ['dublin castle', { name: 'Dublin Castle', lat: 53.3429, lon: -6.2673 }],
    ['dublin airport', { name: 'Dublin Airport (EIDW)', lat: 53.4213, lon: -6.2701 }],
    ['dun laoghaire', { name: 'Dun Laoghaire Harbour', lat: 53.293, lon: -6.134 }],
    ['dalkey', { name: 'Dalkey Castle', lat: 53.2775, lon: -6.104 }],
    ['killiney', { name: 'Killiney Hill', lat: 53.266, lon: -6.111 }],
    ['blackrock', { name: 'Blackrock Park', lat: 53.300, lon: -6.178 }],
    ['dundrum', { name: 'Dundrum', lat: 53.290, lon: -6.245 }],
    ['clondalkin', { name: 'Clondalkin', lat: 53.323, lon: -6.394 }],
    ['lucan', { name: 'Lucan', lat: 53.357, lon: -6.449 }],
    ['blanchardstown', { name: 'Blanchardstown', lat: 53.387, lon: -6.376 }],
    ['finglas', { name: 'Finglas', lat: 53.390, lon: -6.300 }],
    ['glasnevin', { name: 'Glasnevin Cemetery', lat: 53.372, lon: -6.279 }],
    ['drumcondra', { name: 'Drumcondra', lat: 53.365, lon: -6.253 }],
    ['rathmines', { name: 'Rathmines', lat: 53.320, lon: -6.265 }],
    ['dublin mountains', { name: 'Dublin Mountains', lat: 53.245, lon: -6.245 }],
    ['dublin port', { name: 'Dublin Port', lat: 53.3457, lon: -6.2217 }],
    ['dublin bay', { name: 'Dublin Bay', lat: 53.330, lon: -6.120 }],
  ];

  for (const [needle, place] of aliases) {
    if (low.includes(needle) && !seen.has(place.name)) {
      seen.add(place.name);
      out.push(place);
      if (out.length >= 4) break;
    }
  }
  return out;
}

/** Local zero-key fallback answering common questions directly from the live telemetry store. */
function localFallbackAnswer(store: Store, question: string, note?: string): AskResult {
  const { snapshot, sources } = buildTelemetryContext(store);
  const q = question.toLowerCase();
  const lines: string[] = [];

  const wantWx = /weather|rain|wind|temp|walk|beach|banna|cold|warm|coat|forecast|storm|warning/.test(q);
  const wantTide = /tide|fenit|sea|wave|surf|swim|harbour|harbor|bay|river|flood|water|lee/.test(q);
  const wantMove = /train|rail|bus|flight|plane|airport|fly|ship|boat|vessel|ferry|traffic|road|drive/.test(q);
  const wantNews = /news|happen|event|match|gaa|dublin fc|siamsa|theatre|theater|plan|town|tonight|today/.test(q);
  const all = !wantWx && !wantTide && !wantMove && !wantNews;

  if ((wantWx || all) && snapshot.weather) {
    const w = snapshot.weather;
    const parts = [
      w.tempC != null ? `${w.tempC}°C` : '',
      w.condition ? String(w.condition) : '',
      w.windKmh != null ? `wind ${w.windKmh} km/h` : '',
      w.gustKmh != null ? `gusts ${w.gustKmh} km/h` : '',
      w.rainMmH ? `rain ${w.rainMmH} mm/h` : '',
    ].filter(Boolean);
    lines.push(`Weather in Dublin: ${parts.join(', ')}.`);
    if (snapshot.metWarnings.length) lines.push(`Active Met Éireann warning: ${snapshot.metWarnings[0].title}.`);
  }
  if ((wantTide || all) && snapshot.portTide) {
    const t = snapshot.portTide;
    const nxt = t.nextTurns[0];
    lines.push(`Dublin Port tide: ${t.levelLatM} m LAT (${t.trend})${nxt ? `, next ${nxt.type.toLowerCase()} tide at ${nxt.at} (${nxt.latM} m)` : ''}${snapshot.dublinBaySea?.waveHeightM != null ? `, Dublin Bay swell ${snapshot.dublinBaySea.waveHeightM} m` : ''}.`);
  }
  if (wantMove || all) {
    if (snapshot.railAndTransit.length) {
      lines.push(`Irish Rail: ${snapshot.railAndTransit.map((t) => `${t.label} (${t.status})`).join('; ')}.`);
    } else if (wantMove) {
      lines.push('Irish Rail: no trains currently reporting inside the Dublin corridor.');
    }
    if (snapshot.dublinAirportAndSky.aircraftCount) {
      lines.push(`Airspace: ${snapshot.dublinAirportAndSky.aircraftCount} aircraft tracked over Dublin (${snapshot.dublinAirportAndSky.aircraft.slice(0, 3).map((a) => a.label).join(', ')}).`);
    }
    if (snapshot.vessels.length) {
      lines.push(`Marine: ${snapshot.vessels.length} vessels tracked (${snapshot.vessels.slice(0, 3).map((v) => v.label).join(', ')}).`);
    }
  }
  if (wantNews || all) {
    if (snapshot.sportsAndArts.length) {
      lines.push(`Sport & arts: ${snapshot.sportsAndArts.slice(0, 2).map((e) => e.title).join(' | ')}.`);
    }
    if (snapshot.localNews.length) {
      lines.push(`Local headlines: ${snapshot.localNews.slice(0, 2).map((e) => e.title).join(' | ')}.`);
    }
  }
  if (!lines.length) {
    lines.push(`Living Dublin is currently tracking ${snapshot.activeSourcesOk} live Dublin sources. Live feeds are still warming up, so try again in a few seconds.`);
  }
  lines.push(note ?? 'Set GEMINI_API_KEY (or GOOGLE_GENAI_USE_VERTEXAI=true with GOOGLE_CLOUD_PROJECT) in .env to enable Gemini synthesis and Google Search grounding.');

  const answer = lines.join('\n\n');
  return {
    answer, model: 'live-telemetry-summary', mode: 'fallback', grounded: false,
    sources: sources.slice(0, 8), webSources: [], places: extractPlaces(answer + ' ' + question), t: Date.now(),
  };
}

/** Interactive "Ask Dublin" grounded on live store telemetry (with optional Google Search grounding). */
type GeminiClient = { ai: GoogleGenAI; mode: 'vertex' | 'api-key'; models: string[] };

/** Last model in the chain that actually answered, so steady-state calls go straight to it. */
let lastGoodModel: string | null = null;

/**
 * Call Gemini with the configured model chain and return the first model that answers.
 * A retired or region-unavailable model (404 / "Publisher model ... not found") is skipped in
 * favour of the next candidate; returns null when every candidate is unavailable.
 */
async function generateWithChain(
  client: GeminiClient, contents: string, config: any,
): Promise<{ resp: any; model: string } | null> {
  const order = lastGoodModel && client.models.includes(lastGoodModel)
    ? [lastGoodModel, ...client.models.filter((m) => m !== lastGoodModel)]
    : client.models;
  for (const model of order) {
    try {
      const resp = await client.ai.models.generateContent({ model, contents, config });
      lastGoodModel = model;
      return { resp, model };
    } catch (e) {
      if (!isModelUnavailable(e)) throw e;
      console.error('gemini: model unavailable, trying next:', model, String((e as any)?.message ?? e).slice(0, 140));
    }
  }
  console.error('gemini-intel: no candidate model is available:', order.join(', '));
  return null;
}

export async function askDublin(store: Store, question: string, opts: { search?: boolean } = {}): Promise<AskResult> {
  const cleanQ = question.trim().slice(0, 400);
  const client = getClient();
  if (!client) return localFallbackAnswer(store, cleanQ);

  const { snapshot, sources } = buildTelemetryContext(store);
  const systemInstruction = [
    'You are Living Dublin, a grounded local assistant for County Dublin, Ireland.',
    'Answer concisely in plain, warm, factual English using metric units (Celsius, km/h, metres; knots/feet only for aviation or vessels).',
    'Never invent live measurements, train times, flights, or events that are not in the LIVE TELEMETRY JSON (unless retrieved via Google Search grounding when enabled).',
    'If a feed is quiet or missing, say so plainly. Mention relevant local places by name (such as Dublin Port, the Bull Island, Howth Head, Croke Park, the Aviva, Shelbourne Park, Dublin Airport, Dun Laoghaire) so the user can fly the 3D map there.',
    'Do not use markdown headings or bullet walls; keep answers to 2 to 4 crisp sentences.',
  ].join(' ');

  const prompt = `LIVE TELEMETRY (${snapshot.localTimeDublin}):\n${JSON.stringify(snapshot)}\n\nQUESTION: ${cleanQ}`;

  const config: any = {
    systemInstruction,
    temperature: 0.25,
    maxOutputTokens: 420,
  };
  if (opts.search) config.tools = [{ googleSearch: {} }];

  const picked = await generateWithChain(client, prompt, config).catch((e) => {
    console.error('ask:', String((e as any)?.message ?? e).slice(0, 160));
    return null;
  });
  if (!picked) return localFallbackAnswer(store, cleanQ, 'Gemini synthesis is unavailable at the moment, so this is a direct summary of live Dublin telemetry.');
  const resp = picked.resp;

  const answer = (resp.text ?? '').trim() || 'No response returned by Gemini.';
  const webSources: { title: string; url: string }[] = [];
  const gm: any = resp.candidates?.[0]?.groundingMetadata;
  for (const ch of gm?.groundingChunks ?? []) {
    const uri = ch?.web?.uri;
    const title = ch?.web?.title;
    if (typeof uri === 'string' && /^https?:\/\//.test(uri)) {
      webSources.push({ title: String(title || new URL(uri).host), url: uri });
    }
  }

  return {
    answer, model: picked.model, mode: client.mode,
    grounded: Boolean(opts.search && webSources.length),
    sources: sources.slice(0, 10),
    webSources: webSources.slice(0, 5),
    places: extractPlaces(answer + ' ' + cleanQ),
    t: Date.now(),
  };
}

/**
 * Periodic Gemini Town Briefing synthesizer.
 * Reads live Dublin telemetry every ~10 minutes and publishes 1 to 2 strictly evidence-grounded
 * cross-source observations into the Store feed (`gemini:brief-*`).
 */
/**
 * Briefing responses are asked for as JSON, but a model that ignores the schema must not cost us the
 * whole briefing: fall back to fenced JSON, then a brace slice, then treating the text as one or two
 * plain sentences. Returns null when there is nothing usable.
 */
export function parseObservations(raw: string | undefined | null): { text: string; kind: string; place?: string }[] | null {
  const t = (raw ?? '').trim();
  if (!t) return null;
  const unfenced = t.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  for (const candidate of [unfenced, t]) {
    try {
      const parsed = JSON.parse(candidate) as { observations?: { text: string; kind: string; place?: string }[] };
      if (Array.isArray(parsed?.observations)) return parsed.observations;
    } catch { /* try the next shape */ }
  }
  const a = unfenced.indexOf('{'), b = unfenced.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try {
      const parsed = JSON.parse(unfenced.slice(a, b + 1)) as { observations?: { text: string; kind: string }[] };
      if (Array.isArray(parsed?.observations)) return parsed.observations;
    } catch { /* fall through to prose */ }
  }
  // Prose: one sentence per line, or split on sentence ends. Better a briefing than a logged error.
  const sentences = unfenced
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((s) => s.replace(/^[-*\d.\s]+/, '').trim())
    .filter((s) => s.length >= 20 && s.length <= 240);
  if (!sentences.length) return null;
  return sentences.slice(0, 2).map((text) => ({ text, kind: 'weather' }));
}

export class GeminiIntel {
  private timer: ReturnType<typeof setInterval> | null = null;
  private warmup: ReturnType<typeof setTimeout> | null = null;
  private inflight = false;
  lastBriefingAt: number | null = null;
  lastError: string | null = null;

  constructor(private store: Store, private db: Db | null) {}

  status(): GeminiStatus {
    const cfg = getConfig();
    return {
      enabled: cfg.mode !== 'disabled',
      mode: cfg.mode,
      model: lastGoodModel ?? cfg.models[0],
      models: cfg.models,
      lastBriefingAt: this.lastBriefingAt,
      lastError: this.lastError,
    };
  }

  start() {
    if (getConfig().mode === 'disabled') return;
    const intervalMs = Math.max(2 * 60e3, +(process.env.GEMINI_BRIEFING_INTERVAL_MS ?? 10 * 60e3));
    this.warmup = setTimeout(() => void this.runOnce(), 45e3);
    this.timer = setInterval(() => void this.runOnce(), intervalMs);
  }

  stop() {
    if (this.warmup) clearTimeout(this.warmup);
    if (this.timer) clearInterval(this.timer);
    this.warmup = this.timer = null;
  }

  async runOnce() {
    if (this.inflight) return;
    const client = getClient();
    if (!client) return;
    const { snapshot, sources } = buildTelemetryContext(this.store);
    if (snapshot.activeSourcesOk < 3) return; // wait until feeds have populated
    this.inflight = true;
    try {
      const picked = await generateWithChain(client, `LIVE DUBLIN TELEMETRY:\n${JSON.stringify(snapshot)}\n\nSynthesize 1 or 2 crisp cross-source county-wide briefing observations connecting weather, tides, rivers, transport, sky, or local events around County Dublin. Never repeat a single raw alert verbatim; connect at least two signals when possible. Use only facts present in the JSON.`, {
          systemInstruction: 'You write brief, factual, dry-voiced live observations for Living Dublin (County Dublin, Ireland). Metric units only (Celsius, km/h, m). No hype, no speculation, no invented numbers.',
          temperature: 0.2,
          maxOutputTokens: 320,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              observations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING, description: 'One concise factual sentence (max 180 chars).' },
                    kind: { type: Type.STRING, description: 'One of: weather, harbor, transit, air, culture, nature, sky.' },
                    place: { type: Type.STRING, description: 'Optional Dublin place name if localized.' },
                  },
                  required: ['text', 'kind'],
                },
              },
            },
            required: ['observations'],
          },
        },
      );
      if (!picked) throw new Error('no candidate Gemini model is available');
      const resp = picked.resp;
      const list = (parseObservations(resp.text) ?? []).slice(0, 2);
      const now = Date.now();
      const ttl = Math.max(12 * 60e3, +(process.env.GEMINI_BRIEFING_INTERVAL_MS ?? 10 * 60e3) * 1.4);
      list.forEach((item, idx) => {
        const text = String(item.text ?? '').trim().slice(0, 220);
        if (!text) return;
        const matched = extractPlaces((item.place ?? '') + ' ' + text)[0];
        const obs: Observation = {
          id: `gemini:brief-${idx}`,
          t: now,
          text,
          certainty: 'inferred',
          kind: item.kind || 'weather',
          weight: 0.62 - idx * 0.06,
          evidence: [],
          sources: ['gemini-intel', ...sources.slice(0, 4)],
          expires: now + ttl,
          ...(matched ? { lat: matched.lat, lon: matched.lon } : {}),
        };
        this.store.putObservation(obs);
        try { this.db?.writeObs(obs); } catch { /* optional */ }
      });
      this.lastBriefingAt = now;
      this.lastError = null;
    } catch (e: any) {
      this.lastError = String(e?.message ?? e).slice(0, 160);
      console.error('gemini-intel:', this.lastError);
    } finally {
      this.inflight = false;
    }
  }
}

export const KNOWN_DUBLIN_PLACES = KNOWN_PLACES;
