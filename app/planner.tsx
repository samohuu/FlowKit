import { Ring, forecast } from "./insights";
import { Assist } from "./goals";
import { useState, useEffect, useMemo } from "react";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Flame,
  Pause,
  Play,
  Plus,
  SlidersHorizontal,
  RotateCcw,
  Timer,
  Trash2,
  Sun,
  NotebookPen,
  ArrowUpRight,
  Activity,
  Sparkles,
} from "lucide-react";
import { type Data, type Task, levels } from "./model";
import {
  timerText,
  remainingSeconds,
  type Journal,
  type Update,
  durations,
  shortDay,
  shift,
  week,
  weekday,
} from "./personal";
const weekdays = "一二三四五六日";
const dayName = (s: string) =>
  Number(s.slice(5, 7)) + "月" + Number(s.slice(8)) + "日";

type Props = { journal: Journal; sync: Update; pending: boolean };
function Focus({
  journal: j,
  sync,
  now,
  pending,
  data,
}: Props & { now: number; data: Data }) {
  const t = j.timer,
    running = !!t.end,
    active = running || !!t.remaining;
  const [duration, set] = useState(t.duration);
  const [assigned, select] = useState<number | null>(null);
  const task = active
    ? t.task
    : data.tasks.some((item) => item.id === assigned && item.status !== 3)
      ? assigned
      : null;
  const options = data.tasks
    .filter((item) => item.status !== 3 || item.id === task)
    .sort((a, b) => Number(b.due === j.today) - Number(a.due === j.today));
  const mins = active ? t.duration : duration;
  const seconds = active ? remainingSeconds(t, now) : mins * 60;
  const send = (mode: string) =>
    sync({ action: "timer", revision: t.revision, mode, duration: mins, task });
  return (
    <div className="panel focus">
      <div className="panelTop">
        <Timer />
        专注计时
        <select
          aria-label="专注时长"
          disabled={active}
          value={mins}
          onChange={(e) => set(+e.target.value)}
        >
          {durations.map((d) => (
            <option key={d} value={d}>
              {d} 分钟
            </option>
          ))}
        </select>
      </div>
      <div
        className="clock"
        style={{
          background:
            "conic-gradient(var(--purple) " +
            (1 - seconds / (mins * 60)) * 360 +
            "deg,#e7e4fc 0)",
        }}
      >
        <div>
          <strong>{timerText(seconds)}</strong>
          <small>{running ? "专注中" : active ? "已暂停" : "准备专注"}</small>
        </div>
      </div>
      <select
        aria-label="关联任务"
        className="focusTarget"
        disabled={active}
        value={task ?? ""}
        onChange={(e) => select(Number(e.target.value) || null)}
      >
        <option value="">自由专注 · 不关联任务</option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
      <div className="controls">
        <button
          disabled={pending}
          className="primary"
          onClick={() => send(running ? "pause" : "start")}
        >
          {running ? <Pause /> : <Play fill="currentColor" />}
          {running ? "暂停" : active ? "继续专注" : "开始专注"}
        </button>
        <button
          aria-label="重置计时"
          disabled={pending || !active}
          onClick={() =>
            confirm("重置会放弃本轮进度，继续吗？") && send("reset")
          }
        >
          <RotateCcw />
        </button>
      </div>
    </div>
  );
}
function Checks({
  journal: j,
  sync,
  pending,
  choose,
}: Props & { choose: (n: number) => void }) {
  return (
    <div className="panel">
      <div className="panelTop">
        <Flame />
        今日习惯
        <button onClick={() => choose(-3)}>
          管理
          <ArrowUpRight />
        </button>
      </div>
      {!j.habits.length && (
        <button className="quick" onClick={() => choose(-3)}>
          添加习惯
        </button>
      )}
      {j.habits.map((h) => {
        const done = h.days.includes(j.today);
        return (
          <button
            key={h.id}
            className="habitItem"
            disabled={pending}
            aria-pressed={done}
            onClick={() =>
              sync({ action: "check", id: h.id, day: j.today, done: !done })
            }
          >
            <span>{h.name}</span>
            <small>
              {week(j.today).filter((d) => h.days.includes(d)).length}/7 天
            </small>
            <i className={done ? "checked" : ""}>
              <Check />
            </i>
          </button>
        );
      })}
    </div>
  );
}
export function Habits({ journal: j, sync, pending }: Props) {
  const [name, setName] = useState(""),
    [offset, set] = useState(0);
  const days = week(shift(j.today, offset));
  return (
    <div className="panel roomy">
      <form
        className="inlineForm"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await sync({ action: "habit", name })) setName("");
        }}
      >
        <input
          placeholder="想坚持的新习惯"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={32}
        />
        <button className="primary" disabled={pending}>
          <Plus />
          添加习惯
        </button>
      </form>
      <div className="period">
        <button aria-label="上周" onClick={() => set(offset - 7)}>
          <ChevronLeft />
        </button>
        {shortDay(days[0])} – {shortDay(days[6])}
        <button
          aria-label="下周"
          disabled={!offset}
          onClick={() => set(offset + 7)}
        >
          <ChevronRight />
        </button>
      </div>
      {j.habits.map((h) => (
        <div key={h.id} className="habitRow">
          <div className="panelTop">
            {h.name}
            <small>累计 {h.days.length} 天</small>
            <button
              aria-label={"删除" + h.name}
              disabled={pending}
              onClick={() =>
                confirm("删除该习惯及所有打卡记录？") &&
                sync({ action: "dropHabit", id: h.id })
              }
            >
              <Trash2 />
            </button>
          </div>
          <div className="days">
            {days.map((d, i) => (
              <button
                className={h.days.includes(d) ? "chosen" : ""}
                key={d}
                aria-pressed={h.days.includes(d)}
                aria-label={h.name + d}
                disabled={pending || d > j.today}
                onClick={() =>
                  sync({
                    action: "check",
                    day: d,
                    id: h.id,
                    done: !h.days.includes(d),
                  })
                }
              >
                {weekdays[i]}
                {h.days.includes(d) ? <Check /> : <b>{d.slice(8)}</b>}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
export function Notes({
  journal: j,
  sync,
  pending,
  visible,
  guard,
}: Props & { visible: boolean; guard: { current: boolean } }) {
  const [query, search] = useState(""),
    [draft, set] = useState<Journal["notes"][number] | null>(null);
  const saved = j.notes.find((n) => n.id === draft?.id);
  const conflict = !!draft?.id && draft.version !== saved?.version;
  const dirty =
    !!draft &&
    (draft.title !== (saved?.title ?? "") ||
      draft.body !== (saved?.body ?? ""));
  useEffect(() => {
    guard.current = dirty;
    if (!dirty) return;
    function beforeLeave(event: BeforeUnloadEvent) {
      if (!guard.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", beforeLeave);
    return () => window.removeEventListener("beforeunload", beforeLeave);
  }, [dirty, guard]);
  if (!visible) return null;
  const matches = j.notes.filter((n) =>
    (n.title + " " + n.body).toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (draft)
    return (
      <form
        className="panel editor"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await sync({
              action: "note",
              id: draft.id,
              revision: draft.version,
              name: draft.title,
              body: draft.body,
            })
          )
            set(null);
        }}
      >
        <input
          disabled={pending}
          placeholder="笔记标题"
          required
          maxLength={80}
          value={draft.title}
          onChange={(e) => set({ ...draft, title: e.target.value })}
        />
        <textarea
          disabled={pending}
          placeholder="记录想法、学习笔记或收藏的网址…"
          maxLength={20000}
          value={draft.body}
          onChange={(e) => set({ ...draft, body: e.target.value })}
        />
        <small role="status">
          {conflict
            ? "原笔记已更新或删除。可以将当前内容另存一份。"
            : dirty
              ? "内容尚未保存，切换栏目会保留草稿。"
              : draft.body.length + " 字"}
        </small>
        <div className="controls">
          {!!draft.id && !conflict && (
            <button
              disabled={pending}
              className="danger"
              type="button"
              onClick={async () => {
                if (
                  confirm("删除这条笔记？") &&
                  (await sync({
                    action: "dropNote",
                    id: draft.id,
                    revision: draft.version,
                  }))
                )
                  set(null);
              }}
            >
              删除
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              (!dirty || confirm("放弃未保存的修改？")) && set(null)
            }
          >
            取消
          </button>
          {conflict ? (
            <button
              type="button"
              className="primary"
              onClick={() => set({ ...draft, id: 0, version: 0 })}
            >
              另存为新笔记
            </button>
          ) : (
            <button disabled={pending} className="primary">
              保存笔记
            </button>
          )}
        </div>
      </form>
    );
  return (
    <>
      <div className="inlineForm">
        <input
          className="noteFind"
          placeholder="搜索标题和正文"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button
          className="primary"
          onClick={() => {
            search("");
            set({ title: "", body: "", id: 0, version: 0, updated: 0 });
          }}
        >
          <NotebookPen />
          新建笔记
        </button>
      </div>
      <div className="noteGrid">
        {matches.map((n) => (
          <button key={n.id} className="panel" onClick={() => set(n)}>
            <BookOpen />
            <strong>{n.title}</strong>
            <span>{n.body.slice(0, 120)}</span>
            <small>{new Date(n.updated).toLocaleDateString("zh-CN")}</small>
          </button>
        ))}
      </div>
      {!matches.length && (
        <div className="quiet">
          {query ? "没有匹配的笔记" : "还没有笔记，写下第一个想法吧。"}
        </div>
      )}
    </>
  );
}
type PlanProps = Props & {
  onPlan: () => void;
  data: Data;
  now: number;
  user: string;
  choose: (id: number) => void;
  open: (t?: Task, status?: number, due?: string) => void;
  save: (t: Task) => void;
  busy: boolean;
  quick: string;
  setQuick: (s: string) => void;
  quickProject: number;
  selectQuick: (id: number) => void;
  add: (day: string) => void;
  calendar: boolean;
};
export function Plan(props: PlanProps) {
  const { journal: j, data, calendar, open, save, choose, now, user } = props;
  const [selected, set] = useState("");
  const day = selected || j.today;
  const go = (d: string) => set(d === j.today ? "" : d);
  const month = day.slice(0, 7) + "-01";
  const move = (n: number) =>
    go(shift(month, n < 0 ? -1 : 32).slice(0, 7) + "-01");
  const days = calendar
    ? Array.from({ length: 42 }, (_, i) => shift(month, i - weekday(month)))
    : week(day);
  const counts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const task of data.tasks)
      if (task.status !== 3 && task.due)
        counts.set(task.due, (counts.get(task.due) ?? 0) + 1);
    return counts;
  }, [data.tasks]);
  const planned = data.tasks
    .filter((t) => t.due === day)
    .sort(
      (a, b) =>
        Number(a.status === 3) - Number(b.status === 3) ||
        b.priority - a.priority,
    );
  const left = planned.filter((t) => t.status !== 3).length;
  const overdue = data.tasks
    .filter((t) => t.status !== 3 && t.due && t.due < j.today)
    .sort((a, b) => a.due.localeCompare(b.due));
  const today = data.tasks.filter((t) => t.due === j.today);
  const completed = today.filter((t) => t.status === 3).length;
  const hour = (new Date(now).getUTCHours() + 8) % 24;
  const goalProjects = data.plans
    .map((p) => ({
      ...p,
      name: data.projects.find((x) => x.id === p.project)?.name,
      list: data.tasks.filter((t) => t.project === p.project),
    }))
    .reverse();
  const alert = useMemo(
    () =>
      data.plans
        .map((p) => {
          const f = forecast(
            data.tasks.filter((t) => t.project === p.project),
            p,
            j.today,
          );
          return {
            ...p,
            ...f,
            name: data.projects.find((x) => x.id === p.project)?.name,
          };
        })
        .filter((f) => f.late || f.delay)
        .sort((a, b) => b.late - a.late)[0],
    [data, j.today],
  );
  function row(t: Task, late = false) {
    return (
      <div className="scheduleRow" key={t.id}>
        <button
          aria-label={(t.status === 3 ? "重新打开" : "完成") + t.title}
          aria-pressed={t.status === 3}
          disabled={props.busy}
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
            {data.projects.find((p) => p.id === t.project)?.name}
            {t.estimate > 0 ? " · 预计 " + t.estimate + " 分钟" : ""}
            {late ? " · " + shortDay(t.due) + " 到期" : ""}
          </small>
        </button>
        {late ? (
          <button
            className="reschedule"
            onClick={() => save({ ...t, due: j.today })}
          >
            移到今天
          </button>
        ) : (
          <span className={"priority p" + t.priority}>
            {levels[t.priority]}优先级
          </span>
        )}
      </div>
    );
  }
  return (
    <>
      {!calendar && (
        <div className="welcome">
          <div className="todayDate">
            <Sun />
            {dayName(j.today)} · 星期{weekdays[weekday(j.today)]}
          </div>
          <h1>
            {hour < 6
              ? "夜深了"
              : hour < 12
                ? "早上好"
                : hour < 18
                  ? "下午好"
                  : "晚上好"}
            ，{user}
          </h1>
          <div className="summary">
            <span>
              今日进度{" "}
              <b>
                {completed}/{today.length}
              </b>
            </span>
            <span>
              专注 <b>{j.focus.find((f) => f.day === j.today)?.minutes || 0}</b>{" "}
              分钟
            </span>
            <span>
              习惯{" "}
              <b>
                {j.habits.filter((h) => h.days.includes(j.today)).length}/
                {j.habits.length}
              </b>
            </span>
          </div>
        </div>
      )}
      {!calendar && alert && (
        <button className="risk" onClick={() => choose(alert.project)}>
          <Activity />
          <span>
            <b>
              {alert.name} · {alert.late ? alert.late + " 项逾期" : "预计延期"}
            </b>
            <small>{alert.message}</small>
          </span>
          查看计划 <ArrowUpRight />
        </button>
      )}
      <div className="dashboard">
        <div className="stack">
          <div className="panel agenda">
            <div className="panelTop">
              {calendar
                ? month.slice(0, 4) + " 年 " + Number(month.slice(5, 7)) + " 月"
                : day === j.today
                  ? "今日计划"
                  : dayName(day) + "计划"}
              <div className="period">
                <button
                  aria-label="上一页"
                  onClick={() => (calendar ? move(-1) : go(shift(day, -7)))}
                >
                  <ChevronLeft />
                </button>
                <button onClick={() => go(j.today)}>今天</button>
                <button
                  aria-label="下一页"
                  onClick={() => (calendar ? move(1) : go(shift(day, 7)))}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
            <div className={"days " + (calendar ? "month" : "")}>
              {calendar &&
                Array.from(weekdays, (x) => <small key={x}>{x}</small>)}
              {days.map((d, i) => {
                const count = counts.get(d) ?? 0;
                return (
                  <button
                    key={d}
                    title={d + " · " + count + " 项未完成"}
                    aria-label={d}
                    aria-pressed={d === day}
                    className={
                      (d === day ? "chosen " : "") +
                      (d === j.today ? "today " : "") +
                      (calendar && !d.startsWith(month.slice(0, 7))
                        ? "muted"
                        : "")
                    }
                    onClick={() => go(d)}
                  >
                    {!calendar && weekdays[i]}
                    <b>{Number(d.slice(8))}</b>
                    <i className={count ? "dot" : ""} />
                  </button>
                );
              })}
            </div>
            {calendar && (
              <h3>
                {dayName(day)} · {planned.length} 项任务
              </h3>
            )}
            <form
              className="capture"
              onSubmit={(e) => {
                e.preventDefault();
                if (!props.busy && props.quick.trim()) props.add(day);
              }}
            >
              <input
                aria-label="快速添加任务"
                placeholder="输入任务，按回车添加"
                value={props.quick}
                onChange={(e) => props.setQuick(e.target.value)}
                readOnly={props.busy}
                maxLength={80}
              />
              <select
                aria-label="快速添加到项目"
                value={props.quickProject}
                onChange={(e) => props.selectQuick(+e.target.value)}
              >
                {data.projects.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                aria-label="确认快速添加"
                disabled={props.busy || !props.quick.trim()}
              >
                <Plus />
              </button>
            </form>
            {!!planned.length && (
              <div className="dayProgress">
                <div>
                  <i
                    style={{
                      width:
                        (100 * (planned.length - left)) / planned.length + "%",
                    }}
                  />
                </div>
                <small>{left ? "剩余 " + left + " 项" : "全部完成"}</small>
              </div>
            )}
            {planned.map((t) => row(t))}
            {!data.tasks.length && !calendar ? (
              <div className="firstGoal">
                <strong>想在接下来一个月完成什么？</strong>
                <p>
                  试试“30 天内找到一份开发实习，每天 2
                  小时”。预览每天的步骤，再决定是否加入日历。
                </p>
                <button className="primary" onClick={props.onPlan}>
                  <Sparkles /> 输入目标，生成每日计划
                </button>
              </div>
            ) : (
              !planned.length && <div className="quiet">这一天还没有安排</div>
            )}
            <button className="quick" onClick={() => open(undefined, 0, day)}>
              <SlidersHorizontal />
              详细添加任务
            </button>
          </div>
          {!calendar && !!overdue.length && (
            <div className="panel">
              <div className="panelTop">已逾期 · {overdue.length}</div>
              {overdue.map((t) => row(t, true))}
            </div>
          )}
        </div>
        <div className="stack">
          <Focus {...props} />
          <Checks {...props} />
          {goalProjects.length > 0 && (
            <div className="panel">
              <div className="panelTop">
                <Activity />
                目标进度
              </div>
              {goalProjects.map((p) => {
                const complete = p.list.filter((t) => t.status === 3).length,
                  late = p.list.filter(
                    (t) => t.due && t.due < j.today && t.status !== 3,
                  ).length;
                return (
                  <button
                    key={p.project}
                    className="goalMeter"
                    onClick={() => choose(p.project)}
                  >
                    <div className="meterLine">
                      <Ring done={complete} total={p.list.length} />
                      <span>
                        {p.name}
                        <small>
                          {complete}/{p.list.length} 项已完成
                        </small>
                      </span>
                      <ArrowUpRight />
                    </div>
                    {late > 0 && (
                      <small className="danger">
                        {late} 项逾期 · 可调整排期
                      </small>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
export function Review({
  journal: j,
  data,
  user,
}: {
  journal: Journal;
  data: Data;
  user: string;
}) {
  const [offset, set] = useState(0);
  const [summary, write] = useState({ source: "", text: "" });
  const days = week(shift(j.today, offset));
  const finished = data.tasks.filter(
    (t) => t.finished && days.includes(t.finished),
  );
  const values = days.map(
    (d) => j.focus.find((f) => f.day === d)?.minutes || 0,
  );
  const total = values.reduce((a, b) => a + b, 0);
  const checks = j.habits.reduce(
    (a, h) => a + h.days.filter((d) => days.includes(d)).length,
    0,
  );
  const byTask = new Map<number | null, number>();
  for (const f of j.allocations)
    if (days.includes(f.day))
      byTask.set(f.task, (byTask.get(f.task) ?? 0) + f.minutes);
  const ranking = Array.from(byTask, ([id, minutes]) => ({
    id,
    title: data.tasks.find((t) => t.id === id)?.title || "自由专注及已删除任务",
    minutes,
  })).sort((a, b) => b.minutes - a.minutes);
  const title = days[0] + " 至 " + days[6] + " 周报";
  const report =
    title +
    "\n完成 " +
    finished.length +
    " 项任务，专注 " +
    total +
    " 分钟，习惯打卡 " +
    checks +
    " 次。\n" +
    finished.map((t) => "• " + t.title).join("\n");
  return (
    <div className="panel roomy">
      <div className="panelTop">
        <Activity />
        每周回顾
        <div className="period">
          <button aria-label="上周" onClick={() => set(offset - 7)}>
            <ChevronLeft />
          </button>
          {shortDay(days[0])} – {shortDay(days[6])}
          <button
            aria-label="下周"
            disabled={!offset}
            onClick={() => set(offset + 7)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="metrics">
        {[
          ["完成任务", finished.length, "项"],
          ["专注时间", total, "分钟"],
          ["习惯打卡", checks, "次"],
        ].map(([label, n, u]) => (
          <div key={label}>
            <small>{label}</small>
            <div>
              <b>{n}</b> {u}
            </div>
          </div>
        ))}
      </div>
      <h3>每日专注时长（分钟）</h3>
      <div className="bars">
        {values.map((v, i) => (
          <div key={i}>
            {v}
            <i
              style={{
                height: Math.max(2, (110 * v) / Math.max(1, ...values)),
              }}
            />
            {weekdays[i]}
          </div>
        ))}
      </div>
      {ranking.length > 0 && (
        <>
          <h3>时间花在了哪里</h3>
          {ranking.map((r) => (
            <div className="allocation" key={r.id ?? "free"}>
              <span>{r.title}</span>
              <b>{r.minutes} 分钟</b>
              <div>
                <i style={{ width: (r.minutes * 100) / total + "%" }} />
              </div>
            </div>
          ))}
        </>
      )}
      <h3>本周记录</h3>
      <div className="report">{report}</div>
      {j.ai && user !== "demo" && (
        <Assist
          key={report}
          mode="report"
          user={user}
          text={report}
          onResult={(text) => write({ source: report, text })}
        />
      )}
      {summary.source === report && (
        <div className="report">{summary.text}</div>
      )}
      <a
        className="download"
        href={
          "data:text/plain;charset=utf-8," +
          encodeURIComponent(
            report +
              (ranking.length
                ? "\n\n专注分布\n" +
                  ranking
                    .map((r) => r.title + " · " + r.minutes + " 分钟")
                    .join("\n")
                : "") +
              (summary.source === report ? "\n\n" + summary.text : ""),
          )
        }
        download={title + ".txt"}
      >
        下载周报
      </a>
    </div>
  );
}
