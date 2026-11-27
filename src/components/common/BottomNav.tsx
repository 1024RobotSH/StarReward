import type { TabKey } from '../../types'

const TABS: { key: TabKey; emoji: string; label: string }[] = [
  { key: 'home', emoji: '🏠', label: '首页' },
  { key: 'calendar', emoji: '📅', label: '日历' },
  { key: 'growth', emoji: '📊', label: '成长' },
  { key: 'gifts', emoji: '🎁', label: '礼物' },
]

type Props = {
  active: TabKey
  onChange: (tab: TabKey) => void
}

/** 底部四栏导航（PRD 3.1），适配 iPhone 底部安全区域 */
export function BottomNav({ active, onChange }: Props) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-cocoa/10 bg-white/90 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <div className="flex">
        {TABS.map((item) => {
          const isActive = item.key === active
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onChange(item.key)}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 ${isActive ? 'text-cocoa' : 'text-cocoa/40'}`}
            >
              <span
                className={`rounded-full px-3.5 py-0.5 text-2xl ${isActive ? 'bg-sun/70' : 'opacity-60 grayscale'}`}
              >
                {item.emoji}
              </span>
              <span className={`text-xs ${isActive ? 'font-bold' : ''}`}>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
