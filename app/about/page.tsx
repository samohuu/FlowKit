import Link from "next/link";
import {
  Layers,
  ArrowRight,
  Check,
  CalendarDays,
  ChartSpline,
} from "lucide-react";
export default function About() {
  return (
    <div className="aboutPage">
      <nav>
        <span className="brand">
          <i>
            <Layers />
          </i>
          FlowKit
        </span>
        <Link href="/">
          进入工作台 <ArrowRight />
        </Link>
      </nav>
      <div className="vista">
        <small>个人目标规划</small>
        <h1>
          把一个月的目标，
          <br />
          变成今天能做的事。
        </h1>
        <p>
          说出目标和每天有多少时间。先看看具体步骤，
          <br />
          再决定哪些值得放进日历。
        </p>
        <Link href="/">
          开始规划 <ArrowRight />
        </Link>
      </div>
      <div className="story">
        <div>
          <CalendarDays />
          <h2>01　生成计划</h2>
          <p>
            输入“30 天内找到一份开发实习，每天 2 小时”。第一天就有明确行动。
          </p>
          <ul>
            <li>
              明确岗位条件 <b>30 分钟</b>
            </li>
            <li>
              收集 5 个招聘岗位 <b>60 分钟</b>
            </li>
            <li>
              归纳 3 个高频技能 <b>30 分钟</b>
            </li>
          </ul>
        </div>
        <div>
          <Check />
          <h2>02　按进度调整</h2>
          <p>今天只剩 90 分钟？预览不同方案的影响，再决定如何安排。</p>
          <ul>
            <li>固定时间预算，顺延结束日期</li>
            <li>固定截止日期，计算每日投入</li>
            <li>保留核心任务，其余留待安排</li>
          </ul>
        </div>
        <div>
          <ChartSpline />
          <h2>03　回看投入</h2>
          <p>完成后复盘。对照实际记录，找到更适合自己的学习节奏。</p>
          <ul>
            <li>近 7、30、90 天完成趋势</li>
            <li>按项目查看专注时间</li>
            <li>全年活动热力图</li>
          </ul>
        </div>
      </div>
      <footer>
        FlowKit ·
        无需模型密钥即可使用。选择演示空间试用，或注册个人账号保存计划。
      </footer>
    </div>
  );
}
