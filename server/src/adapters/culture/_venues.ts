/** Curated County Dublin landmarks, stadiums, arts venues, parks, beaches and civic sites (OSM coordinates).
 *  Columns: key, name, kind, capacity (0 = not applicable/unknown), lat, lon, name aliases, street address, district initial. */
type Row = [string, string, string, number, number, number, string, string, string];
const ROWS: Row[] = [
  // ---- City centre ----
  ['croke-park', 'Croke Park', 'stadium', 82300, 53.3607, -6.2514, 'croke park|gaa headquarters|hill 16|davin stand|hogan stand', 'jones road', 'D'],
  ['aviva-stadium', 'Aviva Stadium (Lansdowne Road)', 'stadium', 51700, 53.3352, -6.2284, 'aviva stadium|aviva|lansdowne road|irfu|fai', 'lansdowne road', 'D'],
  ['parnell-park', 'Parnell Park', 'stadium', 13500, 53.3802, -6.2213, 'parnell park|donnycarney', 'donnycarney', 'D'],
  ['dalymount-park', 'Dalymount Park (Bohemians)', 'stadium', 3640, 53.3618, -6.2845, 'dalymount park|bohemians|bohs', 'phibsborough', 'D'],
  ['tolka-park', 'Tolka Park', 'stadium', 9680, 53.3663, -6.2460, 'tolka park|richmond road', 'richmond road', 'D'],
  ['shelbourne-park', 'Shelbourne Park Greyhound Stadium', 'stadium', 6000, 53.3360, -6.2253, 'shelbourne park|the dogs|greyhound racing|greyhound stadium', 'ringsend', 'D'],
  ['3arena', '3Arena', 'concert hall', 13000, 53.3475, -6.2282, '3arena|3 arena|the point|point depot|point theatre', 'north wall quay', 'D'],
  ['bord-gais-energy-theatre', 'Bord Gáis Energy Theatre', 'theater', 2100, 53.3442, -6.2278, 'bord gais energy theatre|grand canal theatre', 'grand canal dock', 'D'],
  ['abbey-theatre', 'Abbey Theatre', 'theater', 492, 53.3487, -6.2575, 'abbey theatre|amharclann na mainistreach|national theatre', 'lower abbey street', 'D'],
  ['gate-theatre', 'Gate Theatre', 'theater', 371, 53.3533, -6.2616, 'gate theatre', 'cavendish row', 'D'],
  ['olympia-theatre', 'Olympia Theatre', 'theater', 1240, 53.3444, -6.2665, 'olympia theatre|olympia|dame street', 'dame street', 'D'],
  ['vicar-street', 'Vicar Street', 'concert hall', 1500, 53.3417, -6.2755, 'vicar street', 'thomas street', 'D'],
  ['trinity-college', 'Trinity College Dublin', 'campus', 0, 53.3438, -6.2546, 'trinity college|tcd|trinity|book of kells|long room', 'college green', 'D'],
  ['dublin-castle', 'Dublin Castle', 'landmark', 0, 53.3429, -6.2673, 'dublin castle|record tower|state apartments', 'dame street', 'D'],
  ['christ-church', 'Christ Church Cathedral', 'landmark', 0, 53.3434, -6.2712, 'christ church cathedral|christ church', 'wood quay', 'D'],
  ['st-patricks-cathedral', "St. Patrick's Cathedral", 'landmark', 0, 53.3395, -6.2716, 'st patricks cathedral|saint patricks cathedral', 'patrick street', 'D'],
  ['st-stephens-green', "St. Stephen's Green", 'park', 0, 53.3382, -6.2591, 'st stephens green|stephens green|the green', 'grafton street', 'D'],
  ['gpo', 'GPO & the Spire', 'landmark', 0, 53.3494, -6.2604, 'gpo|general post office|the spire|an tsinsear|oconnell street', 'oconnell street', 'D'],
  ['custom-house', 'Custom House', 'landmark', 0, 53.3483, -6.2530, 'custom house|custom house quay', 'custom house quay', 'D'],
  ['four-courts', 'The Four Courts', 'landmark', 0, 53.3457, -6.2734, 'four courts|na ceithre cuirteanna|high court', 'inns quay', 'D'],
  ['leinster-house', 'Leinster House (Dáil Éireann)', 'civic', 0, 53.3407, -6.2540, 'leinster house|dail eireann|dail|oireachtas|seanad', 'kildare street', 'D'],
  ['city-hall', 'Dublin City Hall & Dublin City Council', 'civic', 0, 53.3439, -6.2688, 'dublin city council|city hall|civic offices|mansion house', 'dame street', 'D'],
  ['national-gallery', 'National Gallery of Ireland', 'museum', 0, 53.3409, -6.2526, 'national gallery|gallery of ireland|merrion square', 'merrion square west', 'D'],
  ['national-museum', 'National Museum of Ireland (Collins Barracks)', 'museum', 0, 53.3484, -6.2851, 'national museum|collins barracks|museum of decorative arts', 'benburb street', 'D'],
  ['guinness-storehouse', 'Guinness Storehouse', 'attraction', 0, 53.3419, -6.2867, 'guinness storehouse|guinness|st james gate|gravity bar', 'st james gate', 'D'],
  ['kilmainham-gaol', 'Kilmainham Gaol', 'museum', 0, 53.3419, -6.3098, 'kilmainham gaol|kilmainham jail', 'inchicore road', 'D'],
  ['heuston-station', 'Heuston Station', 'station', 0, 53.3464, -6.2929, 'heuston station|heuston|kingsbridge', 'st johns road west', 'D'],
  ['connolly-station', 'Connolly Station', 'station', 0, 53.3515, -6.2494, 'connolly station|connolly|amien street|dublin connolly', 'amien street', 'D'],
  ['busaras', 'Busáras (Bus Éireann)', 'civic', 0, 53.3500, -6.2520, 'busaras|bus eireann|store street', 'store street', 'D'],
  ['mater-hospital', 'Mater Misericordiae University Hospital', 'civic', 0, 53.3593, -6.2640, 'mater hospital|the mater|mater misericordiae', 'eccles street', 'D'],
  ['st-jamess-hospital', "St. James's Hospital", 'civic', 0, 53.3406, -6.2960, 'st jamess hospital|st james hospital', 'james street', 'D'],
  // ---- North city & coast ----
  ['phoenix-park', 'Phoenix Park', 'park', 0, 53.3590, -6.3200, 'phoenix park|the park|wellington monument', 'phoenix park', 'D'],
  ['dublin-zoo', 'Dublin Zoo', 'attraction', 0, 53.3548, -6.3061, 'dublin zoo|zoo', 'phoenix park', 'D'],
  ['glasnevin-cemetery', 'Glasnevin Cemetery & Botanic Gardens', 'park', 0, 53.3720, -6.2790, 'glasnevin cemetery|botanic gardens|national botanic gardens', 'glasnevin', 'D'],
  ['dcu', 'Dublin City University', 'campus', 0, 53.3866, -6.2574, 'dcu|dublin city university|glasnevin campus', 'glasnevin', 'D'],
  ['clontarf-castle', 'Clontarf Castle & Promenade', 'landmark', 0, 53.3646, -6.2040, 'clontarf castle|clontarf promenade|clontarf', 'clontarf', 'D'],
  ['st-annes-park', "St. Anne's Park", 'park', 0, 53.3730, -6.1780, 'st annes park|saint annes park|raheny', 'raheny', 'D'],
  ['north-bull-island', 'North Bull Island & Dollymount Strand', 'park', 0, 53.3700, -6.1500, 'north bull island|bull island|dollymount|dollymount strand', 'clontarf', 'D'],
  ['dublin-port', 'Dublin Port & North Wall', 'landmark', 0, 53.3450, -6.2100, 'dublin port|north wall|alexandra basin|dublin port company', 'north wall', 'D'],
  ['poolbeg', 'Poolbeg Generating Station (Pigeon House)', 'landmark', 0, 53.3402, -6.1888, 'poolbeg|pigeon house|poolbeg towers|poolbeg chimneys', 'poolbeg', 'D'],
  ['howth-head', 'Howth Head & Summit', 'landmark', 0, 53.3729, -6.0560, 'howth head|howth summit|the bailey|irelands eye', 'howth', 'H'],
  ['howth-harbour', 'Howth Harbour & West Pier', 'landmark', 0, 53.3915, -6.0670, 'howth harbour|howth pier|howth west pier|howth marina', 'howth', 'H'],
  ['malahide-castle', 'Malahide Castle & Gardens', 'castle', 0, 53.4440, -6.1640, 'malahide castle|malahide demesne', 'malahide', 'M'],
  ['swords-castle', 'Swords Castle', 'castle', 0, 53.4580, -6.2200, 'swords castle', 'swords', 'S'],
  ['dublin-airport', 'Dublin Airport (EIDW)', 'landmark', 0, 53.4213, -6.2701, 'dublin airport|eidw|collinstown', 'collinstown', 'D'],
  ['lambay-island', 'Lambay Island', 'landmark', 0, 53.4900, -6.0200, 'lambay island|lambay', 'lambay', 'S'],
  ['skerries-mills', 'Skerries Mills & Harbour', 'landmark', 0, 53.5820, -6.1080, 'skerries mills|skerries harbour|skerries', 'skerries', 'S'],
  ['balbriggan-harbour', 'Balbriggan Harbour & Beach', 'landmark', 0, 53.6100, -6.1830, 'balbriggan harbour|balbriggan beach|balbriggan', 'balbriggan', 'S'],
  // ---- South city & county ----
  ['sandymount-strand', 'Sandymount Strand', 'park', 0, 53.3300, -6.2050, 'sandymount strand|sandymount|irishtown', 'sandymount', 'D'],
  ['grand-canal-dock', 'Ringsend & Grand Canal Dock', 'landmark', 0, 53.3400, -6.2290, 'ringsend|grand canal dock|grand canal|silicon docks', 'ringsend', 'D'],
  ['ballsbridge', 'Ballsbridge & Herbert Park', 'park', 0, 53.3270, -6.2320, 'ballsbridge|herbert park', 'ballsbridge', 'D'],
  ['ucd', 'University College Dublin (Belfield)', 'campus', 0, 53.3067, -6.2245, 'ucd|university college dublin|belfield', 'belfield', 'D'],
  ['dun-laoghaire-harbour', 'Dún Laoghaire Harbour & East Pier', 'landmark', 0, 53.2930, -6.1340, 'dun laoghaire harbour|dun laoghaire|kingstown|east pier', 'dun laoghaire', 'L'],
  ['dalkey-castle', 'Dalkey Castle & Heritage Centre', 'castle', 0, 53.2775, -6.1040, 'dalkey castle|dalkey', 'dalkey', 'L'],
  ['killiney-hill', 'Killiney Hill & Dalkey Hill', 'park', 0, 53.2660, -6.1110, 'killiney hill|killiney|dalkey hill|killiney bay', 'killiney', 'L'],
  ['blackrock-park', 'Blackrock Park & Seafront', 'park', 0, 53.3000, -6.1780, 'blackrock park|blackrock', 'blackrock', 'L'],
  ['marlay-park', 'Marlay Park', 'park', 0, 53.2790, -6.2710, 'marlay park|rathfarnham', 'rathfarnham', 'D'],
  ['tallaght-stadium', 'Tallaght Stadium (Shamrock Rovers)', 'stadium', 10256, 53.2836, -6.3735, 'tallaght stadium|shamrock rovers|hoops', 'tallaght', 'T'],
  ['dublin-mountains', 'Dublin Mountains (Three Rock & Ticknock)', 'landmark', 0, 53.2450, -6.2450, 'dublin mountains|three rock|ticknock|glencullen|kippure', 'enniskerry road', 'D'],
];

export interface Venue { key: string; name: string; kind: string; capacity?: number; lat: number; lon: number; aliases: string[]; address: string; city: string }
export const VENUES: Venue[] = ROWS.map(([key, name, kind, cap, lat, lon, a, address, c]) => ({
  key, name, kind, capacity: cap || undefined, lat, lon, aliases: a.split('|').filter(Boolean), address,
  city: { D: 'dublin', H: 'howth', M: 'malahide', S: 'swords', T: 'tallaght', L: 'dun laoghaire' }[c] ?? 'dublin',
}));
export const venue = (key: string) => VENUES.find((v) => v.key === key);

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;|&/g, ' and ').replace(/&#?\w+;|['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const AREA = new Set(['plaza', 'park', 'campus']);
const TOWNS = ['dublin', 'howth', 'malahide', 'swords', 'skerries', 'balbriggan', 'rush', 'lusk', 'donabate', 'portmarnock', 'clontarf', 'raheny', 'sutton', 'drumcondra', 'glasnevin', 'finglas', 'ballymun', 'santry', 'coolock', 'artane', 'cabra', 'phibsborough', 'smithfield', 'stoneybatter', 'inchicore', 'ballyfermot', 'crumlin', 'drimnagh', 'rathmines', 'rathgar', 'ranelagh', 'terenure', 'templeogue', 'firhouse', 'tallaght', 'clondalkin', 'lucan', 'palmerstown', 'blanchardstown', 'castleknock', 'mulhuddart', 'ballsbridge', 'donnybrook', 'sandymount', 'ringsend', 'blackrock', 'booterstown', 'stillorgan', 'dundrum', 'sandyford', 'dun laoghaire', 'dalkey', 'killiney', 'shankill', 'rathfarnham', 'glencullen'];

/** Match free text to a known Dublin venue. No match → undefined. */
export function matchVenue(text: string | undefined | null, city?: string): Venue | undefined {
  if (!text) return undefined;
  const t = ` ${norm(String(text))} `, named = city ? [norm(city)] : TOWNS.filter((c) => t.includes(` ${c} `));
  let best: Venue | undefined, score = 0;
  for (const v of VENUES) {
    for (const a of v.aliases) if (t.includes(` ${norm(a)} `)) { const s = a.length + (AREA.has(v.kind) ? 0 : 100); if (s > score) { score = s; best = v; } }
    if (v.address && t.includes(` ${norm(v.address)} `) && (named.includes(v.city) || (v.city === 'dublin' && !named.length && !!city))) { const s = v.address.length + (AREA.has(v.kind) ? 0 : 60); if (s > score) { score = s; best = v; } }
  }
  return best;
}
