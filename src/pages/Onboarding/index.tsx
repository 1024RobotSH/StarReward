import { useState } from 'react'
import { ChildAvatar } from '../../components/avatar/ChildAvatar'
import { setPin as savePin, setPinEnabled as savePinEnabled } from '../../services/pinService'
import type { ChildProfile } from '../../types'
import { CHILD_AVATARS, ZODIAC_NAMES } from '../../utils/constants'

/**
 * 首次启动引导（补充决议 R8 / R25）：
 * 欢迎 → 孩子信息 → 家长 PIN（开关控制，默认关闭）→ 示例任务模板（可跳过）→ 礼物目标（可跳过）→ 首页。
 * 完成后由 App 调用 seedOnboarding 落库（孩子档案 + 选中模板）。
 */

type Props = {
  onDone: (profile: ChildProfile, templates: { emoji: string; name: string }[]) => void
}

const STEPS = ['欢迎', '孩子', 'PIN', '任务', '礼物']

const SAMPLE_TEMPLATES = [
  { emoji: '🛏️', name: '整理床铺', reward: '2分钟' },
  { emoji: '📚', name: '阅读绘本', reward: '2分钟' },
  { emoji: '🧸', name: '整理玩具', reward: '2分钟' },
]

const PRIMARY_LABELS = ['开始吧', '下一步', '下一步', '下一步', '完成']

export function Onboarding({ onDone }: Props) {
  const [step, setStep] = useState(0)
  const [name, setName] = useState('小星星')
  const [avatar, setAvatar] = useState('🐯')
  const [pin, setPin] = useState('')
  const [pinEnabled, setPinEnabled] = useState(false)
  const [selectedTemplates, setSelectedTemplates] = useState([true, true, true])
  const [giftName, setGiftName] = useState('积木玩具')
  const [targetStars, setTargetStars] = useState('30')

  const isLast = step === STEPS.length - 1
  const pinStepInvalid = step === 2 && pinEnabled && !/^\d{4}$/.test(pin)

  const finish = () => {
    try {
      // 礼物目标暂存，进入应用后自动迁移到数据库
      window.localStorage.setItem(
        'starReward.giftTarget',
        JSON.stringify({
          name: giftName.trim() || '积木玩具',
          targetStars: Number(targetStars) || 30,
        }),
      )
    } catch {
      // 忽略写入失败
    }
    // PIN 保护开关（R25：默认关闭；开启时保存 PIN）
    if (pinEnabled && pin.length === 4) {
      void savePin(pin)
      savePinEnabled(true)
    } else {
      savePinEnabled(false)
    }
    onDone(
      { name: name.trim() || '小星星', avatar },
      SAMPLE_TEMPLATES.filter((_, i) => selectedTemplates[i]).map((t) => ({
        emoji: t.emoji,
        name: t.name,
      })),
    )
  }

  const next = () => {
    if (isLast) {
      finish()
      return
    }
    if (pinStepInvalid) return
    setStep((s) => s + 1)
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {/* 步骤指示 */}
      <div className="flex justify-center gap-2 pt-8">
        {STEPS.map((label, index) => (
          <div key={label} className="flex flex-col items-center gap-1">
            <span
              className={`h-2.5 w-2.5 rounded-full ${index <= step ? 'bg-sun' : 'bg-cocoa/15'}`}
            />
            <span className={`text-[10px] ${index === step ? 'text-cocoa' : 'text-cocoa/40'}`}>
              {label}
            </span>
          </div>
        ))}
      </div>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-8">
        {step === 0 && (
          <div className="text-center">
            <p className="animate-pop text-7xl">🌟</p>
            <h1 className="mt-4 text-3xl font-bold">欢迎来到星愿</h1>
            <p className="mt-4 text-cocoa/70">
              记录每一次小小的努力
              <br />
              收集星星，实现愿望
            </p>
            <p className="mt-3 text-sm text-cocoa/50">适合 5～6 岁的小朋友和家长一起使用</p>
          </div>
        )}

        {step === 1 && (
          <div className="w-full">
            <p className="mb-1 text-sm font-bold">孩子昵称</p>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none"
            />
            <p className="mt-4 mb-1 text-sm font-bold">选一个生肖头像</p>
            <div className="grid grid-cols-4 gap-2">
              {CHILD_AVATARS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setAvatar(emoji)}
                  className={`flex flex-col items-center gap-0.5 rounded-2xl py-2 shadow-sm ${
                    avatar === emoji ? 'bg-sun/70' : 'bg-white'
                  }`}
                >
                  <ChildAvatar emoji={emoji} className="h-11 w-11" />
                  <span className="text-[10px] font-semibold text-cocoa/50">{ZODIAC_NAMES[emoji]}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="w-full">
            <p className="text-center text-5xl">🔒</p>
            <h2 className="mt-3 text-center text-xl font-bold">家长 PIN（可选）</h2>
            <p className="mt-2 text-center text-sm text-cocoa/60">
              默认不开启；开启后进入「我的」、兑换礼物等
              <br />
              家长操作需要验证 PIN
            </p>
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm">
              <span>
                <b className="block text-sm">启用家长 PIN 保护</b>
                <span className="block text-xs text-cocoa/50">家长手机不给孩子操作时可保持关闭</span>
              </span>
              <button
                type="button"
                onClick={() => setPinEnabled((v) => !v)}
                className={`h-7 w-12 shrink-0 rounded-full transition-colors ${
                  pinEnabled ? 'bg-sun' : 'bg-cocoa/20'
                }`}
                aria-pressed={pinEnabled}
              >
                <span
                  className={`block h-5 w-5 translate-y-1 rounded-full bg-white shadow transition-transform ${
                    pinEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            {pinEnabled && (
              <>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="4 位数字 PIN"
                  className="mt-3 w-full rounded-2xl bg-white px-4 py-3 text-center text-2xl tracking-[0.5em] text-cocoa shadow-sm outline-none placeholder:text-base placeholder:tracking-normal placeholder:text-cocoa/40"
                />
                {pinStepInvalid && (
                  <p className="mt-2 text-center text-xs text-rose-600">
                    开启保护需先输入 4 位数字 PIN，或关闭开关跳过
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="w-full">
            <p className="mb-2 text-sm font-bold">示例任务模板</p>
            <div className="flex flex-col gap-2">
              {SAMPLE_TEMPLATES.map((template, index) => (
                <button
                  key={template.name}
                  type="button"
                  onClick={() =>
                    setSelectedTemplates((prev) =>
                      prev.map((v, i) => (i === index ? !v : v)),
                    )
                  }
                  className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left shadow-sm ${
                    selectedTemplates[index] ? 'bg-softgreen/50' : 'bg-white'
                  }`}
                >
                  <span className="text-2xl">{template.emoji}</span>
                  <span className="flex-1">
                    <span className="block text-sm font-semibold">{template.name}</span>
                    <span className="block text-xs text-cocoa/50">每日奖励 {template.reward}</span>
                  </span>
                  <span className={`font-bold ${selectedTemplates[index] ? 'text-green-700' : 'text-cocoa/40'}`}>
                    {selectedTemplates[index] ? '✓' : '—'}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-cocoa/50">
              选中的模板会立即生成今天的任务，之后可以在家长设置中随时管理
            </p>
          </div>
        )}

        {step === 4 && (
          <div className="w-full">
            <p className="mb-1 text-sm font-bold">🎁 想要的礼物</p>
            <input
              type="text"
              value={giftName}
              onChange={(e) => setGiftName(e.target.value)}
              className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none"
            />
            <p className="mt-4 mb-1 text-sm font-bold">目标星星数</p>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={999}
              value={targetStars}
              onChange={(e) => setTargetStars(e.target.value.replace(/\D/g, '').slice(0, 3))}
              className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none"
            />
            <p className="mt-2 text-xs text-cocoa/50">
              每天总奖励超过 10 分钟可获得 1 颗星星，集满就能兑换礼物
            </p>
          </div>
        )}
      </main>

      <footer className="flex gap-3 px-6 pb-10 pt-4">
        {step > 0 && !isLast && (
          <button
            type="button"
            onClick={next}
            className="flex-1 rounded-2xl bg-white py-3.5 font-bold text-cocoa/60 shadow-sm"
          >
            跳过
          </button>
        )}
        <button
          type="button"
          onClick={next}
          disabled={pinStepInvalid}
          className="flex-1 rounded-2xl bg-sun py-3.5 font-bold text-cocoa shadow disabled:opacity-50"
        >
          {PRIMARY_LABELS[step]}
        </button>
      </footer>
    </div>
  )
}
