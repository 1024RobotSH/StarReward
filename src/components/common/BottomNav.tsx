import type { TabKey } from '../../types'

const TABS: { key: TabKey; emoji: string; label: string }[] = [
  { key: 'home', emoji: '🏠', label: '首页' },
  { key: 'journal', emoji: '📅', label: '记录' },
  { key: 'gifts', emoji: '🎁', label: '礼物' },
  { key: 'mine', emoji: '👤', label: '我的' },
]

type Props = {
  active: TabKey
  onChange: (tab: TabKey) => void
}

/** 底部四栏导航（首页 / 记录 / 礼物 / 我的），选中态黄底，适配 iPhone 底部安全区域 */
export function BottomNav({ active, onChange }: Props) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(120,90,50,0.04)] backdrop-blur">
      <div className="flex justify-around px-2 pt-2">
        {TABS.map((item) => {
          const isActive = item.key === active
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onChange(item.key)}
              className={`flex w-[72px] flex-col items-center gap-0.5 py-1 ${
                isActive ? 'text-[#8A6412]' : 'text-[#B4A692]'
              }`}
            >
              <span
                className={`flex h-[30px] w-[38px] items-center justify-center rounded-2xl text-[19px] leading-none ${
                  isActive
                    ? 'bg-sun shadow-[0_3px_8px_rgba(230,170,50,0.3)]'
                    : 'opacity-60 grayscale'
                }`}
              >
                {item.emoji}
              </span>
              <span className={`text-[10px] ${isActive ? 'font-extrabold' : ''}`}>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
