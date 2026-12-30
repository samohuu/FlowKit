"use client";
import { Analytics, Gallery } from "./insights";
import { LayoutGrid, ChartSpline } from "lucide-react";
import { ProjectTools, Archived } from "./project-tools";
import { Settings } from "./settings";
import { Settings2 } from "lucide-react";
import { Plan, Habits, Notes, Review } from "./planner";
import { useJournal } from "./use-journal";
import { timerText, remainingSeconds, type Journal } from "./personal";
import {
  Archive,
  Target,
  Timer,
  Sun,
  Flame,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { RouteView } from "./daily-goals";
import { Goals } from "./goals";

import { useMemo, useState, useRef, useEffect } from "react";
import {
  Layers,
  SquareCheckBig,
  ChartNoAxesColumn,
  Plus,
  PanelLeft,
  ChevronRight,
  Search,
  Columns3,
  List,
  SlidersHorizontal,
  CalendarDays,
  MessageSquare,
  Flag,
  X,
  Trash2,
} from "lucide-react";
import { type Data, type Task, states, tags, levels } from "./model";

const views = ["看板", "列表", "统计", "每日计划"];
const icons = [Columns3, List, ChartNoAxesColumn, CalendarDays];
const colors = ["#8793a6", "#7161ed", "#eb9d28", "#28b483"];
const date = (s: string) =>
  s ? Number(s.slice(5, 7)) + "月" + Number(s.slice(8)) + "日" : "无期限";
const code = (id: number) => "FL-" + String(id).padStart(3, "0");
function Avatar({ id, people }: { id: number; people: string[] }) {
  return (
    <span title={people[id]} className={"avatar a" + id}>
      {people[id][0]}
    </span>
  );
}
export default function Board({
  initial,
  journal: initialJournal,
  user: originalUser,
}: {
  initial: Data;
  journal: Journal;
  user: { id: string; name: string };
}) {
  const [user, profile] = useState(originalUser),
    [settings, configure] = useState(false);
  const people = [user.name];
  const noteGuard = useRef(false);
  const [goals, setGoals] = useState(false);
  const [preset, selectPreset] = useState("");
  const pages = [
    "全部任务",
    "我的一天",
    "计划日历",
    "习惯打卡",
    "我的笔记",
    "每周回顾",
    "数据分析",
    "模板中心",
  ];
  const menu = [
    Sun,
    SquareCheckBig,
    CalendarDays,
    Flame,
    BookOpen,
    ChartNoAxesColumn,
    ChartSpline,
    LayoutGrid,
  ];
  const [all, setData] = useState(initial),
    [archive, showArchive] = useState(false);
  const data = useMemo(() => {
    const projects = all.projects.filter((p) => !p.archived);
    const active = new Set(projects.map((p) => p.id));
    return {
      ...all,
      projects,
      plans: all.plans.filter((p) => active.has(p.project)),
      tasks: all.tasks.filter((t) => active.has(t.project)),
    };
  }, [all]);
  const retired = all.projects.filter((p) => p.archived);
  const [project, setProject] = useState(-1),
    [requestedView, setView] = useState<number | null>(null);
  const [query, setQuery] = useState(""),
    [tagFilter, setTagFilter] = useState(-1),
    [priority, setPriority] = useState(-1);
  const [filter, setFilter] = useState(false),
    [side, setSide] = useState(false),
    [hover, setHover] = useState(-1);
  const [draft, setDraft] = useState<Task | null>(null),
    [creating, setCreating] = useState(false);
  const [note, setNote] = useState(""),
    [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    search = useRef<HTMLInputElement>(null);
  const tools = useJournal(initialJournal, user.id, setData);
  const { journal, sync } = tools;
  const [quick, setQuick] = useState("");
  const [preferred, selectQuick] = useState(
    initial.projects.find((p) => p.name === "学习计划")?.id ??
      initial.projects[0].id,
  );
  const quickProject = data.projects.some((p) => p.id === preferred)
    ? preferred
    : data.projects[0].id;
  const [completion, announce] = useState("");
  const lastTimer = useRef(journal.timer);
  useEffect(() => {
    const last = lastTimer.current;
    if (
      last.end &&
      last.end <= journal.now &&
      !journal.timer.end &&
      !journal.timer.remaining
    ) {
      announce("已完成 " + last.duration + " 分钟专注");
    }
    lastTimer.current = journal.timer;
  }, [journal]);
  useEffect(() => {
    if (!completion) return;
    const timeout = setTimeout(() => announce(""), 7000);
    return () => clearTimeout(timeout);
  }, [completion]);
  const current = data.projects.find((p) => p.id === project);
  useEffect(() => {
    if (project > 0 && !current) choose(-1);
  }, [project, current]);
  const plan = data.plans.find((p) => p.project === project);
  const view = requestedView ?? (plan ? 3 : 0);
  const scope = data.tasks.filter((t) =>
    project > 0 ? t.project === project : true,
  );
  const tasks = scope.filter(
    (t) =>
      (tagFilter < 0 || t.tag === tagFilter) &&
      (priority < 0 || t.priority === priority) &&
      [t.title, t.body, tags[t.tag], code(t.id)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const groups = states.map((_, i) => tasks.filter((t) => t.status === i));
  function clear() {
    setTagFilter(-1);
    setPriority(-1);
    setQuery("");
    setFilter(false);
  }
  function choose(id: number) {
    tools.warn("");
    setProject(id);
    clear();
    setView(null);
    setSide(false);
    setMessage("");
    window.scrollTo(0, 0);
  }
  function close() {
    dialog.current?.close();
    setDraft(null);
    setCreating(false);
    setMessage("");
  }
  function createTask(status: number, due: string): Task {
    return {
      id: 0,
      version: 0,
      project: project > 0 ? project : quickProject,
      status,
      title: "",
      body: "",
      tag: 6,
      priority: 1,
      due,
      estimate: 0,
      cover: 0,
      comments: [],
    };
  }
  function open(
    t?: Task,
    status = 0,
    due = project === -1 || project === -2 ? journal.today : "",
  ) {
    setDraft(t ?? createTask(status, due));
    setNote("");
    setMessage("");
    dialog.current?.showModal();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k" && !dialog.current?.open) {
        e.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  async function send(action: string, t?: Task, quickAdd = false) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...t,
          workspace: user.id,
          action,
          name,
          note: t === draft ? note : "",
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          location.reload();
          return;
        }
        if (res.status === 409) {
          const snapshot = await (await fetch("/api")).json();
          if (snapshot.workspace !== user.id) {
            location.reload();
            return;
          }
          setData(snapshot);
        }
        setMessage(result.message);
        return;
      }
      if (
        action === "save" &&
        t?.status === 3 &&
        t.id &&
        data.tasks.find((x) => x.id === t.id)?.status !== 3
      ) {
        const rest = result.tasks.filter(
          (x: Task) => x.project === t.project && x.status !== 3,
        );
        announce(
          !rest.length
            ? "目标达成！这个项目的任务已全部完成。"
            : !rest.some((x: Task) => x.due === journal.today) &&
                t.due === journal.today
              ? "今天的项目任务已全部完成"
              : "已完成 · " + t.title,
        );
      }
      setData(result);
      if (quickAdd) {
        setQuick("");
        return;
      }
      close();
      if (result.created) choose(result.created);
      else if (t && !t.id) {
        clear();
        if (project > 0 && project !== t.project) choose(t.project);
      }
    } catch {
      setMessage("保存失败，请检查服务后重试");
    } finally {
      setBusy(false);
    }
  }
  function card(t: Task) {
    return (
      <button
        className={"card " + (t.status === 3 ? "done" : "")}
        key={t.id}
        draggable={!busy && view === 0}
        onDragStart={(e) => e.dataTransfer.setData("text/plain", String(t.id))}
        onDragEnd={() => setHover(-1)}
        onClick={() => open(t)}
      >
        {t.cover > 0 && view === 0 && <div className={"cover c" + t.cover} />}
        <div className="meta">
          <span className={"tag t" + t.tag}>{tags[t.tag]}</span>
          <small>{code(t.id)}</small>
          <Flag
            size={14}
            className={"flag p" + t.priority}
            aria-label={levels[t.priority] + "优先级"}
            fill="currentColor"
          />
        </div>
        <strong>{t.title}</strong>
        {view === 1 && (
          <span style={{ color: colors[t.status] }}>{states[t.status]}</span>
        )}
        <div className="foot">
          <CalendarDays size={14} />
          {date(t.due)}
          {!!t.comments.length && (
            <>
              <MessageSquare size={14} />
              {t.comments.length}
            </>
          )}
        </div>
      </button>
    );
  }
  const warn = message && (
    <p role="alert" onClick={() => setMessage("")}>
      {message}
    </p>
  );
  return (
    <div className={side ? "shell toggle" : "shell"}>
      {side && (
        <button
          className="shade"
          aria-label="收起菜单"
          onClick={() => setSide(false)}
        />
      )}
      <aside>
        <div className="brand">
          <i>
            <Layers size={23} />
          </i>
          FlowKit
        </div>
        <h4>个人空间</h4>
        {[1, 0, 2, 3, 4, 5, 6, 7].map((num, i) => {
          const Icon = menu[i];
          return (
            <button
              key={num}
              className={project === -num ? "selected" : ""}
              onClick={() => choose(-num)}
            >
              <Icon />
              {pages[num]}
              {!num && (
                <small>{data.tasks.filter((t) => t.status !== 3).length}</small>
              )}
            </button>
          );
        })}
        <h4>
          我的项目
          <button
            aria-label="新建项目"
            onClick={() => {
              setName("");
              setMessage("");
              setCreating(true);
              dialog.current?.showModal();
            }}
          >
            <Plus />
          </button>
        </h4>
        {[...data.projects]
          .sort(
            (a, b) =>
              Number(data.plans.some((x) => x.project === b.id)) -
              Number(data.plans.some((x) => x.project === a.id)),
          )
          .map((p) => (
            <button
              key={p.id}
              className={"project " + (p.id === project ? "active" : "")}
              onClick={() => choose(p.id)}
            >
              {data.plans.some((x) => x.project === p.id) ? (
                <Target />
              ) : (
                <b style={{ background: colors[((p.id - 1) % 3) + 1] }} />
              )}
              {p.name}
            </button>
          ))}
        {!!retired.length && (
          <button onClick={() => showArchive(true)}>
            <Archive />
            已归档<small>{retired.length}</small>
          </button>
        )}
        <button
          className="settingsBtn"
          onClick={() => {
            setSide(false);
            configure(true);
          }}
        >
          <Settings2 />
          个人设置
        </button>
        <div className="account">
          <Avatar people={people} id={0} />
          <div>
            {user.name}
            <small>{user.id === "demo" ? "共享演示" : "个人工作区"}</small>
          </div>
          <button
            className="logout"
            onClick={async () => {
              if (
                noteGuard.current &&
                !confirm("笔记尚未保存，放弃修改并退出？")
              )
                return;
              try {
                const res = await fetch("/api/auth", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "logout" }),
                });
                if (res.ok) {
                  noteGuard.current = false;
                  location.reload();
                  return;
                }
              } catch {}
              setMessage("退出失败，请重试");
            }}
          >
            退出
          </button>
        </div>
      </aside>
      {settings && (
        <Settings
          data={all}
          journal={journal}
          user={user}
          rename={(name) => profile({ ...user, name })}
          close={() => configure(false)}
        />
      )}
      {archive && (
        <Archived
          projects={retired}
          workspace={user.id}
          close={() => showArchive(false)}
          restore={(data, id) => {
            setData(data);
            choose(id);
          }}
        />
      )}
      <main>
        <header>
          <button aria-label="切换侧栏" onClick={() => setSide(!side)}>
            <PanelLeft />
          </button>
          <span>个人空间</span>
          <ChevronRight size={14} />
          <strong className="pageName">
            {current?.name || pages[-project]}
          </strong>
          {(journal.timer.end > 0 || journal.timer.remaining > 0) && (
            <button
              className="liveTimer"
              onClick={() => {
                if (project !== -1 && project !== -2) choose(-1);
                requestAnimationFrame(() =>
                  document
                    .querySelector(".focus")
                    ?.scrollIntoView({ block: "center" }),
                );
              }}
              aria-label="回到专注计时"
            >
              <Timer />
              {journal.timer.remaining ? <small>暂停</small> : null}
              {timerText(remainingSeconds(journal.timer, tools.now))}
            </button>
          )}
          <label className="search">
            <Search size={17} />
            <input
              ref={search}
              type="search"
              placeholder="搜索任务"
              value={query}
              onChange={(e) => {
                if (project < 0) choose(0);
                setQuery(e.target.value);
              }}
            />
            <kbd>Ctrl K</kbd>
          </label>
          <button
            className="profileIcon"
            aria-label="打开个人设置"
            onClick={() => configure(true)}
          >
            <Avatar people={people} id={0} />
          </button>
          <button
            className="goals"
            onClick={() => {
              tools.warn("");
              setGoals(true);
            }}
          >
            <Sparkles />
            目标规划
          </button>
        </header>
        <section className={project < 0 ? "personal" : ""}>
          {tools.error && (
            <p role="alert" onClick={() => tools.warn("")}>
              {tools.error}
            </p>
          )}
          {!draft && !creating && warn}
          {completion && (
            <button
              className="focusNotice"
              role="status"
              onClick={() => announce("")}
            >
              {completion} <X />
            </button>
          )}
          <div hidden={project !== -4}>
            <Notes guard={noteGuard} {...tools} visible={project === -4} />
          </div>
          {project === -1 || project === -2 ? (
            <Plan
              key={project}
              {...tools}
              user={user.name}
              onPlan={() => {
                tools.warn("");
                setGoals(true);
              }}
              choose={choose}
              calendar={project === -2}
              data={data}
              open={open}
              save={(t) => send("save", t)}
              busy={busy}
              quick={quick}
              setQuick={setQuick}
              quickProject={quickProject}
              selectQuick={selectQuick}
              add={(day) =>
                send(
                  "save",
                  { ...createTask(0, day), title: quick.trim() },
                  true,
                )
              }
            />
          ) : project === -7 ? (
            <Gallery
              select={(value) => {
                selectPreset(value);
                setGoals(true);
              }}
            />
          ) : project === -6 ? (
            <Analytics
              demo={user.id === "demo"}
              data={all}
              journal={journal}
              choose={choose}
            />
          ) : project === -3 ? (
            <Habits {...tools} />
          ) : project === -4 ? null : project === -5 ? (
            <Review user={user.id} journal={journal} data={all} />
          ) : (
            <>
              <div className="heading">
                <h1>{current?.name || pages[0]}</h1>
                {current && (
                  <ProjectTools
                    key={current.id + "-" + current.version}
                    project={current}
                    workspace={user.id}
                    plan={plan}
                    tasks={scope}
                    today={journal.today}
                    onChange={(next, archived) => {
                      setData(next);
                      choose(archived ? -1 : current.id);
                    }}
                  />
                )}
                <button className="primary" onClick={() => open()}>
                  <Plus />
                  新建任务
                </button>
              </div>
              <div className="tabs">
                {(plan ? [3, 0, 1, 2] : [0, 1, 2]).map((i) => {
                  const v = views[i];
                  const Icon = icons[i];
                  return (
                    <button
                      key={v}
                      className={view === i ? "on" : ""}
                      onClick={() => setView(i)}
                    >
                      <Icon />
                      {v}
                    </button>
                  );
                })}
                <button className="filter" onClick={() => setFilter(!filter)}>
                  <SlidersHorizontal />
                  筛选{(tagFilter >= 0 || priority >= 0) && " •"}
                </button>
              </div>
              {filter && (
                <div className="filters">
                  {[tags, levels].map((arr, i) => (
                    <select
                      key={i}
                      aria-label={i ? "优先级" : "标签"}
                      value={i ? priority : tagFilter}
                      onChange={(e) =>
                        (i ? setPriority : setTagFilter)(+e.target.value)
                      }
                    >
                      <option value="-1">
                        {i ? "全部优先级" : "全部标签"}
                      </option>
                      {arr.map((x, j) => (
                        <option key={x} value={j}>
                          {x}
                        </option>
                      ))}
                    </select>
                  ))}
                  <button onClick={clear}>清除</button>
                </div>
              )}

              {!tasks.length && (
                <div className="empty">
                  {scope.length ? (
                    <button onClick={clear}>没有匹配的任务，清除筛选</button>
                  ) : (
                    <button onClick={() => open()}>创建第一条任务</button>
                  )}
                </div>
              )}
              {view === 3 && plan ? (
                <RouteView
                  key={project + "-" + current?.version}
                  plan={plan}
                  today={journal.today}
                  tasks={tasks}
                  allTasks={scope}
                  open={open}
                  busy={busy}
                  save={(t) => send("save", t)}
                />
              ) : view === 0 ? (
                <div className="board">
                  {groups.map((group, i) => (
                    <div
                      className={"lane " + (hover === i ? "over" : "")}
                      key={i}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setHover(i);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setHover(-1);
                        const t = tasks.find(
                          (x) =>
                            x.id ===
                            Number(e.dataTransfer.getData("text/plain")),
                        );
                        if (t && t.status !== i)
                          send("save", { ...t, status: i });
                      }}
                    >
                      <div className="laneTitle">
                        <b style={{ background: colors[i] }} />
                        {states[i]}
                        <small>{group.length}</small>
                        <button
                          aria-label={"添加" + states[i] + "任务"}
                          onClick={() => open(undefined, i)}
                        >
                          <Plus />
                        </button>
                      </div>
                      {group.map(card)}
                      <button
                        className="add"
                        onClick={() => open(undefined, i)}
                      >
                        <Plus />
                        添加任务
                      </button>
                    </div>
                  ))}
                </div>
              ) : view === 1 ? (
                <div className="list">{tasks.map(card)}</div>
              ) : (
                <div className="stats">
                  <h2>任务进度 · 共 {tasks.length} 项</h2>
                  {groups.map((g, i) => (
                    <div key={i}>
                      {states[i]} · {g.length} 项 (
                      {Math.round((g.length * 100) / (tasks.length || 1))}%)
                      <div className="track">
                        <div
                          style={{
                            width: (g.length * 100) / (tasks.length || 1) + "%",
                            background: colors[i],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}{" "}
        </section>
        {goals && (
          <Goals
            preset={preset}
            data={data}
            user={user.id}
            sync={sync}
            journal={journal}
            pending={tools.pending}
            error={tools.error}
            close={() => {
              selectPreset("");
              setGoals(false);
            }}
            choose={choose}
          />
        )}
      </main>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) close();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (creating) send("project");
            else if (draft) send("save", draft);
          }}
        >
          <div className="row">
            <h2>
              {creating ? "新建项目" : draft?.id ? code(draft.id) : "新建任务"}
            </h2>
            <button
              type="button"
              aria-label="关闭"
              disabled={busy}
              onClick={close}
            >
              <X />
            </button>
          </div>
          {creating && (
            <input
              required
              placeholder="项目名称"
              maxLength={30}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          {draft && (
            <>
              <input
                required
                placeholder="任务标题"
                maxLength={80}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              <textarea
                placeholder="任务描述"
                maxLength={2000}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
              <div className="fields">
                {(
                  [
                    ["status", "状态", states],

                    ["tag", "标签", tags],
                    ["priority", "优先级", levels],
                    ["cover", "封面", ["无", "暮色山谷", "几何空间"]],
                  ] as const
                ).map(([k, title, options]) => (
                  <label key={k}>
                    {title}
                    <select
                      value={draft[k]}
                      onChange={(e) =>
                        setDraft({ ...draft, [k]: +e.target.value })
                      }
                    >
                      {options.map((x, i) => (
                        <option key={x} value={i}>
                          {x}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <label>
                  预计分钟（可选）
                  <input
                    type="number"
                    min={0}
                    max={480}
                    value={draft.estimate || ""}
                    placeholder="未设置"
                    onChange={(e) =>
                      setDraft({ ...draft, estimate: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  截止日期
                  <input
                    type="date"
                    value={draft.due}
                    onChange={(e) =>
                      setDraft({ ...draft, due: e.target.value })
                    }
                  />
                </label>
                <label>
                  所属项目
                  <select
                    value={draft.project}
                    onChange={(e) =>
                      setDraft({ ...draft, project: +e.target.value })
                    }
                  >
                    {data.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {draft.comments.map((c, i) => (
                <div key={i} className="comment">
                  <small>
                    {new Date(c.time.replace(" ", "T") + "Z").toLocaleString(
                      "zh-CN",
                    )}
                  </small>
                  {c.text}
                </div>
              ))}
              <input
                maxLength={500}
                placeholder="添加任务备注"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </>
          )}
          {warn}
          {draft?.id &&
          data.tasks.find((t) => t.id === draft.id)?.version !==
            draft.version ? (
            <button
              type="button"
              className="goals"
              onClick={() => {
                setDraft({ ...draft, id: 0, version: 0, comments: [] });
                setMessage("");
              }}
            >
              将当前修改另存为新任务
            </button>
          ) : null}
          <div className="row">
            {!!draft?.id && (
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => {
                  if (confirm("确认删除这条任务和所有备注？"))
                    send("delete", draft);
                }}
              >
                <Trash2 />
                删除
              </button>
            )}
            <button
              className="primary"
              disabled={
                busy ||
                !!(
                  draft?.id &&
                  data.tasks.find((t) => t.id === draft.id)?.version !==
                    draft.version
                )
              }
            >
              {creating ? "创建项目" : "保存任务"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
