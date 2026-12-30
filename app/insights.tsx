import { useState, useMemo } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Braces,
  GraduationCap,
  BriefcaseBusiness,
  Languages,
  CodeXml,
  PanelsTopLeft,
  Workflow,
  Database,
  Clock,
  CalendarDays,
  Activity,
  ChartSpline,
  Flame,
} from "lucide-react";
import type { Data, Task, GoalPlan } from "./model";
import { type Journal, shift, weekday, shortDay } from "./personal";
import { templates } from "./templates";
import { propose, dayCount } from "./reschedule";
const symbols = [
  BriefcaseBusiness,
  Languages,
  GraduationCap,
  Braces,
  BookOpen,
  PanelsTopLeft,
  Workflow,
  CodeXml,
  Database,
];
const categories = [
  "求职",
  "备考",
  "备考",
  "编程",
  "生活",
  "编程",
  "编程",
  "编程",
  "编程",
];
export function Gallery({ select }: { select: (value: string) => void }) {
  const [filter, set] = useState("全部");
  return (
    <div className="insights">
      <div className="introTitle">
        <h1>模板中心</h1>
        <p>选一个起点。天数、每天投入的时间和每一步都可以修改。</p>
      </div>
      <div className="pills">
        {["全部", "求职", "备考", "编程", "生活"].map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => set(f)}>
            {f}
          </button>
        ))}
      </div>
      <div className="catalog">
        {templates.map((t, i) => {
          if (filter !== "全部" && categories[i] !== filter) return null;
          const Icon = symbols[i];
          return (
            <button
              key={t.title}
              className={"panel course tint" + (i % 4)}
              onClick={() =>
                select(
                  t.days + " 天" + t.text + "，每天 " + t.minutes + " 分钟",
                )
              }
            >
              <span className="courseArt">
                <Icon />
                <small>{categories[i]}</small>
              </span>
              <b>{t.title}</b>
              <span className="tempo">
                <CalendarDays />
                {t.days} 天 <Clock />
                每天 {t.minutes} 分钟
              </span>
              <span className="phaseNames">{t.phases.join(" · ")}</span>
              <span className="use">
                使用模板 <ArrowUpRight />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function Ring({ done, total }: { done: number; total: number }) {
  const value = Math.round((100 * done) / (total || 1));
  return (
    <span
      className="goalRing"
      aria-label={"完成度 " + value + "%"}
      style={{
        background:
          "conic-gradient(var(--purple) " + value + "%, var(--line) 0)",
      }}
    >
      <b>{value}%</b>
    </span>
  );
}
export function forecast(tasks: Task[], plan: GoalPlan, today: string) {
  const late = tasks.filter(
    (t) => t.status !== 3 && t.due && t.due < today,
  ).length;
  const backlog = tasks.filter((t) => t.status !== 3 && !t.due).length;
  const end = shift(plan.start, plan.days - 1);
  const p = propose(
    tasks,
    {
      from: plan.start > today ? plan.start : today,
      budget: plan.minutes,
      weekdaysOnly: Boolean(plan.weekdaysOnly),
    },
    today,
  );
  const delay =
    typeof p === "string" ? 0 : Math.max(0, dayCount(end, p.end) - 1);
  const remaining = tasks.some((t) => t.status !== 3 && t.due);
  const message = !remaining
    ? backlog
      ? "待补充日期"
      : tasks.length
        ? "目标已完成"
        : "暂无任务"
    : typeof p === "string"
      ? p
      : "按每天 " +
        plan.minutes +
        (plan.weekdaysOnly ? " 分钟跳过周末，预计 " : " 分钟连续安排，预计 ") +
        p.end +
        " 完成" +
        (delay ? "，比计划晚 " + delay + " 天" : "");
  return { late, delay, backlog, message };
}
export function Analytics({
  data,
  journal: j,
  choose,
  demo,
}: {
  data: Data;
  demo: boolean;
  journal: Journal;
  choose: (n: number) => void;
}) {
  const [period, change] = useState(30),
    [selected, pick] = useState(j.today);
  const from = shift(j.today, 1 - period);
  const within = (day: string) => day >= from && day <= j.today;
  const byId = new Map(data.tasks.map((t) => [t.id, t]));
  const activity = useMemo(() => {
    const result = new Map<
      string,
      { tasks: number; focus: number; checks: number }
    >();
    function get(d: string) {
      if (!result.has(d)) result.set(d, { tasks: 0, focus: 0, checks: 0 });
      return result.get(d)!;
    }
    for (const task of data.tasks)
      if (task.finished) get(task.finished).tasks++;
    for (const h of j.habits) for (const d of h.days) get(d).checks++;
    for (const f of j.focus) get(f.day).focus += f.minutes;
    return result;
  }, [data.tasks, j]);
  const first = shift(j.today, -364),
    offset = weekday(first);
  const year = Array.from({ length: 365 }, (_, i) => shift(first, i));
  let streak = 0;
  for (
    let date = activity.has(j.today) ? j.today : shift(j.today, -1);
    activity.has(date);
    date = shift(date, -1)
  )
    streak++;
  const daily = activity.get(selected);
  const done = data.tasks.filter((t) => t.finished && within(t.finished));
  const due = data.tasks.filter((t) => within(t.due));
  const ratio = (list: Task[]) =>
    list.length
      ? Math.round(
          (100 * list.filter((t) => t.status === 3).length) / list.length,
        )
      : null;
  const groups = new Map<number, number>(),
    timed = new Map<number, number>();
  let total = 0;
  for (const f of j.allocations) {
    if (f.task) timed.set(f.task, (timed.get(f.task) || 0) + f.minutes);
    if (!within(f.day)) continue;
    const project = byId.get(f.task || 0)?.project || 0;
    total += f.minutes;
    groups.set(project, (groups.get(project) || 0) + f.minutes);
  }
  const samples = done.filter((t) => t.estimate && timed.has(t.id));
  const estimate = samples.reduce((s, t) => s + t.estimate, 0),
    recorded = samples.reduce((s, t) => s + (timed.get(t.id) || 0), 0);
  const active = new Set(
    data.projects.filter((p) => !p.archived).map((p) => p.id),
  );
  const [bucket, setBucket] = useState<number | null>(null);
  const bars = Array.from({ length: Math.min(10, period) }, (_, i) => {
    const n = Math.min(10, period);
    const a = shift(from, Math.floor((i * period) / n)),
      b = shift(from, Math.floor(((i + 1) * period) / n) - 1);
    const list = due.filter((t) => t.due >= a && t.due <= b);
    return { a, b, count: list.length, rate: ratio(list) };
  });
  const bar = bars[bucket ?? bars.length - 1];
  return (
    <div className="insights">
      <div className="analysisTitle">
        <h1>
          数据分析
          {demo && (
            <small style={{ fontSize: 13, marginLeft: 10 }}>含演示数据</small>
          )}
        </h1>
        <div className="pills">
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              aria-pressed={n === period}
              onClick={() => {
                change(n);
                setBucket(null);
              }}
            >
              近 {n} 天
            </button>
          ))}
        </div>
      </div>
      <div className="figures">
        {[
          ["完成任务", done.length, "项"],
          ["到期完成率", ratio(due) ?? "—", due.length ? "%" : ""],
          ["专注时间", total, "分钟"],
          ["连续活跃", streak, "天"],
        ].map(([label, v, u]) => (
          <div className="panel" key={label}>
            <small>{label}</small>
            <div>
              <b>{v}</b> {u}
            </div>
          </div>
        ))}
      </div>
      <div className="twin">
        <div className="panel">
          <div className="panelTop">
            <ChartSpline />
            到期任务完成趋势
          </div>
          <div className="trend">
            {bars.map((v, i) => (
              <button
                key={v.a}
                aria-pressed={bar === v}
                onClick={() => setBucket(i)}
              >
                <small>{v.rate === null ? "—" : v.rate + "%"}</small>
                <i style={{ height: Math.max(v.rate || 0, 3) + "px" }} />
                <small>{shortDay(v.a)}</small>
              </button>
            ))}
          </div>
          <small>
            {shortDay(bar.a)} – {shortDay(bar.b)} 到期 {bar.count} 项
            {bar.rate === null ? "" : "，当前已完成 " + bar.rate + "%"}
          </small>
        </div>
        <div className="panel">
          <div className="panelTop">
            <Clock />
            专注时间分配
          </div>
          {total === 0 && (
            <p className="hint">
              完成一次专注后，这里会显示时间花在哪些项目上。
            </p>
          )}
          {[...groups]
            .sort((a, b) => b[1] - a[1])
            .map(([id, value]) => (
              <div key={id} className="allocation">
                <span>
                  {data.projects.find((p) => p.id === id)?.name ||
                    "自由专注及已删除任务"}
                </span>
                <b>
                  {value} 分钟 · {Math.round((value / total) * 100)}%
                </b>
                <div>
                  <i style={{ width: (value / total) * 100 + "%" }} />
                </div>
              </div>
            ))}
          <p className="compareTime">
            {samples.length
              ? "期间完成且有计时的 " +
                samples.length +
                " 项任务，预计 " +
                estimate +
                " 分钟，累计专注 " +
                recorded +
                " 分钟。"
              : "任务同时有预计时长和专注记录时，完成后可对比用时。"}
          </p>
        </div>
      </div>
      <div className="panel heat">
        <div className="panelTop">
          <Flame />
          过去 365 天{" "}
          <small>{year.filter((d) => activity.has(d)).length} 天活跃</small>
        </div>
        <div
          className="heatScroll"
          ref={(node) => {
            if (node && node.dataset.ready !== "yes") {
              node.scrollLeft = node.scrollWidth;
              node.dataset.ready = "yes";
            }
          }}
        >
          <div className="months" aria-hidden="true">
            {Array.from({ length: Math.ceil((365 + offset) / 7) }, (_, i) => {
              const d = shift(first, i * 7 - offset);
              return (
                <span key={i}>
                  {Number(d.slice(-2)) <= 7 && i < 51
                    ? Number(d.slice(5, 7)) + "月"
                    : ""}
                </span>
              );
            })}
          </div>
          <div className="heatGrid">
            {Array.from({ length: offset }, (_, i) => (
              <i key={i} />
            ))}
            {year.map((d, index) => {
              const a = activity.get(d);
              const count = a
                ? a.tasks + a.checks + Math.ceil(a.focus / 25)
                : 0;
              return (
                <button
                  key={d}
                  title={d}
                  tabIndex={d === selected ? 0 : -1}
                  onKeyDown={(e) => {
                    const by: Record<string, number> = {
                      ArrowLeft: -7,
                      ArrowRight: 7,
                      ArrowUp: -1,
                      ArrowDown: 1,
                    };
                    if (!Object.hasOwn(by, e.key)) return;
                    e.preventDefault();
                    const target = index + by[e.key];
                    if (target < 0 || target >= year.length) return;
                    pick(year[target]);
                    e.currentTarget.parentElement
                      ?.querySelectorAll("button")
                      [target]?.focus();
                  }}
                  aria-label={d + " 活动详情"}
                  aria-pressed={d === selected}
                  className={"shade" + Math.min(4, count)}
                  onClick={() => pick(d)}
                />
              );
            })}
          </div>
        </div>
        <div className="heatInfo">
          <small aria-live="polite">
            {selected}　完成 {daily?.tasks || 0} 项 · 专注 {daily?.focus || 0}{" "}
            分钟 · 打卡 {daily?.checks || 0} 次
          </small>
          <small>
            少{" "}
            {[0, 1, 2, 3, 4].map((x) => (
              <i key={x} className={"shade" + x} />
            ))}{" "}
            多
          </small>
        </div>
      </div>
      <div className="panel">
        <div className="panelTop">
          <Activity />
          目标进度与预警
        </div>
        {!data.plans.some((p) => active.has(p.project)) && (
          <button className="hint" onClick={() => choose(-7)}>
            还没有进行中的目标，去模板中心看看 →
          </button>
        )}
        {data.plans
          .filter((p) => active.has(p.project))
          .map((p) => {
            const tasks = data.tasks.filter((t) => t.project === p.project),
              f = forecast(tasks, p, j.today);
            return (
              <button
                className="forecast"
                key={p.project}
                onClick={() => choose(p.project)}
              >
                <Ring
                  total={tasks.length}
                  done={tasks.filter((t) => t.status === 3).length}
                />
                <span>
                  <b>{data.projects.find((x) => x.id === p.project)?.name}</b>
                  <small>
                    {f.late ? f.late + " 项逾期 · " : ""}
                    {f.message}
                    {f.backlog ? " · 另有 " + f.backlog + " 项未排期" : ""}
                  </small>
                </span>
                <ArrowUpRight />
              </button>
            );
          })}
        <details>
          <summary>查看计算方式</summary>
          <p>
            完成任务按完成日期统计，到期完成率按所选日期内到期的任务当前状态计算，包含已归档项目。活动深浅按完成量、打卡数与每
            25
            分钟专注（不足一段按一段）之和计算。连续活跃从今天或昨天回溯。预测仅考虑单个目标的定期任务，依据当前预算和是否跳过周末计算。实际专注只统计完整计时。
          </p>
        </details>
      </div>
    </div>
  );
}
