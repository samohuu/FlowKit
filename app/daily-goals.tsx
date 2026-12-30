import { templateFor, templates } from "./templates";
import { useState, useRef, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  CalendarDays,
  Clock,
  Check,
  ArrowRight,
  Sparkles,
  Circle,
  Plus,
} from "lucide-react";
import type { Data, Task, GoalPlan } from "./model";
import {
  example,
  infer,
  validSpan,
  validSteps,
  isJob,
  type Timetable,
} from "./goal-plan";
import { type Journal, type Update, shift, shortDay } from "./personal";

type Props = {
  preset: string;
  data: Data;
  journal: Journal;
  user: string;
  sync: Update;
  choose: (id: number) => void;
  close: () => void;
  error: string;
  pending: boolean;
};
function WeekNav({
  count,
  pos,
  move,
  start,
}: {
  count: number;
  pos: number;
  move: (n: number) => void;
  start: string;
}) {
  const last = Math.min(pos + 6, count - 1);
  return (
    <div className="weekNav">
      <button
        type="button"
        aria-label="上一组日期"
        disabled={!pos}
        onClick={() => move(pos - 7)}
      >
        <ChevronLeft />
      </button>
      <span>
        第 {pos + 1}–{last + 1} 天{" "}
        <small>
          {shortDay(shift(start, pos))} – {shortDay(shift(start, last))}
        </small>
      </span>
      <button
        type="button"
        aria-label="下一组日期"
        disabled={last === count - 1}
        onClick={() => move(pos + 7)}
      >
        <ChevronRight />
      </button>
    </div>
  );
}
export function DailyGoals({
  preset,
  data,
  journal,
  user,
  sync,
  close,
  choose,
  error,
  pending,
}: Props) {
  const [goal, setGoal] = useState(preset),
    [day, pick] = useState(journal.today),
    [days, length] = useState(infer(preset).days),
    [minutes, budget] = useState(infer(preset).minutes);
  const [rows, setRows] = useState<Timetable>([]),
    [pos, move] = useState(0),
    [name, rename] = useState(""),
    [edit, change] = useState("");
  const [loading, wait] = useState(false),
    [warning, warn] = useState(""),
    [ai, setAI] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [pos, !!rows.length]);
  function describe(value: string, preset = false) {
    setGoal(value);
    const settings = infer(value);
    const prev = infer(goal);
    if (preset || prev.days !== settings.days) length(settings.days);
    if (preset || prev.minutes !== settings.minutes) budget(settings.minutes);
    if (settings.days > 30) setAI(false);
    warn("");
  }
  const matched = templateFor(goal);
  const valid = validSpan(day, days, minutes);
  async function generate() {
    if (!valid || !goal.trim() || loading) return;
    if (
      ai &&
      !confirm(
        "将目标、日期和时间预算发送给已配置的模型服务，可能产生费用。继续吗？",
      )
    )
      return;
    wait(true);
    warn("");
    controller.current = new AbortController();
    try {
      const res = await fetch("/api/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.current.signal,
        body: JSON.stringify({
          workspace: user,
          mode: "daily",
          text: goal,
          day,
          days,
          minutes,
          ai,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        warn(result.message);
        return;
      }
      if (!validSteps(result.rows, days, minutes)) {
        warn("计划内容不完整，请重试。");
        return;
      }
      let base = Array.from(goal.trim().split(/[，,。\n]/)[0] || goal.trim())
        .slice(0, 23)
        .join("");
      if (base.length > 26) base = Array.from(base).slice(0, 12).join("");
      let title = base,
        n = 2;
      while (data.projects.some((p) => p.name === title))
        title = base + " " + n++;
      rename(title);
      setRows(result.rows);
      move(0);
      change("");
    } catch {
      warn("生成失败，请检查网络或切换到本地规划。");
    } finally {
      wait(false);
    }
  }
  const first = rows.findIndex((row) =>
    row.some((s) => !s.title.trim() || !s.detail.trim()),
  );
  const duplicate = data.projects.some((p) => p.name === name.trim());
  const total = rows.reduce((sum, row) => sum + row.length, 0);
  if (!rows.length)
    return (
      <form
        className="goalForm"
        onSubmit={(e) => {
          e.preventDefault();
          void generate();
        }}
      >
        <h2>你想达成什么目标？</h2>
        <textarea
          autoFocus
          aria-label="我的目标"
          required
          maxLength={500}
          disabled={loading}
          rows={3}
          placeholder={"例如，" + example}
          value={goal}
          onChange={(e) => describe(e.target.value)}
        />
        <div className="examples">
          {templates.map((item) => (
            <button
              key={item.title}
              type="button"
              disabled={loading}
              onClick={() =>
                describe(
                  item.days +
                    " 天" +
                    item.text +
                    "，每天 " +
                    item.minutes +
                    " 分钟",
                  true,
                )
              }
            >
              {item.title}
            </button>
          ))}
        </div>
        <div className="goalPrefs">
          <label>
            开始日期
            <input
              type="date"
              value={day}
              disabled={loading}
              onChange={(e) => pick(e.target.value)}
              required
            />
          </label>
          <label>
            计划天数
            <input
              type="number"
              min={1}
              max={90}
              disabled={loading}
              required
              value={days || ""}
              onChange={(e) => {
                length(+e.target.value);
                if (+e.target.value > 30) setAI(false);
              }}
            />
          </label>
          <label>
            每天可用分钟
            <input
              type="number"
              min={15}
              max={480}
              disabled={loading}
              required
              value={minutes || ""}
              onChange={(e) => budget(+e.target.value)}
            />
          </label>
        </div>
        {journal.ai && user !== "demo" && (
          <label className="askModel">
            <input
              type="checkbox"
              checked={ai}
              disabled={days > 30 || loading}
              onChange={(e) => setAI(e.target.checked)}
            />
            使用 AI 定制（最多 30 天）
          </label>
        )}
        <small>
          {!valid
            ? "请选择有效日期，1–90 天，每天 15–480 分钟。"
            : ai
              ? "先预览再添加，不会自动投递或联系他人。"
              : "本地规划 · " +
                (matched
                  ? matched.title
                  : isJob(goal)
                    ? "求职行动计划"
                    : /spring\s*boot|react|vue|前端|python|编程|javascript|java|typescript/i.test(
                          goal,
                        )
                      ? "编程学习计划"
                      : "未匹配专项模板，将使用通用步骤") +
                "。确认后自动创建项目。"}
        </small>
        {warning && <div role="alert">{warning}</div>}
        <button
          className="primary"
          disabled={loading || !valid || !goal.trim()}
        >
          <Sparkles />
          {loading ? "正在规划…" : "生成每日计划"}
        </button>
      </form>
    );
  return (
    <div className="previewPlan">
      <div className="planInfo">
        <input
          aria-label="计划名称"
          maxLength={30}
          value={name}
          onChange={(e) => rename(e.target.value)}
          disabled={pending}
        />
        <div>
          <CalendarDays />
          {days} 天 · {total} 项任务 <Clock />
          {minutes} 分钟 / 天
        </div>
      </div>
      <WeekNav
        count={days}
        start={day}
        pos={pos}
        move={(n) => {
          move(n);
          change("");
        }}
      />
      <div className="scrollPlan" ref={scroller}>
        {rows.slice(pos, pos + 7).map((steps, idx) => {
          const i = pos + idx;
          return (
            <div key={i} className="planBlock">
              <h3>
                第 {i + 1} 天 <small>{shift(day, i)}</small>
              </h3>
              {steps.map((s, k) => {
                const key = i + "-" + k;
                function update(field: "title" | "detail", value: string) {
                  setRows((old) =>
                    old.map((row, a) =>
                      a === i
                        ? row.map((item, b) =>
                            b === k ? { ...item, [field]: value } : item,
                          )
                        : row,
                    ),
                  );
                }
                return (
                  <div className="step" key={key}>
                    <span>{s.minutes} 分</span>
                    {edit === key ? (
                      <div>
                        <input
                          maxLength={80}
                          aria-label="步骤标题"
                          value={s.title}
                          onChange={(e) => update("title", e.target.value)}
                        />
                        <textarea
                          maxLength={500}
                          aria-label="完成要求"
                          value={s.detail}
                          onChange={(e) => update("detail", e.target.value)}
                        />
                      </div>
                    ) : (
                      <div>
                        <b>{s.title}</b>
                        <p>{s.detail}</p>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={pending}
                      aria-label={
                        edit === key
                          ? "完成编辑"
                          : "编辑第" + (i + 1) + "天第" + (k + 1) + "项"
                      }
                      onClick={() => change(edit === key ? "" : key)}
                    >
                      {edit === key ? <Check /> : <Pencil />}
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {(error || duplicate || first !== -1) && (
        <div role="alert">
          {duplicate
            ? "项目名已存在，请修改名称。"
            : first !== -1
              ? "第 " + (first + 1) + " 天有空白步骤。"
              : error}
        </div>
      )}
      <div className="planActions">
        <button
          disabled={pending}
          onClick={() => {
            setRows([]);
            warn("");
          }}
        >
          重新规划
        </button>
        <button
          className="primary"
          disabled={!name.trim() || pending || duplicate || first !== -1}
          onClick={async () => {
            if (
              await sync(
                { action: "schedule", goal, name, rows, day, minutes, days },
                (id) => choose(id),
              )
            )
              close();
          }}
        >
          加入日历 <ArrowRight />
        </button>
      </div>
    </div>
  );
}

export function RouteView({
  plan,
  today,
  tasks,
  allTasks,
  open,
  save,
  busy,
}: {
  plan: GoalPlan;
  today: string;
  tasks: Task[];
  allTasks: Task[];
  open: (t?: Task, status?: number, due?: string) => void;
  save: (task: Task) => void;
  busy: boolean;
}) {
  const offset = Math.max(
    0,
    Math.min(
      plan.days - 1,
      (Date.parse(today) - Date.parse(plan.start)) / 86400000,
    ),
  );
  const [pos, move] = useState(Math.floor(offset / 7) * 7);
  const end = shift(plan.start, plan.days - 1);
  const extra = tasks.filter(
    (t) => !t.due || t.due < plan.start || t.due > end,
  );
  const done = allTasks.filter((t) => t.status === 3).length;
  const phases = templateFor(plan.goal)?.phases ?? [
    "起步",
    "推进",
    "检验",
    "收尾",
  ];
  const stages = phases
    .map((name, i) => ({ name, batch: allTasks.filter((t) => t.phase === i) }))
    .filter((x) => x.batch.length);
  const chunks = stages.length;
  function item(t: Task) {
    return (
      <div className="scheduleRow" key={t.id}>
        <button
          disabled={busy}
          aria-label={(t.status === 3 ? "重新打开" : "完成") + t.title}
          onClick={() => save({ ...t, status: t.status === 3 ? 0 : 3 })}
        >
          {t.status === 3 ? (
            <i className="checked">
              <Check />
            </i>
          ) : (
            <Circle />
          )}
        </button>
        <button
          className={"taskText " + (t.status === 3 ? "strike" : "")}
          onClick={() => open(t)}
        >
          {t.title}
          <small>
            {t.estimate > 0 ? "预计 " + t.estimate + " 分钟 · " : ""}
            {t.body}
          </small>
        </button>
      </div>
    );
  }
  return (
    <div className="routeView">
      <div className="planInfo">
        <b>{plan.goal}</b>
        <div>
          {plan.start} 至 {end} · 每天 {plan.minutes} 分钟
          {plan.weekdaysOnly ? " · 仅工作日" : ""} · 已完成 {done}/
          {allTasks.length}
          {tasks.length !== allTasks.length &&
            " · 已筛选 " + tasks.length + " 项"}
        </div>
      </div>
      <div className="dayProgress">
        <div>
          <i style={{ width: (100 * done) / (allTasks.length || 1) + "%" }} />
        </div>
        <small>{Math.round((100 * done) / (allTasks.length || 1))}%</small>
      </div>
      {chunks > 1 && (
        <div className="milestones">
          {Array.from({ length: chunks }, (_, i) => {
            const { name, batch } = stages[i];
            const complete = batch.filter((t) => t.status === 3).length;
            const target =
              batch.find((t) => t.status !== 3 && t.due) ||
              batch.find((t) => t.due);
            const diff = target
              ? (Date.parse(target.due) - Date.parse(plan.start)) / 86400000
              : -1;
            return (
              <button
                key={i}
                className={complete === batch.length ? "reached" : ""}
                disabled={diff < 0 || diff >= plan.days}
                onClick={() => move(Math.floor(diff / 7) * 7)}
              >
                <i>{complete === batch.length ? "✓" : i + 1}</i>
                <span>
                  {name}
                  <small>
                    {complete}/{batch.length} 项
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <WeekNav count={plan.days} pos={pos} move={move} start={plan.start} />
      {Array.from({ length: Math.min(7, plan.days - pos) }, (_, i) => {
        const date = shift(plan.start, pos + i);
        const list = tasks.filter((t) => t.due === date);
        const planned = allTasks.filter((t) => t.due === date);
        const left = planned.filter((t) => t.status !== 3);
        const remaining = left.reduce(
          (total, t) => total + (t.estimate || 25),
          0,
        );
        return (
          <div key={date} className="planBlock">
            <h3>
              第 {pos + i + 1} 天{" "}
              <small>
                {date} {date === today ? "· 今天" : ""}
              </small>
              <small className="remainingEffort">
                {!planned.length
                  ? "未安排"
                  : !left.length
                    ? "已完成"
                    : "余约 " + remaining + " 分钟"}
              </small>
              <button
                aria-label={"添加到" + date}
                onClick={() => open(undefined, 0, date)}
              >
                <Plus />
              </button>
            </h3>
            {list.map(item)}
          </div>
        );
      })}
      {!!extra.length && (
        <div className="planBlock">
          <h3>其他日期及未排期任务 · {extra.length} 项</h3>
          {extra.map(item)}
        </div>
      )}
    </div>
  );
}
