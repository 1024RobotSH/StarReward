type Props = {
  value: number
  max: number
  barClassName?: string
}

/** 进度条（礼物兑换进度、获星进度等）：主黄渐变 */
export function ProgressBar({ value, max, barClassName = '' }: Props) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-cocoa/10">
      <div
        className={`h-full rounded-full bg-gradient-to-r from-sun to-sun-deep transition-all ${barClassName}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
