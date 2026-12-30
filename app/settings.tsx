import { useEffect, useState, useRef } from "react";
import { X, Sun, Moon, Download, ShieldCheck } from "lucide-react";
import { download } from "./exports";
import type { Data } from "./model";
import type { Journal } from "./personal";
export function Settings({
  user,
  rename,
  data,
  journal,
  close,
}: {
  user: { id: string; name: string };
  rename: (n: string) => void;
  data: Data;
  journal: Journal;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [dark, setDark] = useState(false),
    [name, setName] = useState(user.name),
    [busy, lock] = useState(false);
  const [message, report] = useState(""),
    [error, warn] = useState("");
  const [history, showHistory] = useState<
    { id: number; label: string; at: number }[]
  >([]);
  const [logStatus, status] = useState("");
  async function logs() {
    status("正在读取…");
    try {
      const res = await fetch("/api/activity", {
        headers: { "x-workspace": user.id },
        cache: "no-store",
      });
      if (!res.ok) throw Error();
      const { items } = await res.json();
      showHistory(items);
      status(items.length ? "" : "暂无操作记录");
    } catch {
      status("暂时无法读取，请重新打开。");
    }
  }
  const demo = user.id === "demo";
  useEffect(() => {
    dialog.current?.showModal();
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);
  function theme(dark: boolean) {
    setDark(dark);
    const value = dark ? "dark" : "light";
    document.documentElement.dataset.theme = value;
    document.cookie =
      "flow_theme=" + value + "; Path=/; Max-Age=31536000; SameSite=Lax";
  }
  async function update(form: HTMLFormElement, action: string) {
    const fields = Object.fromEntries(new FormData(form));
    report("");
    warn("");
    if (action === "password" && fields.password !== fields.repeat) {
      warn("两次新密码不一致");
      return;
    }
    lock(true);
    try {
      const res = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          workspace: user.id,
          name,
          oldPassword: fields.oldPassword,
          password: fields.password,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        warn(result.message);
        return;
      }
      if (action === "name") {
        rename(result.name);
        setName(result.name);
        report("昵称已保存");
      } else {
        form.reset();
        report("密码已更新，其他设备需要重新登录。");
      }
    } catch {
      warn("保存失败，请重试。");
    } finally {
      lock(false);
    }
  }
  return (
    <dialog
      className="settings"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="row">
        <h2>个人设置</h2>
        <button aria-label="关闭" disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      <h3>外观</h3>
      <div className="switches">
        <button aria-pressed={!dark} onClick={() => theme(false)}>
          <Sun />
          浅色
        </button>
        <button aria-pressed={dark} onClick={() => theme(true)}>
          <Moon />
          深色
        </button>
      </div>
      {demo ? (
        <p>你正在使用本机共享的演示空间。退出后注册，即可创建独立空间。</p>
      ) : (
        <>
          <h3>昵称</h3>
          <form
            className="inlineForm"
            onSubmit={(e) => {
              e.preventDefault();
              update(e.currentTarget, "name");
            }}
          >
            <input
              aria-label="昵称"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={16}
            />
            <button
              className="primary"
              disabled={busy || name.trim() === user.name}
            >
              保存昵称
            </button>
          </form>
          <details>
            <summary>
              <ShieldCheck />
              修改密码
            </summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                update(e.currentTarget, "password");
              }}
            >
              <input
                type="password"
                name="oldPassword"
                autoComplete="current-password"
                required
                maxLength={128}
                placeholder="当前密码"
              />
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
                placeholder="新密码，至少 8 位"
              />
              <input
                type="password"
                name="repeat"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
                placeholder="再次输入新密码"
              />
              <button className="primary" disabled={busy}>
                更新密码
              </button>
            </form>
          </details>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) void logs();
        }}
      >
        <summary>最近操作记录</summary>
        <div className="events">
          {logStatus ||
            history.map((h) => (
              <div key={h.id}>
                <span>{h.label}</span>
                <small>
                  {new Date(h.at).toLocaleString("zh-CN", {
                    timeZone: "Asia/Shanghai",
                  })}
                </small>
              </div>
            ))}
        </div>
      </details>
      <h3>个人数据</h3>
      <p>
        保存当前页面中的任务、计划、笔记、打卡和专注记录。导出文件包含个人内容，请妥善保管。
      </p>
      <button
        className="exportBtn"
        onClick={() => {
          const { projects, plans, tasks } = data;
          const { habits, notes, allocations } = journal;
          download(
            "FlowKit-" + journal.today + ".json",
            JSON.stringify(
              {
                format: "FlowKit-1",
                exported: new Date().toISOString(),
                projects,
                plans,
                tasks,
                habits,
                notes,
                allocations,
              },
              null,
              2,
            ),
            "application/json",
          );
        }}
      >
        <Download />
        导出 JSON 文件
      </button>
    </dialog>
  );
}
