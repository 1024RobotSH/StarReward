# 星愿（Star Reward）

儿童任务管理与成长奖励工具（5～6 岁儿童 + 家长）。孩子完成任务获得视频观看奖励时长；每天总奖励严格大于 10 分钟可获得 1 颗星星；星星累积到目标即可兑换家长设定的礼物。

- 在线地址：<https://1024RobotSH.github.io/StarReward/>
- 产品与技术文档：[Requirements/星愿产品说明文档PRD.md](Requirements/星愿产品说明文档PRD.md)（V1.5）
- UI 设计规范：[Requirements/星愿UI优化设计说明.md](Requirements/星愿UI优化设计说明.md)

## 功能一览

| 模块 | 说明 |
|---|---|
| 🏠 首页 | 进度环 Hero（已完成 N/M + 距获星提示）、任务卡（完成即基础 2 分钟 + 默认奖励，显示完成时间）、三分类奖励实时计算 + 获星进度条、获星动画、自动点评 + 家长点评编辑 |
| 📅 记录 | 日历与统计合并：月历（周一起始，日期格显示 分钟′/⭐/状态，选中日详情卡含完成率/任务奖励/补录入口）；统计为 **周 / 月 / 年** 三视图——周柱状趋势、月分类进度与本月亮点、年星星迷你条与年度里程碑、成长点评 |
| 🎁 礼物 | 星星流水账户（余额由流水推导，跨月不清零）、礼物目标里程碑进度、兑换（家长 PIN 确认）、星星人工调整 |
| 👤 我的 | 12 生肖头像与孩子信息、家长设置分区、任务管理（新建/删除当天即时同步首页）、目标礼物、操作日志、家长 PIN（开关控制默认关闭）、备份状态与恢复、CSV 导出、版本信息 |

## 核心规则（三分类奖励）

- **基础奖励**：完成 2 项及以上 +5 分钟，否则 0
- **任务时长**：每项完成任务 = 基础 2 分钟 + 额外奖励（0-3 分钟，新建任务默认 0，家长可调整）
- **当天奖励**：家长按日设置 0-5 分钟（默认 0），至少完成 1 项任务时计入
- 获星条件：当天总奖励**严格大于 10 分钟**（恰好 10 分钟不获星），每天最多 1 颗
- 任务状态：未完成 / 完成 / 已取消（取消不计入统计，可恢复）

## 设计系统

- **Token**：主黄 `#FFC94A`、奶油底 `#FFF9F0`、主文字 `#4A3826`、辅助 `#A08E78`、描边 `#F1E6D5`；卡片 22px 圆角、按钮 999px 圆角、PingFang 字体
- **头像**：12 生肖手绘 SVG 插画（🐭🐮🐯🐰🐲🐍🐴🐑🐵🐓🐶🐷），与孩子生肖对应；字段存 Emoji 标识、渲染层映射，数据零迁移；目录见 [Requirements/头像插画样例.html](Requirements/头像插画样例.html)
- **App 图标**：方案 B 珊瑚橙渐变底 + 奶油色笑脸星星 + 小闪光（[Requirements/星愿App图标优化稿.html](Requirements/星愿App图标优化稿.html)），由 `scripts/generate-icons.mjs` 无依赖生成并自校验
- **Emoji 兼容**：全应用使用 Emoji ≤ 12.0 经典码点，旧版 iOS 不显示方框

## 数据与安全

- 全部业务数据保存在本机浏览器 IndexedDB（Dexie），无云端依赖，离线可用
- 星星账户为流水式账本：余额 = 全部流水之和；撤销/修正通过反向流水处理，不静默产生负余额
- 家长 PIN 加盐哈希保存（PBKDF2），由「启用开关」控制、**默认关闭**——家长手机不给孩子操作时零打扰，开启后保护「我的」入口、历史修改与礼物兑换；儿童完成任务无需 PIN
- JSON 完整备份 / 整体替换恢复（校验通过后单事务执行，恢复前自动备份）；CSV 一键导出（ZIP 含 4 个报表）
- 「我的」页备份状态卡每 7 天提醒备份（IndexedDB 数据可能因清理浏览器数据而丢失）

## 技术栈

React 19 · TypeScript · Vite 7 · Tailwind CSS v4 · Dexie（IndexedDB）· Day.js · Vitest · vite-plugin-pwa
（图表为纯 CSS 实现，无图表库依赖）

## 本地开发

环境要求：Node.js ≥ 20.19

```bash
npm install
npm run dev        # 开发服务器 http://localhost:5173/StarReward/
npm run typecheck  # TypeScript 检查
npm run lint       # ESLint 检查
npm run test       # Vitest 单元/集成测试（131 个）
npm run build      # 生产构建
```

其他脚本：

```bash
npm run generate:icons          # 重新生成 App 图标（纯 Node，无依赖，自动像素自校验）
node scripts/verify-home.mjs    # 浏览器级验证：首页渲染与无运行时异常（需先 npm run preview）
node scripts/verify-design.mjs  # 设计稿落地断言（38 项：Token/五屏/周月年/生肖头像）
node scripts/verify-ui.mjs      # 五屏截图（输出到 screenshots/，已 gitignore）
```

## PWA 安装（iPhone）

1. 用 Safari 打开线上地址
2. 分享 → 添加到主屏幕
3. 桌面出现「星愿」图标（珊瑚橙笑脸星星），以独立 App 方式打开

支持离线使用：首次加载后静态资源已缓存，离线可完成任务，数据保存在本地 IndexedDB。更新不清空本地数据（Service Worker 仅缓存静态资源）；入口页不预缓存、导航走网络优先，新版本发布后重新打开即生效。更换 App 图标后若主屏仍是旧图标，删除后重新「添加到主屏幕」一次即可。当前版本可在「我的 → 关于星愿」查看。

## 部署

- 推送到 `main` 分支后，GitHub Actions 自动执行 typecheck、lint、test、build 并部署到 GitHub Pages
- 仓库设置：Settings → Pages → Build and deployment → Source = **GitHub Actions**
- 兼容旧版 iOS：构建目标 es2019（Vite 默认目标要求 Safari 16+，会导致旧设备白屏）

## 数据库版本

- v1：初始全表（2026-11-27）
- v2：DailyRecord 增加当天整体奖励字段 `dayBonusMinutes`（2026-11-28，旧数据补 0）
- v3：完成时奖励模型 —— 模板与任务改为单一奖励字段（1-3 分钟，旧数据按基础+额外换算封顶 3）
- v4：三分类奖励与任务状态 —— 任务增加状态（完成/取消），奖励换算为额外奖励（基础 2 分钟另计），当天奖励上限 5 分钟

所有迁移均保留数据，绝不删除数据库。

## 文档索引

| 文档 | 内容 |
|---|---|
| [星愿产品说明文档PRD.md](Requirements/星愿产品说明文档PRD.md) | V1.5：产品需求 + 技术设计 + 补充决议 R1-R23 |
| [星愿UI优化设计说明.md](Requirements/星愿UI优化设计说明.md) | 设计系统 Token、五屏规范、统计去重方案、App 图标方案、生肖头像规范、Emoji 兼容规范 |
| [星愿统计页优化设计稿.html](Requirements/星愿统计页优化设计稿.html) | 周/月/年统计 + 日历日详情高保真稿 |
| [星愿App图标优化稿.html](Requirements/星愿App图标优化稿.html) | App 图标方案 A/B 主屏对比（已采用 B） |
| [头像插画样例.html](Requirements/头像插画样例.html) | 12 生肖头像插画目录 |

## 开发历程

- **2026-11-27**：V1.0 发布 —— 脚手架、任务/奖励/星星/礼物、日历统计点评、备份 PIN、PWA 上线
- **2026-11-28**：三轮反馈修订 —— 当天奖励（R17）、完成时奖励（R18）、三分类奖励与任务状态（R19，数据库 v4）
- **2026-11-28**：UI 设计系统重构 —— 五屏视觉落地（R20）、统计页去重周/月/年（R21）、12 生肖头像插画（R22）、App 图标方案 B 与 Emoji 兼容规范（R23）

当前版本：**V1.0.1**，待家长与孩子实机使用反馈后进入下一轮迭代。

## 项目结构

```text
src/
  engines/      纯函数引擎（奖励计算、统计口径）
  services/     业务服务（任务/星星/礼物/统计/备份/PIN/点评/日志）
  database/     Dexie 模式、版本迁移
  pages/        首页 / 记录（日历+统计）/ 礼物 / 我的 / 引导
  components/   通用组件（卡片/底部导航/面板）+ 12 生肖头像 SVG
scripts/        图标生成、浏览器级验证脚本
tests/          Vitest 测试（12 文件 131 用例）
Requirements/   产品与技术文档（见文档索引）
```
