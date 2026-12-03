export type P = [number, number];
export const HOUR = 3600e3, DAY = 24 * HOUR;
export const title = (s: string) => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
export const blur = (x: number) => Math.round(x * 1000) / 1000;
