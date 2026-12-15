import "./style.css";
export const metadata = {
  title: "FlowKit · 项目工作台",
  description: "项目任务看板与进度追踪",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
