export const templates = [
  {
    title: "找开发实习",
    text: "找到一份开发实习",
    days: 30,
    minutes: 120,
    match: /实习|求职|投递|找工作|面试|offer/i,
    phases: ["简历与首投", "项目与练习", "面试与跟进", "复盘与迭代"],
  },
  {
    title: "备考英语四级",
    text: "备考英语四级",
    days: 60,
    minutes: 90,
    match: /四级|cet[- ]?4/i,
    phases: ["摸底与词汇", "分项突破", "限时套题", "错题回练"],
  },
  {
    title: "考研复习",
    text: "完成考研复习",
    days: 90,
    minutes: 180,
    match: /考研|研究生入学/,
    phases: ["大纲与摸底", "专项训练", "真题演练", "查漏补缺"],
  },
  {
    title: "Python 入门",
    text: "学习 Python",
    days: 30,
    minutes: 60,
    match: /python/i,
    phases: ["语言基础", "数据处理", "脚本实践", "交付工具"],
  },
  {
    title: "养成阅读习惯",
    text: "养成阅读习惯",
    days: 21,
    minutes: 30,
    match: /阅读习惯|读完|读书|每天阅读/,
    phases: ["选书与起步", "持续精读", "联系实践", "输出书评"],
  },
  {
    title: "完成课程设计",
    text: "完成课程设计",
    days: 14,
    minutes: 120,
    match: /课程设计|课设|课程作业/,
    phases: ["需求与方案", "核心功能", "测试与改进", "交付与答辩"],
  },
  {
    title: "算法刷题",
    text: "练习算法刷题",
    days: 30,
    minutes: 75,
    match: /刷题|算法题|LeetCode|算法训练/i,
    phases: ["基础结构", "搜索与递归", "动态规划", "模拟与复盘"],
  },
  {
    title: "学习 React",
    text: "学习 React",
    days: 14,
    minutes: 60,
    match: /react|vue|前端/i,
    phases: ["组件", "交互", "数据", "验收"],
  },
  {
    title: "入门 Spring Boot",
    text: "入门 Spring Boot",
    days: 7,
    minutes: 120,
    match: /spring\s*boot/i,
    phases: ["环境", "接口", "存储", "验收"],
  },
];
export function templateFor(goal: string) {
  return templates.find((t) => t.match.test(goal));
}
export function stageIndex(day: number, days: number) {
  return Math.min(3, Math.floor((day * 4) / days));
}
