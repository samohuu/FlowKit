import type { DatabaseSync } from "node:sqlite";
const actions = {
  project: "新建项目",
  save: "保存任务",
  delete: "删除任务",
  schedule: "生成目标计划",
  batch: "手动批量排期",
  check: "更新打卡",
  habit: "添加习惯",
  dropHabit: "移除习惯",
  timer: "更新计时器",
  note: "保存笔记",
  dropNote: "移除笔记",
  rename: "修改项目名称",
  archive: "归档项目",
  restore: "恢复项目",
  reflow: "调整剩余排期",
  undo: "撤销排期调整",
};
export function record(sql: DatabaseSync, action: string) {
  if (!Object.hasOwn(actions, action)) return;
  sql
    .prepare("INSERT INTO activity(label,at) VALUES(?,?)")
    .run(actions[action as keyof typeof actions], Date.now());
  sql.exec(
    "DELETE FROM activity WHERE id <= (SELECT MAX(id)-100 FROM activity)",
  );
}
