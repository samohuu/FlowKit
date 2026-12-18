"use client";
import { useState } from "react";
import { Layers, ArrowRight, Eye, EyeOff } from "lucide-react";
export default function SignIn() {
  const [register, setRegister] = useState(false),
    [visible, setVisible] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(form?: FormData) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: form ? (register ? "register" : "login") : "demo",
          ...(form ? Object.fromEntries(form) : {}),
        }),
      });
      if (res.ok) {
        window.location.reload();
        return;
      }
      setError((await res.json()).message);
    } catch {
      setError("连接失败，请重试");
    }
    setBusy(false);
  }
  return (
    <main className="signin">
      <div className="art">
        <div className="brand">
          <i>
            <Layers />
          </i>
          FlowKit
        </div>
        <div>
          <h1>安排好自己的每一天</h1>
          <p>规划任务，记录专注时间，养成自己的习惯。</p>
        </div>
      </div>
      <div className="entry">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
        >
          <h1>{register ? "创建账号" : "欢迎回来"}</h1>
          <div>
            {register ? "已有账号？" : "还没有账号？"}{" "}
            <button
              type="button"
              onClick={() => {
                setRegister(!register);
                setError("");
                setVisible(false);
              }}
            >
              {register ? "去登录" : "立即注册"}
            </button>
          </div>
          {register && (
            <label>
              昵称
              <input
                required
                name="name"
                maxLength={16}
                placeholder="看板中显示的名字"
                autoComplete="nickname"
              />
            </label>
          )}
          <label>
            邮箱
            <input
              type="email"
              required
              name="email"
              autoComplete="email"
              placeholder="name@example.com"
            />
          </label>
          <label>
            密码
            <input
              required
              name="password"
              type={visible ? "text" : "password"}
              minLength={8}
              maxLength={128}
              autoComplete={register ? "new-password" : "current-password"}
              placeholder="至少 8 位"
            />
            <button
              type="button"
              aria-label={visible ? "隐藏密码" : "显示密码"}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </label>
          {error && <div role="alert">{error}</div>}
          <button className="primary" disabled={busy}>
            {register ? "注册并进入工作区" : "登录"}
            <ArrowRight />
          </button>
          <button
            type="button"
            className="demo"
            disabled={busy}
            onClick={() => submit()}
          >
            体验演示看板
          </button>
          <small>演示空间供本机访客共用，注册后拥有独立的个人空间。</small>
        </form>
      </div>
    </main>
  );
}
