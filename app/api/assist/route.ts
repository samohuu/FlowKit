import { currentUser } from "../../auth";
export async function POST(req: Request) {
  const fail = (message: string, status = 400) =>
    Response.json({ message }, { status });
  if (req.headers.get("content-type") !== "application/json")
    return fail("格式错误");
  const user = await currentUser();
  const input = await req.json().catch(() => null);
  if (!user || user.id === "demo" || user.id !== input?.workspace)
    return fail("需要个人账号", 403);
  const {
    FLOW_AI_MODEL: model,
    FLOW_AI_URL: url,
    FLOW_AI_KEY: key,
  } = process.env;
  if (!model || !url || !key) return fail("服务未配置", 503);
  const { mode, text } = input;
  if (
    !["plan", "report"].includes(mode) ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > (mode === "plan" ? 500 : 8000)
  )
    return fail("请输入有效内容");
  const system =
    mode === "plan"
      ? "你是个人学习教练。把目标拆成按顺序执行的具体任务，每步不超过80字，最多30步。只返回JSON字符串数组，不要Markdown。"
      : "根据用户提供的真实记录写一段简短的中文个人周报，区分事实和建议。不要虚构进度。";
  try {
    const target = new URL(url);
    if (
      target.protocol !== "https:" &&
      !(
        target.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(target.hostname)
      )
    )
      throw Error();
    const response = await fetch(target, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: text },
        ],
        max_tokens: 2000,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw Error();
    const content = (await response.json()).choices[0].message.content.trim();
    if (!content || content.length > 8000) throw Error();
    if (mode === "report") return Response.json({ content });
    const items = JSON.parse(content);
    if (
      !Array.isArray(items) ||
      !items.length ||
      items.length > 30 ||
      items.some(
        (x) =>
          typeof x !== "string" ||
          !x.trim() ||
          x.length > 80 ||
          x.includes("\n"),
      )
    )
      throw Error();
    return Response.json({ content: items.join("\n") });
  } catch {
    return fail("模型调用失败或返回格式不符，请检查配置后重试。", 502);
  }
}
