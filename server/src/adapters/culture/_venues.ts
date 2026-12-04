/** Curated County Kerry landmarks, stadiums, arts venues, parks, beaches and civic sites (OSM coordinates).
 *  Columns: key, name, kind, capacity (0 = not applicable/unknown), lat, lon, name aliases, street address, town initial. */
type Row = [string, string, string, number, number, number, string, string, string];
const ROWS: Row[] = [
  // ---- Tralee ----
  ['austin-stack-park', 'Austin Stack Park', 'stadium', 12000, 52.2738, -9.6968, 'austin stack park|stack park|tralee gaa', 'john joe sheehy rd', 'T'],
  ['mounthawk-park', 'Mounthawk Park (Kerry FC)', 'stadium', 1200, 52.2836, -9.7219, 'mounthawk park|kerry fc|kerry football club', 'mounthawk', 'T'],
  ['kingdom-greyhound-stadium', 'Kingdom Greyhound Stadium', 'stadium', 0, 52.2749, -9.7002, 'kingdom greyhound stadium|greyhound stadium|the dogs|tralee track|staid na gcon', 'oakpark', 'T'],
  ['tralee-sports-complex', 'Tralee Sports Complex', 'arena', 1200, 52.2756, -9.6942, 'tralee sports complex|tralee warriors|kerry sports academy', 'oakpark rd', 'T'],
  ['siamsa-tire', 'Siamsa Tíre', 'theater', 355, 52.2683, -9.7069, 'siamsa tire|siamsa tíre|national folk theatre', 'town park', 'T'],
  ['kerry-county-museum', 'Kerry County Museum (Ashe Memorial Hall)', 'museum', 0, 52.2679, -9.7058, 'kerry county museum|ashe memorial hall', 'denny st', 'T'],
  ['tralee-town-park', 'Tralee Town Park & Rose Garden', 'park', 0, 52.2673, -9.7082, 'tralee town park|town park|rose garden|rose of tralee', 'denny st', 'T'],
  ['the-square-tralee', 'The Square, Tralee', 'plaza', 0, 52.2709, -9.7016, 'the square tralee|island of geese|denny street', 'the square', 'T'],
  ['blennerville-windmill', 'Blennerville Windmill', 'landmark', 0, 52.2577, -9.7385, 'blennerville windmill|blennerville', 'blennerville', 'T'],
  ['tralee-bay-wetlands', 'Tralee Bay Wetlands Eco & Activity Park', 'park', 0, 52.2618, -9.7136, 'tralee bay wetlands|wetlands park', 'ballyard rd', 'T'],
  ['aqua-dome', 'Tralee Aqua Dome', 'attraction', 0, 52.2649, -9.7115, 'aqua dome|tralee aqua dome', 'dan spring rd', 'T'],
  ['mtu-kerry-north', 'MTU Kerry (North Campus)', 'campus', 0, 52.2858, -9.6736, 'mtu kerry|munster technological university|it tralee|dromtacker|kerry sports academy', 'dromtacker', 'T'],
  ['mtu-kerry-south', 'MTU Kerry (South Campus)', 'campus', 0, 52.2662, -9.6879, 'mtu kerry south|clash campus', 'clash', 'T'],
  ['aras-an-chontae', 'Áras an Chontae (Kerry County Council)', 'civic', 0, 52.2666, -9.6928, 'aras an chontae|kerry county council|rathass', 'rathass', 'T'],
  ['tralee-courthouse', 'Tralee Courthouse', 'civic', 0, 52.2689, -9.7012, 'tralee courthouse|ashe street', 'ashe st', 'T'],
  ['kerry-county-library', 'Kerry County Library, Tralee', 'library', 0, 52.2689, -9.6987, 'kerry county library|tralee library|moyderwell', 'moyderwell', 'T'],
  ['uhk', 'University Hospital Kerry', 'civic', 0, 52.2654, -9.6889, 'university hospital kerry|uhk|tralee general', 'rathass', 'T'],
  ['st-johns-tralee', "St. John's Church, Tralee", 'landmark', 0, 52.2695, -9.6989, 'st johns church tralee|st johns parish', 'castle st', 'T'],
  ['holy-cross-tralee', 'Holy Cross Dominican Church', 'landmark', 0, 52.2712, -9.7058, 'holy cross dominican|dominican church tralee', 'day pl', 'T'],
  ['rose-hotel', 'The Rose Hotel', 'hotel', 0, 52.2647, -9.7130, 'rose hotel|the rose hotel', 'dan spring rd', 'T'],
  ['ballyseedy-woods', 'Ballyseedy Woods', 'park', 0, 52.2564, -9.6352, 'ballyseedy woods|ballyseedy', 'ballyseedy', 'T'],
  // ---- Coast & North Kerry ----
  ['fenit-harbour', 'Fenit Harbour & Pier', 'landmark', 0, 52.2712, -9.8644, 'fenit harbour|fenit pier|fenit marina|fenit', 'fenit', 'F'],
  ['fenit-lighthouse', 'Little Samphire Lighthouse (Fenit)', 'landmark', 0, 52.2704, -9.8812, 'fenit lighthouse|little samphire', 'fenit', 'F'],
  ['banna-strand', 'Banna Strand', 'park', 0, 52.3412, -9.8355, 'banna strand|banna beach|banna', 'banna', 'T'],
  ['ardfert-cathedral', 'Ardfert Cathedral', 'landmark', 0, 52.3271, -9.7824, 'ardfert cathedral|ardfert', 'ardfert', 'T'],
  ['ballyheigue-beach', 'Ballyheigue Strand & Castle', 'park', 0, 52.3878, -9.8355, 'ballyheigue|kerry head', 'ballyheigue', 'T'],
  ['listowel-racecourse', 'Listowel Racecourse', 'stadium', 10000, 52.4398, -9.4926, 'listowel racecourse|listowel races|harvest festival', 'listowel', 'L'],
  ['st-johns-listowel', "St. John's Theatre & Arts Centre", 'theater', 200, 52.4446, -9.4856, 'st johns theatre listowel|listowel writers week|kerry writers museum', 'the square', 'L'],
  // ---- Mid Kerry, Killarney & Dingle ----
  ['kerry-airport', 'Kerry Airport (Farranfore)', 'landmark', 0, 52.1809, -9.5238, 'kerry airport|farranfore airport|eiky', 'farranfore', 'K'],
  ['fitzgerald-stadium', 'Fitzgerald Stadium, Killarney', 'stadium', 38000, 52.0664, -9.5078, 'fitzgerald stadium|killarney gaa', 'lewis rd', 'K'],
  ['gleneagle-inec', 'Gleneagle INEC Arena, Killarney', 'concert hall', 4142, 52.0434, -9.4998, 'inec|gleneagle inec|gleneagle arena', 'muckross rd', 'K'],
  ['ross-castle', 'Ross Castle & Lough Leane', 'landmark', 0, 52.0414, -9.5313, 'ross castle|lough leane', 'ross rd', 'K'],
  ['muckross-house', 'Muckross House & Killarney National Park', 'museum', 0, 52.0185, -9.5038, 'muckross house|killarney national park|torc', 'muckross', 'K'],
  ['castleisland', 'Castleisland (An Ríocht)', 'arena', 0, 52.2300, -9.4644, 'castleisland|an riocht|crag cave', 'castleisland', 'C'],
  ['killorglin', 'Killorglin (Puck Fair)', 'plaza', 0, 52.1066, -9.7845, 'killorglin|puck fair', 'killorglin', 'G'],
  ['dingle-harbour', 'Dingle Harbour & Oceanworld', 'attraction', 0, 52.1394, -10.2731, 'dingle|dingle harbour|oceanworld|other voices|st james church dingle', 'dingle', 'D'],
  ['castlegregory', 'Castlegregory & Maharees', 'park', 0, 52.2555, -10.0218, 'castlegregory|maharees|brandon bay', 'castlegregory', 'D'],
];

export interface Venue { key: string; name: string; kind: string; capacity?: number; lat: number; lon: number; aliases: string[]; address: string; city: string }
export const VENUES: Venue[] = ROWS.map(([key, name, kind, cap, lat, lon, a, address, c]) => ({
  key, name, kind, capacity: cap || undefined, lat, lon, aliases: a.split('|').filter(Boolean), address,
  city: { T: 'tralee', F: 'fenit', L: 'listowel', K: 'killarney', C: 'castleisland', G: 'killorglin', D: 'dingle' }[c] ?? 'tralee',
}));
export const venue = (key: string) => VENUES.find((v) => v.key === key);

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;|&/g, ' and ').replace(/&#?\w+;|['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const AREA = new Set(['plaza', 'park', 'campus']);
const TOWNS = ['tralee', 'fenit', 'blennerville', 'banna', 'ardfert', 'ballyheigue', 'abbeydorney', 'listowel', 'castleisland', 'farranfore', 'castlemaine', 'killorglin', 'killarney', 'castlegregory', 'dingle'];

/** Match free text to a known Tralee/Kerry venue. No match → undefined. */
export function matchVenue(text: string | undefined | null, city?: string): Venue | undefined {
  if (!text) return undefined;
  const t = ` ${norm(String(text))} `, named = city ? [norm(city)] : TOWNS.filter((c) => t.includes(` ${c} `));
  let best: Venue | undefined, score = 0;
  for (const v of VENUES) {
    for (const a of v.aliases) if (t.includes(` ${norm(a)} `)) { const s = a.length + (AREA.has(v.kind) ? 0 : 100); if (s > score) { score = s; best = v; } }
    if (v.address && t.includes(` ${v.address} `) && (named.includes(v.city) || (v.city === 'tralee' && !named.length && !!city))) { const s = v.address.length + (AREA.has(v.kind) ? 0 : 60); if (s > score) { score = s; best = v; } }
  }
  return best;
}
