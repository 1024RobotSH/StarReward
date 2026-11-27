# 星愿（Star Reward House）

儿童任务管理与成长奖励工具（5～6 岁儿童 + 家长）。

- 产品与开发文档：[Requirements/星愿产品说明文档PRD.md](Requirements/星愿产品说明文档PRD.md)
- 在线地址：https://1024RobotSH.github.io/StarReward/

## 环境要求

- Node.js ≥ 20.19（Vite 7 要求）
- npm ≥ 10

## 本地开发

```bash
npm install
npm run dev
```

开发服务器地址（含 base 路径）：`http://localhost:5173/star-reward-house/`

## 检查与构建

```bash
npm run typecheck   # TypeScript 检查
npm run lint        # ESLint 检查
npm run test        # Vitest 单元测试
npm run build       # 生产构建（typecheck + vite build）
```

说明：PRD 17.3 示例中的 `tsc -b` 适用于 project references 结构，本项目使用单一
tsconfig，构建前类型检查由 `tsc --noEmit` 完成，效果相同。

## 技术栈

React · TypeScript · Vite · Tailwind CSS v4 · Day.js · Dexie（IndexedDB）· Recharts · Vitest

（后续阶段将引入 vite-plugin-pwa）

## 部署

- 推送到 `main` 分支后，GitHub Actions 自动执行 typecheck、lint、test、build 并部署到 GitHub Pages。
- 仓库设置：Settings → Pages → Build and deployment → Source = **GitHub Actions**。

## 数据说明

所有业务数据仅保存在本机浏览器 IndexedDB，不上传云端。请定期在应用内导出 JSON 备份。
