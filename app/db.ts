import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import type { Data, Task } from "./model";

let connection: DatabaseSync;
export function db() {
  if (connection) return connection;
  mkdirSync("data", { recursive: true });
  const sql = new DatabaseSync("data/flow.db");
  sql.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS tasks(
      id INTEGER PRIMARY KEY AUTOINCREMENT, project INTEGER NOT NULL REFERENCES projects(id),
      title TEXT NOT NULL, body TEXT NOT NULL, owner INTEGER NOT NULL, tag INTEGER NOT NULL,
      status INTEGER NOT NULL, priority INTEGER NOT NULL, due TEXT NOT NULL,
      cover INTEGER DEFAULT 0, version INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, task INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
      text TEXT NOT NULL, time TEXT DEFAULT CURRENT_TIMESTAMP);
    BEGIN IMMEDIATE;`);
  try {
    if (!sql.prepare("SELECT id FROM projects LIMIT 1").get()) {
      sql.exec(
        "INSERT INTO projects VALUES (1,'产品迭代计划'),(2,'品牌设计系统'),(3,'增长与运营')",
      );
      const add = sql.prepare(
        "INSERT INTO tasks(project,title,body,owner,tag,status,priority,due,cover) VALUES(?,?,?,?,?,?,?,?,?)",
      );
      const rows: [
        string,
        string,
        number,
        number,
        number,
        number,
        number,
        number,
        number?,
      ][] = [
        [
          "新版首页视觉探索",
          "探索渐变色与山形剪影的组合，输出两套首屏设计。",
          2,
          1,
          0,
          2,
          3,
          1,
        ],
        [
          "梳理用户反馈与需求",
          "汇总近两周反馈，整理高频问题并确定优先级。",
          0,
          0,
          0,
          1,
          4,
          0,
        ],
        ["消息中心接口开发", "支持未读计数与批量标记已读。", 3, 3, 0, 0, 7, 0],
        [
          "优化移动端导航体验",
          "调整底部导航栏交互，适配小屏设备。",
          1,
          2,
          1,
          2,
          1,
          0,
        ],
        [
          "登录注册流程重构",
          "合并重复表单逻辑并补充错误提示。",
          0,
          2,
          1,
          1,
          2,
          0,
        ],
        ["设计数据概览卡片", "提供不同宽度下的布局规范。", 2, 1, 1, 0, 5, 0],
        ["开放平台 API 联调", "检查分页参数与异常返回。", 3, 3, 1, 1, 4, 0],
        [
          "新手引导插画设计",
          "完成引导页几何插画，确认配色与构图。",
          4,
          1,
          2,
          1,
          2,
          2,
        ],
        [
          "支付流程回归测试",
          "覆盖支付成功、取消与超时场景。",
          1,
          4,
          2,
          2,
          1,
          0,
        ],
        [
          "完成竞品调研报告",
          "整理三款同类产品的核心使用路径。",
          0,
          0,
          3,
          1,
          -1,
          0,
        ],
        ["搭建基础组件库", "统一按钮、输入框和弹窗样式。", 4, 2, 3, 2, -2, 0],
        ["发布版本更新公告", "同步本周新增功能和修复记录。", 2, 5, 3, 0, -3, 0],
        ["定义品牌主色与辅助色", "检查文字对比度。", 4, 1, 1, 1, 3, 2, 2],
        ["制定内容发布日历", "安排下一季度选题。", 0, 5, 0, 1, 6, 0, 3],
      ];
      for (const [
        title,
        body,
        owner,
        tag,
        status,
        priority,
        days,
        cover,
        project = 1,
      ] of rows) {
        const due = new Date(Date.now() + (days * 24 + 8) * 3600000)
          .toISOString()
          .slice(0, 10);
        add.run(project, title, body, owner, tag, status, priority, due, cover);
      }
      sql.exec(
        "INSERT INTO comments(task,text) VALUES(1,'先试试低饱和度的紫色。'),(1,'记得预留标题区域。'),(4,'补充横屏测试。'),(8,'已更新第二版。'),(10,'结论已同步到需求文档。')",
      );
    }
    sql.exec("COMMIT");
    return (connection = sql);
  } catch (e) {
    sql.exec("ROLLBACK");
    sql.close();
    throw e;
  }
}

export function read(): Data {
  const sql = db();
  const tasks = sql
    .prepare(
      `SELECT t.*, COALESCE((SELECT json_group_array(json_object('text',text,'time',time) ORDER BY id)
    FROM comments WHERE task=t.id),'[]') AS notes FROM tasks t ORDER BY t.id`,
    )
    .all();
  return {
    projects: sql
      .prepare("SELECT * FROM projects ORDER BY id")
      .all()
      .map((row) => ({ id: Number(row.id), name: String(row.name) })),
    tasks: tasks.map(
      ({ notes, ...row }) =>
        ({ ...row, comments: JSON.parse(String(notes)) }) as Task,
    ),
  };
}
