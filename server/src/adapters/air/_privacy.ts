import { createHash, randomBytes } from 'node:crypto';

/** Readsb record as served by adsb.fi / adsb.lol (only the fields we touch). */
export interface Ac {
  hex: string; type?: string; flight?: string; r?: string; t?: string; desc?: string; ownOp?: string; dbFlags?: number;
  category?: string; alt_baro?: number | 'ground'; alt_geom?: number; gs?: number; track?: number; true_heading?: number; mag_heading?: number;
  baro_rate?: number; geom_rate?: number; squawk?: string; lat?: number; lon?: number; seen_pos?: number; nav_qnh?: number;
}

const GOV = new RegExp([
  'POLICE', 'GARDA', 'IRISH AIR CORPS', 'DEFENCE FORCES', 'DEPARTMENT OF', '\\bDEPT\\b',
  'CUSTOMS', 'COAST GUARD', 'ROYAL AIR FORCE', 'ROYAL NAVY', 'AIR FORCE', 'NAVY', 'ARMY',
  'UNITED STATES', 'US (GOVERNMENT|ARMY|NAVY|AIR FORCE|COAST)', 'NATIONAL GUARD', 'MINISTRY OF DEFENCE',
].join('|'), 'i');
const MEDICAL = new RegExp([
  'MED ?FLIGHT', 'AIR ?AMBULANCE', 'AMBULANCE', 'HOSPITAL', '\\bMEDICAL', 'MEDEVAC', 'HSE',
  'IRISH COMMUNITY AIR AMBULANCE', 'HEALTH', 'RESCUE', 'HEMS', 'LIFE ?FLIGHT',
].join('|'), 'i');
const CALL = /^(RESCUE|CG\d|IRL\d|GASU|GARDA|MEDEVAC|MEDIC|HEMS|HELIMED|RCH|SAM\d|SPAR|RRR|ASCOT|CNV|NAF|GAF|FAF)/;

const HELI = /^(A109|A119|A139|A149|A169|A189|ALO[23]|AS3[235B]|AS50|AS55|AS65|B06|B06T|B105|B212|B222|B230|B407|B412|B427|B429|B430|B47[GJ]|B505|BK17|CDUS|CH47|EC\d\d|EN28|EN48|EXPL|G2CA|GAZL|H47|H500|H60|H64|HU50|K126|KMAX|LAMA|LYNX|MD52|MD60|NH90|PUMA|R22|R44|R66|S61|S64|S65|S70|S76|S92|UH1|UH1Y|V22)$/;
export const isHeli = (a: Ac) => a.category === 'A7' || (!!a.t && HELI.test(a.t));

/** Why this aircraft must not be shown, or undefined if it may be. Bits: 1 military, 4 PIA, 8 LADD. */
export function withhold(a: Ac): string | undefined {
  if ((a.dbFlags ?? 0) & (1 | 4 | 8)) return 'flag';
  if (a.hex.startsWith('~') || a.type?.startsWith('tisb_other') || a.type?.startsWith('tisb_track')) return 'anonymous';
  const hex = parseInt(a.hex, 16);
  if (hex >= 0xadf7c8 && hex <= 0xafffff) return 'military';
  if (a.category?.startsWith('C')) return 'surface';
  const own = a.ownOp ?? '', call = a.flight?.trim() ?? '';
  if (GOV.test(own)) return 'government';
  if (MEDICAL.test(own) || CALL.test(call)) return 'medical';
  if (isHeli(a) && !own) return 'unknown rotorcraft';
  return undefined;
}

/** Airline callsign (RYR123, EIN104), as opposed to a registration. */
export const AIRLINE = /^([A-Z]{3})(\d{1,4}[A-Z]{0,2})$/;
/** Scheduled and cargo carriers flying into Dublin/Shannon/Cork or overhead on North Atlantic tracks. */
export const CARRIERS = new Set(('RYR RUK RYS EIN EAI CLG BAW EZY EJU EZS EXS TOM AFR KLM DLH SWR AUA BEL IBE VLG TAP SAS FIN LOT ITY ' +
  'WZZ WMT NJE VJT TUI LOG BEE DAL UAL AAL JBU ACA TSC WJA VIR ICE THY UAE QTR ETD FDX UPS BCS DHL CLX GEC TAY GTI').split(' '));

/** Private aircraft get a salted id so neither the registration nor the ICAO address is published. */
const salt = randomBytes(16);
export const privateId = (hex: string) => createHash('sha256').update(salt).update(hex).digest('hex').slice(0, 10);
