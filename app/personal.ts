export const dayKey = (time = Date.now()) =>
  new Date(time + 8 * 3600000).toISOString().slice(0, 10);
export const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export const weekday = (day: string) => (new Date(day).getUTCDay() + 6) % 7;
export const week = (day: string) =>
  Array.from({ length: 7 }, (_, i) => shift(day, i - weekday(day)));
export const shortDay = (day: string) => day.slice(5).replace("-", "/");
export const validDate = (s: unknown): s is string =>
  typeof s === "string" &&
  /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  shift(s, 0) === s;
export type Journal = {
  habits: { id: number; name: string; days: string[] }[];
  notes: {
    id: number;
    title: string;
    body: string;
    updated: number;
    version: number;
  }[];
  focus: { day: string; minutes: number }[];
  allocations: { day: string; task: number | null; minutes: number }[];
  timer: {
    task: number | null;
    duration: number;
    end: number;
    remaining: number;
    revision: number;
  };
  today: string;
  now: number;
  ai: boolean;
};
export type Changes = Record<string, unknown>;
export type Update = (
  changes: Changes,
  onCreated?: (project: number) => void,
) => Promise<boolean>;
export const durations = [1, 15, 25, 45, 60];

export function timerText(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function remainingSeconds(timer: Journal["timer"], now: number) {
  return Math.max(
    0,
    Math.ceil((timer.end ? timer.end - now : timer.remaining) / 1000),
  );
}
