import { xmlAll, xmlText, type AdapterContext } from '../../core/adapter.ts';

export interface Departure { route: string; color: string; headsign: string; minutes?: number; t?: number; status?: string; basis: 'estimated' | 'scheduled' }

/** On-demand live departures for an Irish Rail station code (e.g. TRLEE, FFORE, KLRNY, RMORE). */
export async function stopPredictions(ctx: AdapterContext, stopCode: string): Promise<Departure[]> {
  if (!/^[A-Z0-9]{3,6}$/i.test(stopCode)) return [];
  const xml = await ctx.text(`https://api.irishrail.ie/realtime/realtime.asmx/getStationDataByCodeXML?StationCode=${encodeURIComponent(stopCode.toUpperCase())}`);
  const out: Departure[] = [], now = Date.now();
  for (const node of xmlAll(xml, 'objStationData')) {
    const dest = xmlText(node.inner, 'Destination').trim();
    const orig = xmlText(node.inner, 'Origin').trim();
    const code = xmlText(node.inner, 'Traincode').trim();
    const due = +xmlText(node.inner, 'Duein');
    const late = +xmlText(node.inner, 'Late');
    const exp = xmlText(node.inner, 'Expdepart').trim() || xmlText(node.inner, 'Exparrival').trim();
    const status = xmlText(node.inner, 'Status').trim();
    if (!dest && !orig) continue;
    const headsign = dest ? `${dest} (${code})` : `${orig} (${code})`;
    out.push({
      route: 'Irish Rail', color: '#00843d', headsign,
      minutes: Number.isFinite(due) ? due : undefined,
      t: Number.isFinite(due) ? now + due * 60e3 : undefined,
      status: late > 0 ? `${late} min late` : status && status !== 'No Information' ? status : exp && exp !== '00:00' ? exp : undefined,
      basis: status && status !== 'No Information' ? 'estimated' : 'scheduled',
    });
  }
  return out.sort((a, b) => (a.minutes ?? 999) - (b.minutes ?? 999)).slice(0, 10);
}
