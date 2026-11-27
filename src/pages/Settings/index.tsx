import { useState } from 'react'
import { Card } from '../../components/common/Card'
import { Sheet } from '../../components/common/Sheet'
import type { ChildProfile } from '../../types'

/**
 * 家长设置页（PRD 3.2）。
 * Phase 1 仅展示入口与说明，功能按阶段逐步接入。
 */

type Props = {
  profile: ChildProfile
  onBack: () => void
  onResetOnboarding: () => void
}

type MenuItem = { emoji: string; label: string; description: string }

const MENU_ITEMS: MenuItem[] = [
  { emoji: '📋', label: '任务模板管理', description: '创建和管理任务模板、每周安排与任务奖励。将在 Phase 2 实现。' },
  { emoji: '🗓️', label: '每周任务安排', description: '设置任务在一周中的哪几天出现。将在 Phase 2 实现。' },
  { emoji: '⏱️', label: '默认任务奖励', description: '默认基础奖励 2 分钟；单项额外奖励 +0/+1/+2 分钟。将在 Phase 2 实现。' },
  { emoji: '🌟', label: '每日奖励规则', description: '完成 2 项及以上额外 +5 分钟；当日总奖励严格大于 10 分钟获 1 颗星（规则见 PRD 第六章）。' },
  { emoji: '🎁', label: '礼物目标设置', description: '设置礼物名称与目标星星数。将在 Phase 3 实现。' },
  { emoji: '⭐', label: '星星人工调整', description: '补偿或修正星星，每次调整均写入流水。将在 Phase 3 实现。' },
  { emoji: '🔒', label: '家长 PIN', description: '保护家长设置与兑换操作，PIN 加盐哈希保存。将在 Phase 5 实现。' },
  { emoji: '💾', label: '数据备份与恢复', description: 'JSON 完整备份/恢复（整体替换，恢复前自动备份）。将在 Phase 5 实现。' },
  { emoji: '📄', label: 'CSV 数据导出', description: '导出任务明细、奖励汇总、星星流水与兑换历史（UTF-8 带 BOM）。将在 Phase 5 实现。' },
]

export function Settings({ profile, onBack, onResetOnboarding }: Props) {
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null)
  const [resetSheetOpen, setResetSheetOpen] = useState(false)

  return (
    <div className="px-5 pt-8 pb-32">
      <header className="mb-4 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-full bg-white/80 px-4 py-2 text-lg shadow-sm"
          aria-label="返回"
        >
          ←
        </button>
        <h1 className="text-xl font-bold">家长设置</h1>
      </header>

      {/* 孩子信息 */}
      <Card className="flex items-center gap-4">
        <span className="text-4xl">{profile.avatar}</span>
        <div className="flex-1">
          <p className="font-bold">{profile.name}</p>
          <p className="text-xs text-cocoa/60">编辑孩子信息将在 Phase 2 开放</p>
        </div>
      </Card>

      {/* 功能入口 */}
      <Card className="mt-4 p-0">
        {MENU_ITEMS.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => setActiveItem(item)}
            className="flex w-full items-center gap-3 border-t border-cocoa/10 px-4 py-3 text-left first:border-t-0"
          >
            <span className="text-xl">{item.emoji}</span>
            <span className="flex-1 text-sm font-semibold">{item.label}</span>
            <span className="text-cocoa/40">›</span>
          </button>
        ))}
      </Card>

      {/* 应用信息 */}
      <Card className="mt-4">
        <p className="text-sm font-bold">应用信息</p>
        <p className="mt-1 text-xs text-cocoa/60">
          星愿 v0.1.0 · 开发阶段：Phase 1
          <br />
          数据存储：完全本地（IndexedDB 将在 Phase 2 接入，当前为演示数据）
          <br />
          部署：GitHub Actions → GitHub Pages
        </p>
      </Card>

      {/* 演示工具 */}
      <Card className="mt-4">
        <p className="text-sm font-bold">演示工具</p>
        <button
          type="button"
          onClick={() => setResetSheetOpen(true)}
          className="mt-2 w-full rounded-2xl bg-white py-3 text-sm font-bold text-cocoa shadow-sm"
        >
          🔁 重新演示首次引导
        </button>
      </Card>

      {/* 功能说明面板 */}
      <Sheet open={activeItem !== null} title={activeItem?.label ?? ''} onClose={() => setActiveItem(null)}>
        <p className="text-sm">{activeItem?.description}</p>
      </Sheet>

      {/* 重置引导确认 */}
      <Sheet open={resetSheetOpen} title="重新演示首次引导" onClose={() => setResetSheetOpen(false)}>
        <p className="text-sm">将重新显示首次启动引导流程（演示数据不会丢失）。</p>
        <button
          type="button"
          onClick={() => {
            setResetSheetOpen(false)
            onResetOnboarding()
          }}
          className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow"
        >
          开始演示
        </button>
      </Sheet>
    </div>
  )
}
