export const states = ["待处理", "进行中", "待复盘", "已完成"];
export const tags = [
  "产品",
  "设计",
  "前端",
  "后端",
  "测试",
  "运营",
  "学习",
  "求职",
  "生活",
  "阅读",
  "健康",
  "其他",
];
export const levels = ["低", "中", "高"];
export type Task = {
  id: number;
  project: number;
  title: string;
  body: string;
  phase?: number | null;
  finished?: string | null;
  tag: number;
  status: number;
  priority: number;
  due: string;
  estimate: number;
  cover: number;
  version: number;
  comments: { text: string; time: string }[];
};
export type Project = {
  id: number;
  name: string;
  archived: number;
  version: number;
};
export type GoalPlan = {
  project: number;
  goal: string;
  canUndo: number;
  weekdaysOnly: number;
  start: string;
  days: number;
  minutes: number;
};
export type Data = { plans: GoalPlan[]; projects: Project[]; tasks: Task[] };
