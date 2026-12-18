import "./style.css";
import "./personal.css";
import "./goals.css";
export const metadata = {
  title: "FlowKit · 个人效率工作台",
  description: "每日计划、专注计时与习惯记录",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
