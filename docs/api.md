# FlowKit 接口速查

开发服务监听 `http://127.0.0.1:3100`。以下所有路径都相对于该服务。使用同源请求，写入使用 POST 和 `Content-Type: application/json`。登录通过 HttpOnly Cookie 保持七天。除了认证接口，写入时都要在 JSON 内传入当前账号的 `workspace`。先用 GET /api 读取它。工作区标识不代替登录凭据。

## 身份与账号

| 接口 | action | 其余输入 | 成功时 |
|---|---|---|---|
| POST /api/auth | register | name 1–16 字符、email、password 8–128 位 | 创建账号及会话，返回 id |
| POST /api/auth | login | email、password | 返回 id 并设置会话 |
| POST /api/auth | demo 或 logout | 无 | 切换到演示或注销 |
| POST /api/account | name | name | 保存昵称并返回 name |
| POST /api/account | password | oldPassword、password | 验证旧密码，撤销旧会话并签发新会话 |

演示账号不提供账号修改或模型调用。当前服务面向本机，演示内容由同一服务上的访客共享。

## 任务与项目

GET /api 返回 `workspace, projects, plans, tasks`。项目中包含归档项，界面据此区分当前任务与历史统计。任务状态依次为 0 待处理、1 进行中、2 待复盘、3 已完成。优先级为 0 低、1 中、2 高。日期采用 YYYY-MM-DD 格式。

| 接口 | action | 输入与约束 |
|---|---|---|
| POST /api | project | name，1–30 字符，同一工作区内唯一 |
| POST /api | save | 新建时 id 和 version 均为 0。更新时携带当前任务对象及 note，新备注留空表示无追加。title 1–80 字符，body 最多 2000，note 最多 500。project 为项目编号，due 为空表示未排期。estimate 为 0–480 分钟，0 表示未估时。tag、cover、status、priority 使用界面定义的枚举值 |
| POST /api | delete | id、version，移除任务并保留历史专注时长 |
| POST /api/projects | rename | id、version、name |
| POST /api/projects | archive 或 restore | id、version，保留至少一个活动项目。正在计时或暂停的项目不可归档 |
| POST /api/projects | reflow | id、version、stamp、from、budget、weekdaysOnly、strategy。最后一项可选 extend、deadline、priority，默认 extend |
| POST /api/projects | undo | id、version、stamp。仅可撤销最近一次仍有效的调整 |

项目调整的 stamp 取该项目全部任务按 id 升序排列的 `[id,version]` 二元组数组，经 `JSON.stringify` 序列化。服务端复算日期，忽略客户端自行提交的日期列表。成功返回最新工作区数据。对照 [实现](../app/api/projects/route.ts) 和 [冲突测试](../tests/personal.test.mjs) 可复现并发场景。

## 预览与保存

在本机登录后，可在同源浏览器中按下面的流程理解数据传递。最后一行调用保存，执行后会新建项目。

```js
const { workspace } = await (await fetch("/api")).json()
const { journal } = await (await fetch("/api/personal")).json()
const post = async (route, fields) => {
  const res = await fetch("/api/" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workspace, ...fields })
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.message)
  return data
}
const goal = "两周学习 React，每天一小时"
const span = { day: journal.today, days: 14, minutes: 60 }
const { rows } = await post("assist", { mode: "daily", text: goal, ...span, ai: false })
console.table(rows[0])
await post("personal", { action: "schedule", goal, name: "React 实践", ...span, rows })
```

POST /api/assist 的 daily 模式接收 text、day、days、minutes 和 ai。默认走本地规划，支持 1–90 天、每天 15–480 分钟。结果为按天分组的 rows，每步包含 title、detail、minutes。确认保存时服务端再次校验每一天总时长。预留的模型功能还支持 mode 为 plan、report 时传入 text 返回 content，需单独配置。本次验收不调用外部模型。

## 个人记录

GET /api/personal 返回当前工作区、数据及 journal，包括北京时间日期、计时器版本、习惯打卡、笔记、按天与任务统计的专注时长。请求同步时可能结算到时的计时器。

| POST /api/personal 的 action | 其余输入 |
|---|---|
| schedule | 见上方示例，成功后返回 created 和工作区数据 |
| batch | project、items、day、interval。最多 30 个标题，间隔 0–30 天 |
| habit、dropHabit | 新建传 name，删除传 id |
| check | id、day、done，不能在未来打卡 |
| note | id、revision、name、body。新增时 id 和 revision 为 0，编辑时 revision 取笔记 version |
| dropNote | id、revision |
| timer | revision、mode。start 时提交 duration 和可选 task，暂停为 pause，放弃为 reset，继续沿用暂停前的任务 |

GET /api/activity 需提供 `X-Workspace` 请求头。仅返回当前空间最近 100 次任务、项目和个人记录操作的编号、动作名称及毫秒时间戳。不会将密码、任务正文、笔记内容或模型输入写入该表。

## 失败处理

| 状态码 | 含义 |
|---|---|
| 400 | 输入或业务条件不满足，包括同名计划、失效的计时器或笔记版本 |
| 401 / 403 | 登录状态或工作区不匹配，或演示身份受限 |
| 409 | 项目、任务或账号状态冲突。重新读取最新版本并检查差异 |
| 429 | 登录、注册或密码校验触发频率限制 |
| 500 / 503 | 服务异常、数据库繁忙或可选服务未配置 |
| 502 | 可选模型返回错误或无效格式 |

大部分失败响应带 message 字段。服务端意外异常统一转换为通用提示，日志只输出请求方法、路径和错误类别。
