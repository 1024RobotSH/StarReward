import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Card } from '../../components/common/Card'
import { Sheet } from '../../components/common/Sheet'
import { db } from '../../database/db'
import type { OperationLogRow } from '../../database/schema'

/**
 * 操作日志查看器（PRD 12.2：删除或修改业务记录必须保留必要日志）。
 * 展示最近 100 条，点击查看修改前后数据。
 */

const ACTION_META: Record<string, { emoji: string; label: string }> = {
  template_create: { emoji: '📋', label: '新增任务模板' },
  template_update: { emoji: '📋', label: '修改任务模板' },
  template_delete: { emoji: '📋', label: '删除任务模板' },
  child_update: { emoji: '👧', label: '修改孩子信息' },
  temp_task_create: { emoji: '✨', label: '添加临时任务' },
  backfill_task_add: { emoji: '📝', label: '补录任务' },
  task_delete: { emoji: '🗑️', label: '删除任务' },
  day_status_change: { emoji: '📌', label: '修改每日状态' },
  day_bonus_set: { emoji: '⚡', label: '设置当天奖励' },
  star_manual_adjust: { emoji: '⭐', label: '星星人工调整' },
  gift_target_set: { emoji: '🎁', label: '添加礼物目标' },
  gift_target_update: { emoji: '✏️', label: '修改礼物目标' },
  gift_target_deactivate: { emoji: '📦', label: '停用礼物目标' },
  gift_redeem: { emoji: '🎉', label: '兑换礼物' },
  parent_comment_edit: { emoji: '💬', label: '编辑家长点评' },
  pin_set: { emoji: '🔒', label: '设置家长 PIN' },
  pin_change: { emoji: '🔒', label: '修改家长 PIN' },
  pin_disabled: { emoji: '🔒', label: '关闭家长 PIN' },
  backup_export: { emoji: '💾', label: '导出数据备份' },
  backup_restore: { emoji: '♻️', label: '恢复数据备份' },
}

function formatJson(raw: string): string {
  try {
    const parsed = JSON.parse(raw)
    if (parsed === null) return '—'
    return JSON.stringify(parsed, null, 2)
  } catch {
    return raw || '—'
  }
}

export function OperationLogsView({ onBack }: { onBack: () => void }) {
  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const logs = useLiveQuery(
    async () => {
      if (!child) return undefined
      return db.operationLogs.where('childId').equals(child.id!).toArray()
    },
    [child?.id],
  )
  const [selected, setSelected] = useState<OperationLogRow | null>(null)

  if (!child || !logs) {
    return <div className="px-5 pt-8 text-cocoa/60">加载中…</div>
  }

  const sorted = [...logs]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100)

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
        <h1 className="text-xl font-bold">操作日志</h1>
      </header>

      <Card className="p-0">
        {sorted.map((log) => {
          const meta = ACTION_META[log.action] ?? { emoji: '📜', label: log.action }
          return (
            <button
              key={log.id}
              type="button"
              onClick={() => setSelected(log)}
              className="flex w-full items-center gap-3 border-t border-cocoa/10 px-4 py-3 text-left first:border-t-0"
            >
              <span className="text-xl">{meta.emoji}</span>
              <span className="flex-1">
                <span className="block text-sm font-semibold">{meta.label}</span>
                <span className="block text-xs text-cocoa/50">
                  {log.entityType} · 业务日期 {log.date} ·{' '}
                  {log.createdAt.slice(0, 16).replace('T', ' ')}
                </span>
              </span>
              <span className="text-cocoa/40">›</span>
            </button>
          )
        })}
        {sorted.length === 0 && <p className="p-4 text-sm text-cocoa/50">暂无操作记录。</p>}
      </Card>

      <Sheet
        open={selected !== null}
        title={selected ? (ACTION_META[selected.action]?.label ?? selected.action) : ''}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-3 text-sm">
            <p>业务日期：{selected.date}</p>
            <p>操作时间：{selected.createdAt.slice(0, 19).replace('T', ' ')}</p>
            <p>
              对象：{selected.entityType} #{selected.entityId ?? '—'}
            </p>
            <div>
              <p className="mb-1 font-semibold">修改前</p>
              <pre className="max-h-40 overflow-y-auto rounded-2xl bg-white p-3 text-xs whitespace-pre-wrap">
                {formatJson(selected.before)}
              </pre>
            </div>
            <div>
              <p className="mb-1 font-semibold">修改后</p>
              <pre className="max-h-40 overflow-y-auto rounded-2xl bg-white p-3 text-xs whitespace-pre-wrap">
                {formatJson(selected.after)}
              </pre>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
