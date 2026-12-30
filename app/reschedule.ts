import type { Task, GoalPlan } from "./model";
import { shift, validDate, weekday } from "./personal";

export type Strategy = "extend" | "deadline" | "priority";
export type Choices = {
  strategy?: Strategy;
  from: string;
  budget: number;
  weekdaysOnly: boolean;
};
export type Change = { id: number; before: string; after: string };
export type Proposal = {
  budget: number;
  deferred: number;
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

// Shared by the preview and the server. Only priority mode may reorder tasks. Never split a task.
function arrange(
  tasks: Task[],
  options: Choices,
  today: string,
  deadline?: string,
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
  if (deadline) pending.sort((a, b) => b.priority - a.priority);
  if (!deadline && largest > budget)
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
  let deferred = 0;
  // Priority mode fills earlier gaps too. For a given duration, a full day stays full.
  const cursors = new Map<number, string>();
  for (const t of pending) {
    if (deadline) date = cursors.get(size(t)) ?? from;
    while (
      (!deadline || date <= deadline) &&
      size(t) <= budget &&
      ((weekdaysOnly && weekday(date) > 4) ||
        (reserved.get(date) ?? 0) + size(t) > budget)
    ) {
      if (date === "9999-12-31") return "日期超出可排期范围。";
      date = shift(date, 1);
    }
    if (deadline) cursors.set(size(t), date);
    if (deadline && (date > deadline || size(t) > budget)) {
      moves.push({ id: t.id, before: t.due, after: "" });
      deferred++;

      continue;
    }
    effort += size(t);
    reserved.set(date, (reserved.get(date) ?? 0) + size(t));
    if (t.due !== date) moves.push({ id: t.id, before: t.due, after: date });
  }
  if (deferred === pending.length)
    return "截止日前放不下任何任务，请增加预算或选择顺延。";
  const dates = [...reserved.keys()].sort();
  const start = dates[0],
    end = dates[dates.length - 1];
  return {
    moves,
    budget,
    deferred,
    start,
    end,
    days: dayCount(start, end),
    effort,
    windowDays: dayCount(from, end),
  };
}
export type UndoData = {
  weekdaysOnly: number;
  start: string;
  days: number;
  minutes: number;
  moves: Change[];
};
export function original(plan: GoalPlan, moves: Change[]): UndoData {
  return {
    start: plan.start,
    days: plan.days,
    minutes: plan.minutes,
    weekdaysOnly: plan.weekdaysOnly,
    moves,
  };
}

export function propose(
  tasks: Task[],
  options: Choices,
  today: string,
  plan?: GoalPlan,
): Proposal | string {
  if (!validDate(options.from)) return "请选择有效的开始日期。";
  const strategy = options.strategy === undefined ? "extend" : options.strategy;
  if (strategy === "extend") return arrange(tasks, options, today);
  if (!plan || (strategy !== "priority" && strategy !== "deadline"))
    return "请选择有效的调整方案。";
  const end = shift(plan.start, plan.days - 1);
  if (options.from > end) return "开始日期已超过原截止日，请选择顺延。";
  if (strategy === "priority") {
    const result = arrange(tasks, options, today, end);
    if (typeof result === "string") return result;
    return {
      ...result,
      start: result.start < plan.start ? result.start : plan.start,
      end,
      days: dayCount(
        result.start < plan.start ? result.start : plan.start,
        end,
      ),
    };
  }
  if (
    !Number.isInteger(options.budget) ||
    options.budget < 15 ||
    options.budget > 480
  )
    return "每天应安排 15–480 分钟。";
  // In chronological order, extra daily capacity can only advance each task.
  let low = 15,
    high = 480;
  const attempt = (budget: number) =>
    arrange(tasks, { ...options, budget }, today);
  const maximum = attempt(high);
  if (typeof maximum === "string") return maximum;
  if (maximum.end > end)
    return "每天 480 分钟也无法按期完成。请选择顺延或优先安排核心任务。";
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const check = attempt(mid);
    if (typeof check === "string" || check.end > end) low = mid + 1;
    else high = mid;
  }
  const result = attempt(low);
  if (typeof result === "string") return result;
  const start = result.start < plan.start ? result.start : plan.start;
  return { ...result, start, end, days: dayCount(start, end) };
}
