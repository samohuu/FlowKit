import type { Task, GoalPlan } from "./model";
import { shift, validDate, weekday } from "./personal";

export type Choices = { from: string; budget: number; weekdaysOnly: boolean };
export type Change = { id: number; before: string; after: string };
export type Proposal = {
  moves: Change[];
  start: string;
  days: number;
  end: string;
  windowDays: number;
  effort: number;
};
export const taskStamp = (tasks: Task[]) =>
  JSON.stringify(tasks.map((t) => [t.id, t.version]));
export const dayCount = (first: string, last: string) =>
  1 + (Date.parse(last) - Date.parse(first)) / 86400000;

// Shared by the preview and the server. Keep the existing task order and never split a task.
export function propose(
  tasks: Task[],
  options: Choices,
  today: string,
): Proposal | string {
  const { from, budget, weekdaysOnly } = options;
  if (
    !validDate(from) ||
    from < today ||
    !Number.isInteger(budget) ||
    budget < 15 ||
    budget > 480 ||
    typeof weekdaysOnly !== "boolean"
  )
    return "请选择今天或更晚的日期，每天安排 15–480 分钟。";
  const pending = tasks
    .filter((t) => t.status !== 3 && t.due)
    .sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id);
  if (!pending.length) return "没有需要重排的已定期任务。";
  const size = (t: Task) => t.estimate || 25;
  const largest = Math.max(...pending.map(size));
  if (largest > budget)
    return (
      "单项任务最长 " + largest + " 分钟。请增加每天的时间，或先拆分这项任务。"
    );
  const reserved = new Map<string, number>();
  for (const t of tasks)
    if (t.status === 3 && t.due)
      reserved.set(t.due, (reserved.get(t.due) ?? 0) + size(t));
  let date = from,
    effort = 0;
  const moves: Change[] = [];
  for (const t of pending) {
    while (
      (weekdaysOnly && weekday(date) > 4) ||
      (reserved.get(date) ?? 0) + size(t) > budget
    ) {
      if (date === "9999-12-31") return "日期超出可排期范围。";
      date = shift(date, 1);
    }
    effort += size(t);
    reserved.set(date, (reserved.get(date) ?? 0) + size(t));
    if (t.due !== date) moves.push({ id: t.id, before: t.due, after: date });
  }
  const dates = [...reserved.keys()].sort();
  const start = dates[0],
    end = dates[dates.length - 1];
  return {
    moves,
    start,
    end,
    days: dayCount(start, end),
    effort,
    windowDays: dayCount(from, date),
  };
}
export type UndoData = {
  start: string;
  days: number;
  minutes: number;
  moves: Change[];
};
export function original(plan: GoalPlan, moves: Change[]): UndoData {
  return { start: plan.start, days: plan.days, minutes: plan.minutes, moves };
}
