import { useState, useEffect, useRef } from "react";
import {
  Archive,
  CalendarClock,
  Download,
  ChevronRight,
  Ellipsis,
  FolderClosed,
  Pencil,
  RotateCcw,
  X,
  ArrowRight,
  Clock3,
} from "lucide-react";
import type { Project, Data, Task, GoalPlan } from "./model";
import { propose, taskStamp } from "./reschedule";
import { calendarText, download } from "./exports";
import { shift, shortDay } from "./personal";

type Mode = "options" | "rename" | "archive" | "reflow" | "undo";
type Props = {
  today: string;
  workspace: string;
  project: Project;
  plan?: GoalPlan;
  tasks: Task[];
  onChange: (data: Data, archive: boolean) => void;
};
export function ProjectTools({
  today,
  workspace,
  project,
  plan,
  tasks,
  onChange,
}: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [mode, show] = useState<Mode>("options"),
    [name, rename] = useState(project.name);
  const [from, pick] = useState(
      plan && plan.start > today ? plan.start : today,
    ),
    [budget, setBudget] = useState(plan?.minutes ?? 120),
    [weekdaysOnly, skip] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, warn] = useState("");
  const proposal =
    mode === "reflow"
      ? propose(tasks, { from, budget, weekdaysOnly }, today)
      : null;
  function open(next: Mode) {
    warn("");
    show(next);
    rename(project.name);
    if (!modal.current?.open) modal.current?.showModal();
  }
  async function save() {
    if (busy) return;
    setBusy(true);
    warn("");
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace,
          id: project.id,
          version: project.version,
          stamp: taskStamp(tasks),
          action: mode,
          name,
          from,
          budget,
          weekdaysOnly,
        }),
      });
      const result = await res.json();
      if (res.status === 401) {
        location.reload();
        return;
      }
      if (!res.ok) {
        warn(result.message);
        return;
      }
      modal.current?.close();
      show("options");
      onChange(result, mode === "archive");
    } catch {
      warn("未能保存，请检查本地服务。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="projectMore"
        aria-label="项目选项"
        title="项目选项"
        onClick={() => open("options")}
      >
        <Ellipsis />
      </button>
      {plan && (
        <button className="reflowBtn" onClick={() => open("reflow")}>
          <CalendarClock />
          调整排期
        </button>
      )}
      <dialog
        ref={modal}
        className="manage"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => show("options")}
      >
        <div className="row">
          <h2>
            {
              {
                options: project.name,
                rename: "修改项目名称",
                archive: "归档项目",
                reflow: "调整剩余计划",
                undo: "撤销上次重排",
              }[mode]
            }
          </h2>
          <button
            aria-label="关闭"
            disabled={busy}
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
        </div>
        {mode === "options" ? (
          <div className="optionList">
            <button onClick={() => open("rename")}>
              <Pencil />
              修改名称
              <ChevronRight />
            </button>
            {plan && (
              <button onClick={() => open("reflow")}>
                <CalendarClock />
                调整排期
                <ChevronRight />
              </button>
            )}
            {plan?.canUndo === 1 && (
              <button onClick={() => open("undo")}>
                <RotateCcw />
                撤销上次重排
                <ChevronRight />
              </button>
            )}
            <button
              disabled={!tasks.some((t) => t.due)}
              onClick={() =>
                download(
                  project.name + ".ics",
                  calendarText(tasks, workspace),
                  "text/calendar;charset=utf-8",
                )
              }
            >
              <Download />
              导出日历文件{" "}
              <small>已排期的 {tasks.filter((t) => t.due).length} 项</small>
            </button>
            <button onClick={() => open("archive")}>
              <Archive />
              归档项目
              <ChevronRight />
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            {mode === "rename" && (
              <input
                aria-label="项目名称"
                required
                value={name}
                onChange={(e) => rename(e.target.value)}
                maxLength={30}
              />
            )}
            {mode === "archive" && (
              <p>
                归档后，“{project.name}
                ”会从日历、待办和侧栏中隐藏。所有任务和历史统计都会保留，可在“已归档”中恢复。
              </p>
            )}
            {mode === "undo" && (
              <p>
                恢复上次重排前的日期和每日预算。若任务已经修改，系统会停止恢复以保留新进度。
              </p>
            )}
            {mode === "reflow" && plan && (
              <>
                <div className="fields">
                  <label>
                    从哪天开始
                    <input
                      type="date"
                      min={today}
                      required
                      value={from}
                      onChange={(e) => pick(e.target.value)}
                    />
                  </label>
                  <label>
                    每天可用分钟
                    <input
                      type="number"
                      min={15}
                      max={480}
                      required
                      value={budget || ""}
                      onChange={(e) => setBudget(+e.target.value)}
                    />
                  </label>
                </div>
                <label className="askModel">
                  <input
                    type="checkbox"
                    checked={weekdaysOnly}
                    onChange={(e) => skip(e.target.checked)}
                  />
                  周六、周日不安排新任务
                </label>
                <small>
                  仅重排本项目内有日期的未完成任务。保留顺序和已完成项，未估时任务按
                  25 分钟计算。
                </small>
                {typeof proposal === "string" ? (
                  <div role="alert">{proposal}</div>
                ) : (
                  proposal && (
                    <>
                      <div className="planInfo">
                        <b>预计结束于 {proposal.end}</b>
                        <div>
                          <Clock3 />
                          {proposal.effort} 分钟 · {proposal.moves.length}{" "}
                          项调整{" "}
                          <span>原定 {shift(plan.start, plan.days - 1)}</span>
                        </div>
                      </div>
                      <div className="moves">
                        {proposal.moves.map((m) => (
                          <div key={m.id}>
                            <span>
                              {tasks.find((t) => t.id === m.id)?.title}
                            </span>
                            <small>
                              {shortDay(m.before)} <ArrowRight />{" "}
                              {shortDay(m.after)}
                            </small>
                          </div>
                        ))}
                      </div>
                      {!proposal.moves.length && budget === plan.minutes && (
                        <small>当前安排已符合条件，无需变动。</small>
                      )}
                    </>
                  )
                )}
              </>
            )}
            {error && <div role="alert">{error}</div>}
            <div className="row">
              <button
                type="button"
                disabled={busy}
                onClick={() => modal.current?.close()}
              >
                取消
              </button>
              <button
                className="primary"
                disabled={
                  busy ||
                  typeof proposal === "string" ||
                  !!(
                    proposal &&
                    !proposal.moves.length &&
                    budget === plan?.minutes
                  )
                }
              >
                {
                  {
                    reflow: "确认调整",
                    rename: "保存名称",
                    undo: "确认撤销",
                    archive: "确认归档",
                  }[mode]
                }
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

export function Archived({
  projects,
  workspace,
  restore,
  close,
}: {
  projects: Project[];
  workspace: string;
  restore: (d: Data, id: number) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const [error, warn] = useState(""),
    [busy, lock] = useState(false);
  async function recover(p: Project) {
    lock(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "restore",
          id: p.id,
          version: p.version,
          workspace,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        restore(data, p.id);
        close();
      } else warn(data.message);
    } catch {
      warn("恢复失败，请重试。");
    } finally {
      lock(false);
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className="manage"
    >
      <div className="row">
        <h2>已归档</h2>
        <button aria-label="关闭" disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      <div className="optionList">
        {projects.map((p) => (
          <button disabled={busy} key={p.id} onClick={() => recover(p)}>
            <FolderClosed />
            {p.name}
            <small>恢复项目</small>
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
