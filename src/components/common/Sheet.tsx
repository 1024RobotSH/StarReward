import type { ReactNode } from 'react'

type Props = {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

/** 底部弹出面板，适配 iPhone 底部安全区域 */
export function Sheet({ open, title, onClose, children }: Props) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 mx-auto max-w-md">
      <button type="button" aria-label="关闭面板" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="animate-rise absolute inset-x-0 bottom-0 rounded-t-3xl bg-cream p-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-lg">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-bold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white px-3 py-1 text-sm shadow-sm"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  )
}
