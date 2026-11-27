type Props = {
  value: number
  max: number
  barClassName?: string
}

/** 进度条（礼物兑换进度等） */
export function ProgressBar({ value, max, barClassName = 'bg-sun' }: Props) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-cocoa/10">
      <div className={`h-full rounded-full transition-all ${barClassName}`} style={{ width: `${percent}%` }} />
    </div>
  )
}
