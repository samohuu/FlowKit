import { cookies } from "next/headers";
import "./style.css";
import "./personal.css";
import "./goals.css";
import "./polish.css";
import "./insights.css";
export const metadata = {
  title: "FlowKit · 个人效率工作台",
  description: "每日计划、专注计时与习惯记录",
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="zh-CN"
      data-theme={
        (await cookies()).get("flow_theme")?.value === "dark" ? "dark" : "light"
      }
    >
      <body>{children}</body>
    </html>
  );
}
