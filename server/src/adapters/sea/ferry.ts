import { defineAdapter, localDate, localTime } from '../../core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';

/**
 * Shannon Ferry (Tarbert, Co. Dublin ↔ Killimer, Co. Clare): scheduled hourly/half-hourly estuary sailings connecting
 * North Dublin to West Clare. Marked truthfully as `scheduled`.
 */
export default defineAdapter({
  id: 'shannon-ferry',
  intervalMs: 15 * 60e3,
  async poll(ctx) {
    const now = Date.now(), day = localDate(now), month = +day.slice(5, 7), summer = month >= 4 && month <= 9;
    const dow = new Date(localTime(day + ' 12:00')!).getUTCDay();
    const startH = dow === 0 ? 9 : 7, endH = summer ? 21 : 19;
    const ev: CityEvent[] = [];
    for (let h = startH; h <= endH; h++) {
      const dep = localTime(`${day} ${String(h).padStart(2, '0')}:30`);
      if (!dep || dep < now - 25 * 60e3 || dep > now + 4 * 3600e3) continue;
      ev.push({
        id: `shannon-ferry:tarbert-${dep}`, kind: 'port-call', source: 'shannon-ferry', basis: 'scheduled', severity: 0,
        title: `Shannon Ferry sailing from Tarbert to Killimer (${String(h).padStart(2, '0')}:30)`,
        detail: '20-minute roll-on/roll-off crossing across the Shannon Estuary between Tarbert (Co. Dublin) and Killimer (Co. Clare). Check Shannon Ferries for live weather updates.',
        lat: 52.5734, lon: -9.3652, place: 'Tarbert Ferry Terminal, Co. Dublin',
        t: localTime(day + ' 00:00')!, start: dep, end: dep + 20 * 60e3, expires: dep + 30 * 60e3,
        url: 'https://www.shannonferries.com/timetables/', props: { route: 'Tarbert – Killimer' },
      });
    }
    ctx.setEvents(ev);
  },
});
