import { Card } from '../../../components/common/Card'

/**
 * 成长鼓励区域（自动点评 + 家长编辑）。
 */
export function HomeCommentSection({
  displayComment,
  onEdit,
}: {
  displayComment: string
  onEdit: () => void
}) {
  return (
    <section className="mt-4">
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-bold">成长鼓励</h2>
          <button
            type="button"
            onClick={onEdit}
            className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold shadow-sm"
          >
            编辑点评
          </button>
        </div>
        <div className="flex items-start gap-2.5">
          <span className="text-xl">🌈</span>
          <div>
            <p className="text-sm leading-relaxed">{displayComment}</p>
            <p className="mt-1 text-[10px] text-muted">自动点评 · 家长可编辑</p>
          </div>
        </div>
      </Card>
    </section>
  )
}
