import { defineAdapter, plain, xmlAll, xmlText } from '../../core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

const API = 'https://api.irishrail.ie/realtime/realtime.asmx';

/** Live Irish Rail train positions across the DART, commuter and InterCity lines serving Dublin —
 *  Connolly, Heuston, Pearse, Tara Street, Grand Canal Dock, Dún Laoghaire, Malahide, Howth, Maynooth, Hazelhatch. */
const trains = defineAdapter({
  id: 'irishrail-trains',
  intervalMs: 30e3,
  staleAfterMs: 3 * 60e3,
  async poll(ctx) {
    const xml = await ctx.text(`${API}/getCurrentTrainsXML`);
    const now = Date.now(), out: Entity[] = [];
    for (const node of xmlAll(xml, 'objTrainPositions')) {
      const lat = +xmlText(node.inner, 'TrainLatitude'), lon = +xmlText(node.inner, 'TrainLongitude');
      const code = xmlText(node.inner, 'TrainCode').trim();
      const status = xmlText(node.inner, 'TrainStatus').trim();
      const dir = xmlText(node.inner, 'Direction').trim();
      const msg = plain(xmlText(node.inner, 'PublicMessage').replace(/\\n/g, ' · '), 180);
      if (!code || !Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) continue;
      // Include the Dublin bounds plus a margin so trains approaching the county line appear cleanly
      if (!inBounds(lat, lon, 0.35) && !/dublin|connolly|heuston|pearse|tara|grand canal|malahide|howth|bray|maynooth|hazelhatch|dun laoghaire|sligo|dundalk|waterford|cork|limerick|galway|belfast/i.test(msg + ' ' + dir)) continue;
      if (!inBounds(lat, lon, 0.25)) continue;
      const late = /\((-?\d+)\s*mins?\s*late\)/i.exec(msg)?.[1];
      const nextStop = /next stop\s+([^·]+)/i.exec(msg)?.[1]?.trim();
      const routeLabel = /dublin|connolly|heuston|pearse|tara|dart/i.test(msg) ? 'Irish Rail · Dublin' : 'Irish Rail';
      out.push({
        id: 'irishrail-trains:' + code, kind: 'commuter', source: 'irishrail-trains', basis: 'observed',
        label: `${routeLabel} ${code}`, lat, lon, t: now, expires: now + 3 * 60e3,
        props: {
          route: 'IR-Dublin', train: code, to: dir || undefined, stop: nextStop,
          status: status === 'R' ? (late && +late > 0 ? `Running (${late} min late)` : 'Running') : status === 'N' ? 'Not yet departed' : status === 'T' ? 'Terminated' : status,
          detail: msg, color: '#00843d', url: 'https://www.irishrail.ie/en-ie/travel-information/live-train-times',
        },
      });
    }
    ctx.setEntities(out);
  },
});

/** Irish Rail stations in County Dublin (Connolly, Heuston, Pearse, Tara Street, Grand Canal Dock, Dún Laoghaire, Malahide, Howth, Swords...). */
const stations = defineAdapter({
  id: 'irishrail-stations',
  intervalMs: 12 * 3600e3,
  async poll(ctx) {
    const xml = await ctx.text(`${API}/getAllStationsXML`);
    const now = Date.now(), out: Entity[] = [];
    for (const node of xmlAll(xml, 'objStation')) {
      const code = xmlText(node.inner, 'StationCode').trim();
      const desc = xmlText(node.inner, 'StationDesc').trim();
      const lat = +xmlText(node.inner, 'StationLatitude'), lon = +xmlText(node.inner, 'StationLongitude');
      if (!code || !desc || !inBounds(lat, lon, 0.15)) continue;
      const label = code === 'CNLLY' ? 'Connolly Station' : code === 'HSTON' ? 'Heuston Station' : `${desc} Station`;
      out.push({
        id: 'irishrail-stations:' + code, kind: 'station', source: 'irishrail-stations', basis: 'observed',
        label, lat, lon, t: now,
        props: {
          stopId: code, color: '#00843d', lines: ['IR-Dublin'], names: ['Irish Rail InterCity'], accessible: true,
          url: `https://www.irishrail.ie/en-ie/station/${desc.toLowerCase().replace(/\s+/g, '-')}`,
        },
      });
    }
    if (!out.length) throw new Error('no Dublin Irish Rail stations found');
    ctx.setEntities(out);
  },
});

export default [trains, stations];
