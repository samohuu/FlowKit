import { DailyGoals } from "./daily-goals";
import { useState, useRef, useEffect } from "react";
import { Sparkles, X } from "lucide-react";
import type { Data } from "./model";
import { type Update, type Journal, shift, validDate } from "./personal";
export function Assist({
  user,
  mode,
  text,
  onResult,
}: {
  user: string;
  mode: string;
  text: string;
  onResult: (s: string) => void;
}) {
  const [pending, set] = useState(false),
    [error, warn] = useState("");
  async function run() {
    if (
      !confirm(
        "将把" +
          (mode === "plan"
            ? "输入的目标"
            : "下方周报的统计数据与已完成任务标题") +
          "发送给配置的模型服务，可能产生费用。继续吗？",
      )
    )
      return;
    set(true);
    warn("");
    try {
      const res = await fetch("/api/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace: user, mode, text }),
      });
      const result = await res.json();
      if (!res.ok) warn(result.message);
      else onResult(result.content);
    } catch {
      warn("连接失败，请稍后再试");
    } finally {
      set(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="goals"
        disabled={pending || !text.trim()}
        onClick={run}
      >
        <Sparkles />
        {pending
          ? "正在生成…"
          : mode === "plan"
            ? "AI 起草步骤"
            : "AI 总结本周"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Goals({
  preset,
  user,
  data,
  journal,
  sync,
  close,
  choose,
  error,
  pending,
}: {
  preset: string;
  user: string;
  data: Data;
  journal: Journal;
  sync: Update;
  close: () => void;
  choose: (id: number) => void;
  error: string;
  pending: boolean;
}) {
  const [manual, switchMode] = useState(false);
  const [project, select] = useState(data.projects[0].id),
    [text, set] = useState(""),
    [day, pick] = useState(journal.today),
    [interval, gap] = useState(1),
    [goal, edit] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const items = text
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const ok =
    items.length <= 30 &&
    items.every((x) => x.length <= 80) &&
    validDate(day) &&
    Number.isInteger(interval) &&
    interval >= 0 &&
    interval <= 30;
  return (
    <dialog
      className={manual ? "" : "goalDialog"}
      aria-label="目标规划与排期"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) close();
      }}
    >
      <div className="goalHead">
        <div>
          <button
            className={!manual ? "activeMode" : ""}
            onClick={() => switchMode(false)}
            disabled={pending}
          >
            <Sparkles />
            目标规划
          </button>
          <button
            disabled={pending}
            className={manual ? "activeMode" : ""}
            onClick={() => switchMode(true)}
          >
            手动排期
          </button>
        </div>
        <button aria-label="关闭" disabled={pending} onClick={close}>
          <X />
        </button>
      </div>
      <div hidden={manual}>
        <DailyGoals
          preset={preset}
          {...{ data, journal, user, sync, close, choose, error, pending }}
        />
      </div>
      {manual && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await sync({ action: "batch", items, project, day, interval })
            ) {
              choose(project);
              close();
            }
          }}
        >
          {journal.ai && user !== "demo" && (
            <>
              <input
                placeholder="希望达成什么目标？"
                value={goal}
                onChange={(e) => edit(e.target.value)}
                maxLength={500}
              />
              <Assist
                mode="plan"
                user={user}
                text={goal}
                onResult={(s) => set((old) => (old ? old + "\n" + s : s))}
              />
            </>
          )}
          <label>
            任务步骤 · 每行一项
            <textarea
              required
              rows={5}
              placeholder={"确定简历结构\n补充项目经历\n检查拼写和排版"}
              value={text}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <label>
            所属项目
            <select value={project} onChange={(e) => select(+e.target.value)}>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="fields">
            <label>
              开始日期
              <input
                type="date"
                required
                value={day}
                onChange={(e) => pick(e.target.value)}
              />
            </label>
            <label>
              间隔天数
              <input
                type="number"
                required
                min={0}
                max={30}
                value={interval}
                onChange={(e) => gap(Number(e.target.value))}
              />
            </label>
          </div>
          {ok ? (
            items.map((item, i) => (
              <div className="previewStep" key={i}>
                <small>{shift(day, interval * i)}</small> {item}
              </div>
            ))
          ) : (
            <small>最多 30 步，每步最多 80 字，请检查日期和间隔。</small>
          )}
          {error && <div role="alert">{error}</div>}
          <button
            className="primary"
            disabled={pending || !items.length || !ok}
          >
            创建 {items.length} 项任务
          </button>
        </form>
      )}
    </dialog>
  );
}
