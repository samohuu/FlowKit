import { shift, validDate } from "./personal";

export type Step = { title: string; detail: string; minutes: number };
export type Timetable = Step[][];
export const example = "30 天内找到一份开发实习，每天 2 小时";
export const limits = { days: 90, min: 15, max: 480 };
export function infer(goal: string) {
  const digits = "零一二三四五六七八九";
  const normalized = goal
    .normalize("NFKC")
    .replace(/\s+/g, "")
    .replace(/两/g, "二")
    .replace(
      /[零一二三四五六七八九十]+(?=个?(?:天|周|月|半?小时|分钟))/g,
      (value) => {
        if (value.includes("十")) {
          const [a, b] = value.split("十");
          return String(
            (a ? digits.indexOf(a) : 1) * 10 + (b ? digits.indexOf(b) : 0),
          );
        }
        return Array.from(value, (c) => digits.indexOf(c)).join("");
      },
    );
  const normalizedTime = normalized
    .replace(/(\d+)个半小时/g, "$1.5小时")
    .replace(/半小时/g, "30分钟");
  const time = normalizedTime.match(
    /(?:每天|每日|(?<!\d)1天|日均)(?:投入|学习|用|花|可用|有|安排|练习|能|可以|只|拿出|大约|约|抽出|时间|为|是|工作|复习|坚持|最多|至少)*(\d+(?:\.\d+)?)(?:个)?(小时|分钟|h|min)(?:(半)|(\d+)(?:分钟|min))?/i,
  );
  // Keep the daily allowance in “一天两小时，持续两周” out of the duration.
  const term = (
    time ? normalizedTime.replace(time[0], "") : normalizedTime
  ).match(/(\d+)(天|个?周|个月|月内)/);
  return {
    days: term
      ? Number(term[1]) *
        (term[2] === "天" ? 1 : term[2].endsWith("周") ? 7 : 30)
      : 30,
    minutes: time
      ? Math.round(Number(time[1]) * (/小时|^h$/i.test(time[2]) ? 60 : 1)) +
        (time[3] ? 30 : Number(time[4] || 0))
      : 120,
  };
}
export function validSpan(
  day: unknown,
  count: unknown,
  minutes: unknown,
): boolean {
  return (
    validDate(day) &&
    typeof count === "number" &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= limits.days &&
    validDate(shift(day, count - 1)) &&
    typeof minutes === "number" &&
    Number.isInteger(minutes) &&
    minutes >= limits.min &&
    minutes <= limits.max
  );
}
export function validSteps(
  rows: unknown,
  count: number,
  minutes: number,
): rows is Timetable {
  return (
    Array.isArray(rows) &&
    rows.length === count &&
    rows.every(
      (row) =>
        Array.isArray(row) &&
        row.length > 0 &&
        row.length <= 5 &&
        row.every(
          (s) =>
            s &&
            typeof s.title === "string" &&
            s.title.trim() &&
            s.title.length <= 80 &&
            typeof s.detail === "string" &&
            s.detail.trim() &&
            s.detail.length <= 500 &&
            Number.isInteger(s.minutes) &&
            s.minutes > 0,
        ) &&
        row.reduce((sum, s) => sum + s.minutes, 0) === minutes,
    )
  );
}
export function splitTime(minutes: number) {
  const side = Math.floor(minutes / 4);
  return [side, minutes - side * 2, side];
}
export function isJob(goal: string) {
  return /实习|求职|找工作|面试|投递|offer/i.test(goal);
}
export function direction(goal: string) {
  if (/后端|后台|spring|java(?!script)|golang/i.test(goal)) return "后端开发";
  if (/前端|react|vue|javascript/i.test(goal)) return "前端开发";
  if (/全栈/i.test(goal)) return "全栈开发";
  if (/安卓|android|ios|移动端/i.test(goal)) return "移动端开发";
  if (/算法|机器学习|深度学习/.test(goal)) return "算法";
  if (/开发|编程|软件/.test(goal)) return "软件开发";
  return "目标岗位";
}
