import { localTime, plain } from '../../core/adapter.ts';

export const DAY = 86400e3, HOUR = 3600e3;
export const dayStr = (days = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin' }).format(new Date(Date.now() + days * DAY));
export const local = (s: unknown) => (s ? localTime(String(s).slice(0, 19)) : undefined);
export const blur = (x: number) => Math.round(x * 1000) / 1000;
export const title = (s: string) => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
export const sentence = (s: string) => { const t = plain(s, 140); return t && t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t; };
export const shortDay = (t: number) => new Intl.DateTimeFormat('en-IE', { timeZone: 'Europe/Dublin', month: 'short', day: 'numeric' }).format(t);
