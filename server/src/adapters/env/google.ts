import { defineAdapter, HttpError, ts } from '../../core/adapter.ts';
import { CENTER } from '../../../../shared/model.ts';

/**
 * Optional Google Maps Platform environmental adapters (Air Quality API & Weather API).
 * Dormant until GOOGLE_MAPS_API_KEY is supplied. Strictly respects GMP Terms of Service:
 * - Zero persistent caching in SQLite (memory/live stream only).
 * - Halts polling on HTTP 400/403/429 (no automatic retry storms).
 */
const halted = new Set<string>();

const googleAir = defineAdapter({
  id: 'google-air-quality',
  intervalMs: 30 * 60e3,
  requires: ['GOOGLE_MAPS_API_KEY'],
  async poll(ctx) {
    if (halted.has('aq')) return;
    try {
      const d = await ctx.json<any>('https://airquality.googleapis.com/v1/currentConditions:lookup', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': ctx.secret('GOOGLE_MAPS_API_KEY')! },
        body: JSON.stringify({
          location: { latitude: CENTER.lat, longitude: CENTER.lon },
          extraComputations: ['HEALTH_RECOMMENDATIONS', 'DOMINANT_POLLUTANT_CONCENTRATION', 'POLLUTANT_CONCENTRATION', 'LOCAL_AQI'],
          languageCode: 'en',
        }),
      });
      const uaqi = (d.indexes ?? []).find((x: any) => x.code === 'uaqi') ?? d.indexes?.[0];
      const local = (d.indexes ?? []).find((x: any) => x.code !== 'uaqi');
      const pm25 = (d.pollutants ?? []).find((p: any) => p.code === 'pm25')?.concentration?.value;
      const pm10 = (d.pollutants ?? []).find((p: any) => p.code === 'pm10')?.concentration?.value;
      const no2 = (d.pollutants ?? []).find((p: any) => p.code === 'no2')?.concentration?.value;
      const o3 = (d.pollutants ?? []).find((p: any) => p.code === 'o3')?.concentration?.value;
      ctx.env('air', {
        aqi: local?.aqi ?? uaqi?.aqi, category: local?.category ?? uaqi?.category,
        uaqi: uaqi?.aqi, dominantPollutant: uaqi?.dominantPollutant,
        pm25, pm10, no2, ozone: o3, unit: 'µg/m³',
        advice: d.healthRecommendations?.generalPopulation,
        sources: ['Google Maps Platform Air Quality API'],
      }, ts(d.dateTime) ?? Date.now(), 'estimated');
    } catch (e) {
      if (e instanceof HttpError && [400, 403, 429].includes(e.status)) { halted.add('aq'); ctx.log(`google-air-quality halted on HTTP ${e.status}`); return; }
      throw e;
    }
  },
});

const googleWeather = defineAdapter({
  id: 'google-weather',
  intervalMs: 20 * 60e3,
  requires: ['GOOGLE_MAPS_API_KEY'],
  async poll(ctx) {
    if (halted.has('wx')) return;
    try {
      const q = new URLSearchParams({ 'location.latitude': String(CENTER.lat), 'location.longitude': String(CENTER.lon), unitsSystem: 'METRIC', key: ctx.secret('GOOGLE_MAPS_API_KEY')! });
      const d = await ctx.json<any>('https://weather.googleapis.com/v1/currentConditions:lookup?' + q);
      ctx.env('googleWeather', {
        tempC: d.temperature?.degrees, feelsC: d.feelsLikeTemperature?.degrees,
        humidity: d.relativeHumidity, uvIndex: d.uvIndex,
        text: d.weatherCondition?.description?.text,
        windKmh: d.wind?.speed?.value, gustKmh: d.wind?.gust?.value,
        precipitationProb: d.precipitation?.probability?.percent,
        source: 'Google Maps Platform Weather API',
      }, ts(d.currentTime) ?? Date.now(), 'estimated');
    } catch (e) {
      if (e instanceof HttpError && [400, 403, 429].includes(e.status)) { halted.add('wx'); ctx.log(`google-weather halted on HTTP ${e.status}`); return; }
      throw e;
    }
  },
});

export default [googleAir, googleWeather];
