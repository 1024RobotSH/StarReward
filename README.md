# 星愿（Star Reward House）

儿童任务管理与成长奖励工具（5～6 岁儿童 + 家长）。

孩子完成任务获得视频观看奖励时长；每天总奖励严格大于 10 分钟可获得 1 颗星星；
星星累积到目标即可兑换家长设定的礼物。

- 产品与开发文档：[Requirements/星愿产品说明文档PRD.md](Requirements/星愿产品说明文档PRD.md)
- 在线地址：https://1024RobotSH.github.io/StarReward/

## 功能一览

| 模块 | 说明 |
|---|---|
| 🏠 首页 | 今日任务卡片（一键完成/撤销）、奖励实时计算、获星动画、自动点评 + 家长点评编辑 |
| 📅 日历 | 月历视图（周一起始），任意历史日期补录：添加/删除任务、修改完成状态、每日状态 |
| 📊 成长 | 日/周/月统计、本周趋势、年度图表（每月获星/完成率）、任务分类统计、连续学习日 |
| 🎁 礼物 | 星星流水账户（余额由流水推导，跨月不清零）、礼物目标进度、兑换（事务保护） |
| ⚙️ 家长设置 | 任务模板管理（星期/奖励快照）、礼物目标、星星人工调整、操作日志、家长 PIN、备份恢复、CSV 导出 |

## 核心规则

- 单项任务奖励 = 基础 2 分钟 + 额外（+0/+1/+2 分钟，快照保存，模板修改不影响历史）
- 完成 2 项及以上：额外 +5 分钟
- 当天整体奖励：家长可为某天设置 +5/+10/+15 分钟，不计入单项任务，至少完成 1 项任务时计入总时长
- 获星条件：当天总奖励**严格大于 10 分钟**（恰好 10 分钟不获星），每天最多 1 颗
- 历史任务奖励按生成时快照计算，不受模板修改影响

## 数据与安全

- 全部业务数据保存在本机浏览器 IndexedDB（Dexie），无云端依赖，离线可用
- 星星账户为流水式账本：余额 = 全部流水之和；撤销/修正通过反向流水处理，不静默产生负余额
- 家长 PIN 加盐哈希保存（PBKDF2），保护设置入口、历史修改与礼物兑换；儿童完成任务无需 PIN
- JSON 完整备份 / 整体替换恢复（校验通过后单事务执行，恢复前自动备份）；CSV 导出四类报表
- 应用内每 7 天提醒备份（IndexedDB 数据可能因清理浏览器数据而丢失）

## 技术栈

React 19 · TypeScript · Vite 7 · Tailwind CSS v4 · Dexie（IndexedDB）· Day.js · Recharts · Vitest · vite-plugin-pwa

## 本地开发

环境要求：Node.js ≥ 20.19

```bash
npm install
npm run dev        # 开发服务器 http://localhost:5173/StarReward/
npm run typecheck  # TypeScript 检查
npm run lint       # ESLint 检查
npm run test       # Vitest 单元/集成测试
npm run build      # 生产构建
```

其他脚本：

```bash
npm run generate:icons      # 重新生成应用图标（纯 Node，无依赖）
node scripts/verify-home.mjs  # 浏览器级验证（需先 npm run preview）
```

## PWA 安装（iPhone）

1. 用 Safari 打开线上地址
2. 分享 → 添加到主屏幕
3. 桌面出现「星愿」图标，以独立 App 方式打开

支持离线使用：首次加载后静态资源已缓存，离线可完成任务，数据保存在本地 IndexedDB。
更新不清空本地数据（Service Worker 仅缓存静态资源）。

## 部署

- 推送到 `main` 分支后，GitHub Actions 自动执行 typecheck、lint、test、build 并部署到 GitHub Pages
- 仓库设置：Settings → Pages → Build and deployment → Source = **GitHub Actions**
- 兼容旧版 iOS：构建目标 es2019（Vite 默认目标要求 Safari 16+，会导致旧设备白屏）

## 数据库版本

- v1：初始全表（2026-11-27）
- v2：DailyRecord 增加当天整体奖励字段 `dayBonusMinutes`（2026-11-28，Dexie migration，旧数据补 0）
