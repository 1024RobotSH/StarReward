import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Card } from '../../components/common/Card'
import { TemplateFormSheet } from '../../components/task/TemplateFormSheet'
import { db } from '../../database/db'
import type { TaskTemplateRow } from '../../database/schema'
import { REWARD_RULES } from '../../engines/rewardEngine'
import { listTemplates, updateTemplate } from '../../services/taskService'
import { WEEKDAY_LABELS } from '../../utils/constants'

/** 星期展示：全部选中显示"每天"（R2 周一开头） */
function weekdayText(weekdays: number[]): string {
  const sorted = [...weekdays].sort((a, b) => a - b)
  if (sorted.length === 7) return '每天'
  return '周' + sorted.map((i) => WEEKDAY_LABELS[i]).join('、')
}

export function TemplateManager({ onBack }: { onBack: () => void }) {
  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const templates = useLiveQuery(
    () => (child ? listTemplates(child.id!) : undefined),
    [child?.id],
  )
  const [editing, setEditing] = useState<TaskTemplateRow | 'new' | null>(null)

  if (!child || !templates) {
    return <div className="px-5 pt-8 text-cocoa/60">加载中…</div>
  }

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
        <h1 className="flex-1 text-xl font-bold">任务管理</h1>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="rounded-full bg-sun px-4 py-2 text-sm font-bold text-cocoa shadow"
        >
          + 新增
        </button>
      </header>

      <Card className="p-0">
        {templates.map((template) => (
          <div
            key={template.id}
            className="flex items-center gap-3 border-t border-cocoa/10 px-4 py-3 first:border-t-0"
          >
            <button
              type="button"
              onClick={() => setEditing(template)}
              className="flex flex-1 items-center gap-3 text-left"
            >
              <span className="text-2xl">{template.emoji}</span>
              <span className="flex-1">
                <span className="block text-sm font-semibold">
                  {template.name}
                  {!template.enabled && (
                    <span className="ml-1 text-xs font-normal text-cocoa/40">（已停用）</span>
                  )}
                </span>
                <span className="block text-xs text-cocoa/50">
                  {weekdayText(template.weekdays)} · {template.category} · 完成得{' '}
                  <b className="font-bold text-cocoa/80">
                    {REWARD_RULES.baseTaskMinutes + template.rewardMinutes} 分钟
                  </b>
                </span>
              </span>
              <span className="text-cocoa/40">›</span>
            </button>
            <button
              type="button"
              onClick={() => void updateTemplate(template.id!, { enabled: !template.enabled })}
              className={`h-6 w-11 shrink-0 rounded-full transition-colors ${
                template.enabled ? 'bg-sun' : 'bg-cocoa/20'
              }`}
              aria-pressed={template.enabled}
              aria-label={template.enabled ? '停用模板' : '启用模板'}
            >
              <span
                className={`block h-4 w-4 translate-y-1 rounded-full bg-white shadow transition-transform ${
                  template.enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        ))}
        {templates.length === 0 && (
          <p className="p-4 text-sm text-cocoa/50">还没有任务，点击右上角「新增」创建。</p>
        )}
      </Card>

      <p className="mt-3 text-xs text-cocoa/50">
        新建/修改/启用模板当天立即同步到首页；删除或停用同步移除今天未完成的任务；已完成与历史任务保留
      </p>

      <TemplateFormSheet
        key={editing === 'new' ? 'new' : editing?.id}
        open={editing !== null}
        initial={editing === 'new' ? null : editing}
        childId={child.id!}
        onClose={() => setEditing(null)}
      />
    </div>
  )
}
