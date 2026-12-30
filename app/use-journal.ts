import { useEffect, useState, useRef } from "react";
import { dayKey, type Journal, type Changes } from "./personal";
import type { Data } from "./model";
export function useJournal(
  initial: Journal,
  workspace: string,
  setData: (d: Data) => void,
) {
  const [journal, set] = useState(initial),
    [now, tick] = useState(initial.now),
    [error, warn] = useState(""),
    [pending, lock] = useState(false);
  const loading = useRef(false),
    offset = useRef<number | null>(null);
  async function sync(
    changes?: Changes,
    onCreated?: (project: number) => void,
  ) {
    if (loading.current) {
      if (changes) warn("正在同步，请稍后重试");
      return false;
    }
    loading.current = true;
    if (changes) {
      lock(true);
      warn("");
    }
    try {
      const res = await fetch(
        "/api/personal",
        changes
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...changes, workspace }),
            }
          : { cache: "no-store" },
      );
      const result = await res.json();
      if (!res.ok && !result.workspace && res.status !== 401) {
        warn(result.message || "同步失败");
        return false;
      }
      if (result.workspace !== workspace) {
        location.reload();
        return false;
      }
      set(result.journal);
      offset.current = result.journal.now - Date.now();
      tick(result.journal.now);
      if (result.data) setData(result.data);
      if (result.created) onCreated?.(result.created);
      if (!res.ok) warn(result.message);
      else if (!changes) warn("");
      return res.ok;
    } catch {
      warn("同步失败，请检查连接并重试");
      return false;
    } finally {
      loading.current = false;
      lock(false);
    }
  }
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void sync();
    };
    const interval = setInterval(() => {
      const clock = Date.now() + (offset.current ?? 0);
      if (
        journal.timer.end ||
        Math.floor(clock / 60000) !== Math.floor((clock - 1000) / 60000)
      )
        tick(clock);
      if (
        (journal.timer.end && journal.timer.end <= clock) ||
        dayKey(clock) !== journal.today
      )
        void sync();
    }, 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [journal]);
  return { journal, now, error, pending, sync, warn };
}
