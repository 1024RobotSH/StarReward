import { useId, type ReactElement } from 'react'

/**
 * 孩子头像插画（方案 A：本地手绘 SVG，品牌暖色绘本风）。
 * 12 生肖头像：🐭鼠 🐮牛 🐯虎 🐰兔 🐲龙 🐍蛇 🐴马 🐑羊 🐵猴 🐓鸡 🐶狗 🐷猪
 * 与小朋友的生肖属性对应；历史头像 🦁 狮子保留插画渲染（不在选择器中展示）。
 * 未绘制的旧头像回退为 Emoji + 渐变底卡，保证所有孩子头像始终可显示。
 */

const INK = '#4A3826'
const HIGHLIGHT = '#FFFFFF'

/* ---------- 🐭 鼠 ---------- */

function RatAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="鼠头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE9EC" />
          <stop offset="1" stopColor="#FFD6E0" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 大圆耳朵 */}
      <circle cx="31" cy="27" r="11" fill="#E4E9EF" stroke="#C7D0DA" strokeWidth="1.5" />
      <circle cx="65" cy="27" r="11" fill="#E4E9EF" stroke="#C7D0DA" strokeWidth="1.5" />
      <circle cx="31" cy="27" r="6" fill="#F5B7C4" />
      <circle cx="65" cy="27" r="6" fill="#F5B7C4" />
      {/* 脸 */}
      <circle cx="48" cy="55" r="23" fill="#E4E9EF" stroke="#C7D0DA" strokeWidth="1.5" />
      {/* 眼睛 */}
      <circle cx="39" cy="53" r="3.2" fill={INK} />
      <circle cx="57" cy="53" r="3.2" fill={INK} />
      <circle cx="40" cy="52" r="1.1" fill={HIGHLIGHT} />
      <circle cx="58" cy="52" r="1.1" fill={HIGHLIGHT} />
      {/* 鼻子 + 嘴 */}
      <circle cx="48" cy="60" r="2.6" fill="#F27E94" />
      <path
        d="M48 62.5 Q48 65 45 65.5 M48 62.5 Q48 65 51 65.5"
        stroke="#C7D0DA"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 胡须 */}
      <path
        d="M38 58 L26 56 M38 61 L26 62 M58 58 L70 56 M58 61 L70 62"
        stroke="#C7D0DA"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="33" cy="59" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
      <ellipse cx="63" cy="59" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🐮 牛 ---------- */

function OxAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="牛头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E9F1FF" />
          <stop offset="1" stopColor="#D5E4FC" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 牛角 */}
      <path
        d="M27 32 Q20 16 33 13 Q33 24 39 27 Z"
        fill="#FFF3DC"
        stroke="#D9B58C"
        strokeWidth="1.5"
      />
      <path
        d="M69 32 Q76 16 63 13 Q63 24 57 27 Z"
        fill="#FFF3DC"
        stroke="#D9B58C"
        strokeWidth="1.5"
      />
      {/* 耳朵 */}
      <circle cx="24" cy="48" r="6" fill="#F2E2CC" stroke="#E0C8A8" strokeWidth="1.5" />
      <circle cx="72" cy="48" r="6" fill="#F2E2CC" stroke="#E0C8A8" strokeWidth="1.5" />
      {/* 脸 */}
      <circle cx="48" cy="55" r="23" fill="#F2E2CC" stroke="#E0C8A8" strokeWidth="1.5" />
      {/* 额发 */}
      <circle cx="44" cy="30" r="3.5" fill="#C89B6B" />
      <circle cx="48" cy="28.5" r="3.5" fill="#C89B6B" />
      <circle cx="52" cy="30" r="3.5" fill="#C89B6B" />
      {/* 眼睛 */}
      <circle cx="39" cy="52" r="3.2" fill={INK} />
      <circle cx="57" cy="52" r="3.2" fill={INK} />
      <circle cx="40" cy="51" r="1.1" fill={HIGHLIGHT} />
      <circle cx="58" cy="51" r="1.1" fill={HIGHLIGHT} />
      {/* 口鼻 */}
      <ellipse cx="48" cy="63" rx="10" ry="7" fill="#F3C3CD" />
      <ellipse cx="44.5" cy="63" rx="1.8" ry="1.2" fill="#8A5A2B" />
      <ellipse cx="51.5" cy="63" rx="1.8" ry="1.2" fill="#8A5A2B" />
      <path
        d="M48 68 Q48 70.5 45 71 M48 68 Q48 70.5 51 71"
        stroke="#C89B6B"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="32" cy="57" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
      <ellipse cx="64" cy="57" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🐯 虎 ---------- */

function TigerAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="虎头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFEBD2" />
          <stop offset="1" stopColor="#FFDBB0" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 耳朵 */}
      <circle cx="34" cy="27" r="7" fill="#FFB45C" stroke="#ED9D3E" strokeWidth="1.5" />
      <circle cx="62" cy="27" r="7" fill="#FFB45C" stroke="#ED9D3E" strokeWidth="1.5" />
      <circle cx="34" cy="27" r="3.5" fill="#FFD9A0" />
      <circle cx="62" cy="27" r="3.5" fill="#FFD9A0" />
      {/* 脸 */}
      <circle cx="48" cy="53" r="23" fill="#FFB45C" stroke="#ED9D3E" strokeWidth="1.5" />
      {/* 头顶条纹 */}
      <rect x="42" y="26" width="4" height="8" rx="2" fill={INK} />
      <rect x="50" y="26" width="4" height="8" rx="2" fill={INK} />
      {/* 王字 */}
      <path
        d="M43.5 38.5 L52.5 38.5 M43.5 42 L52.5 42 M43.5 45.5 L52.5 45.5 M48 38.5 L48 45.5"
        stroke={INK}
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      {/* 脸颊条纹 */}
      <rect x="28" y="54" width="4" height="7" rx="2" fill={INK} />
      <rect x="30.5" y="60" width="4" height="6" rx="2" fill={INK} />
      <rect x="64" y="54" width="4" height="7" rx="2" fill={INK} />
      <rect x="61.5" y="60" width="4" height="6" rx="2" fill={INK} />
      {/* 眼睛 */}
      <circle cx="39" cy="52" r="3.2" fill={INK} />
      <circle cx="57" cy="52" r="3.2" fill={INK} />
      <circle cx="40" cy="51" r="1.1" fill={HIGHLIGHT} />
      <circle cx="58" cy="51" r="1.1" fill={HIGHLIGHT} />
      {/* 口鼻 */}
      <ellipse cx="48" cy="61" rx="9" ry="6" fill="#FFE9C9" />
      <path
        d="M45 59 Q48 57.5 51 59 Q49.5 61 48 61 Q46.5 61 45 59 Z"
        fill="#8A5A2B"
      />
      <path
        d="M48 61 Q48 63.5 45 64 M48 61 Q48 63.5 51 64"
        stroke="#8A5A2B"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 胡须 */}
      <path
        d="M36 62 L28 61 M36 64.5 L28 65.5 M60 62 L68 61 M60 64.5 L68 65.5"
        stroke="#C98B4F"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="33" cy="57" rx="4" ry="2.6" fill="#FF9D6B" opacity="0.5" />
      <ellipse cx="63" cy="57" rx="4" ry="2.6" fill="#FF9D6B" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🐰 兔 ---------- */

function RabbitAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="兔头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE1E8" />
          <stop offset="1" stopColor="#FFD0DC" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 长耳朵 */}
      <ellipse
        cx="38"
        cy="26"
        rx="8"
        ry="15.5"
        fill="#FFF8F5"
        stroke="#F3C7D2"
        strokeWidth="2"
        transform="rotate(-14 38 26)"
      />
      <ellipse cx="39" cy="26" rx="4" ry="10.5" fill="#FFB9C8" transform="rotate(-14 39 26)" />
      <ellipse
        cx="58"
        cy="26"
        rx="8"
        ry="15.5"
        fill="#FFF8F5"
        stroke="#F3C7D2"
        strokeWidth="2"
        transform="rotate(14 58 26)"
      />
      <ellipse cx="57" cy="26" rx="4" ry="10.5" fill="#FFB9C8" transform="rotate(14 57 26)" />
      {/* 脸 */}
      <circle cx="48" cy="55" r="24" fill="#FFF8F5" stroke="#F3C7D2" strokeWidth="2" />
      {/* 眼睛 */}
      <circle cx="39" cy="53" r="3.2" fill={INK} />
      <circle cx="57" cy="53" r="3.2" fill={INK} />
      <circle cx="40" cy="52" r="1.1" fill={HIGHLIGHT} />
      <circle cx="58" cy="52" r="1.1" fill={HIGHLIGHT} />
      {/* 鼻子 + 嘴 */}
      <path d="M45.5 59.5 Q48 57.5 50.5 59.5 Q49 61.5 48 61.5 Q47 61.5 45.5 59.5 Z" fill="#FF8FA8" />
      <path
        d="M48 61.5 Q48 64 44.5 64.5 M48 61.5 Q48 64 51.5 64.5"
        stroke="#F3A9BE"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 门牙 */}
      <rect x="45.6" y="62" width="4.8" height="5" rx="1.4" fill="#FFFFFF" stroke="#F3C7D2" strokeWidth="1" />
      {/* 腮红 */}
      <ellipse cx="34" cy="61" rx="4.2" ry="2.6" fill="#FF9DB8" opacity="0.55" />
      <ellipse cx="62" cy="61" rx="4.2" ry="2.6" fill="#FF9DB8" opacity="0.55" />
    </svg>
  )
}

/* ---------- 🐲 龙 ---------- */

function DragonAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="龙头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E8F8EF" />
          <stop offset="1" stopColor="#D3F0E0" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 龙角 */}
      <path
        d="M35 26 Q28 12 38 9 Q38 19 43 22 Z"
        fill="#FFE3AE"
        stroke="#E8B96B"
        strokeWidth="1.5"
      />
      <path
        d="M61 26 Q68 12 58 9 Q58 19 53 22 Z"
        fill="#FFE3AE"
        stroke="#E8B96B"
        strokeWidth="1.5"
      />
      {/* 头顶小角 */}
      <circle cx="44" cy="24" r="3" fill="#58BE84" />
      <circle cx="48" cy="21" r="3" fill="#58BE84" />
      <circle cx="52" cy="24" r="3" fill="#58BE84" />
      {/* 脸 */}
      <circle cx="48" cy="54" r="23" fill="#7FD8A4" stroke="#58BE84" strokeWidth="1.5" />
      {/* 眼睛 */}
      <circle cx="39" cy="52" r="3.4" fill={INK} />
      <circle cx="57" cy="52" r="3.4" fill={INK} />
      <circle cx="40" cy="51" r="1.2" fill={HIGHLIGHT} />
      <circle cx="58" cy="51" r="1.2" fill={HIGHLIGHT} />
      {/* 口鼻 */}
      <ellipse cx="48" cy="62" rx="9" ry="6" fill="#B9EBCB" />
      <circle cx="45" cy="61.5" r="1.5" fill="#4E9A6D" />
      <circle cx="51" cy="61.5" r="1.5" fill="#4E9A6D" />
      <path
        d="M48 65 Q48 67.5 45 68 M48 65 Q48 67.5 51 68"
        stroke="#4E9A6D"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="32.5" cy="57" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
      <ellipse cx="63.5" cy="57" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🐍 蛇 ---------- */

function SnakeAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="蛇头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F0F9E6" />
          <stop offset="1" stopColor="#DCF0CF" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 盘起的身体 */}
      <path
        d="M42 72 Q50 86 70 78"
        stroke="#A3D97A"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
      {/* 脸 */}
      <circle cx="48" cy="48" r="21" fill="#A3D97A" stroke="#84C05E" strokeWidth="1.5" />
      {/* 眼睛 */}
      <circle cx="40" cy="47" r="3.4" fill={INK} />
      <circle cx="56" cy="47" r="3.4" fill={INK} />
      <circle cx="41" cy="46" r="1.2" fill={HIGHLIGHT} />
      <circle cx="57" cy="46" r="1.2" fill={HIGHLIGHT} />
      {/* 鼻孔 + 舌头 */}
      <circle cx="45" cy="56" r="1.4" fill="#4E9A6D" />
      <circle cx="51" cy="56" r="1.4" fill="#4E9A6D" />
      <path
        d="M48 58 L53 63 M53 63 L50 66 M53 63 L56 66"
        stroke="#E87B7B"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="33" cy="52" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
      <ellipse cx="63" cy="52" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🐴 马 ---------- */

function HorseAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="马头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFF0DE" />
          <stop offset="1" stopColor="#FFE3C5" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 耳朵 */}
      <ellipse
        cx="38"
        cy="24"
        rx="5"
        ry="9"
        fill="#D9A06B"
        stroke="#C08850"
        strokeWidth="1.5"
        transform="rotate(-20 38 24)"
      />
      <ellipse cx="38" cy="24" rx="2.5" ry="5" fill="#E9C39C" transform="rotate(-20 38 24)" />
      <ellipse
        cx="58"
        cy="24"
        rx="5"
        ry="9"
        fill="#D9A06B"
        stroke="#C08850"
        strokeWidth="1.5"
        transform="rotate(20 58 24)"
      />
      <ellipse cx="58" cy="24" rx="2.5" ry="5" fill="#E9C39C" transform="rotate(20 58 24)" />
      {/* 鬃毛 */}
      <circle cx="48" cy="24" r="5" fill="#8A5A2B" />
      <circle cx="33" cy="31" r="5.5" fill="#8A5A2B" />
      <circle cx="27" cy="39" r="5.5" fill="#8A5A2B" />
      <circle cx="63" cy="31" r="5.5" fill="#8A5A2B" />
      <circle cx="69" cy="39" r="5.5" fill="#8A5A2B" />
      {/* 脸 */}
      <circle cx="48" cy="53" r="22" fill="#D9A06B" stroke="#C08850" strokeWidth="1.5" />
      {/* 眼睛 */}
      <circle cx="39" cy="51" r="3.2" fill={INK} />
      <circle cx="57" cy="51" r="3.2" fill={INK} />
      <circle cx="40" cy="50" r="1.1" fill={HIGHLIGHT} />
      <circle cx="58" cy="50" r="1.1" fill={HIGHLIGHT} />
      {/* 口鼻 */}
      <ellipse cx="48" cy="62" rx="9.5" ry="6.5" fill="#E9C39C" />
      <ellipse cx="44.5" cy="62" rx="1.8" ry="1.2" fill="#8A5A2B" transform="rotate(-10 44.5 62)" />
      <ellipse cx="51.5" cy="62" rx="1.8" ry="1.2" fill="#8A5A2B" transform="rotate(10 51.5 62)" />
      <path
        d="M48 66 Q48 68.5 45 69 M48 66 Q48 68.5 51 69"
        stroke="#8A5A2B"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="32" cy="56" rx="4" ry="2.6" fill="#FF9D6B" opacity="0.5" />
      <ellipse cx="64" cy="56" rx="4" ry="2.6" fill="#FF9D6B" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🐑 羊 ---------- */

function SheepAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="羊头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F3F4FF" />
          <stop offset="1" stopColor="#E2E6FB" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 羊毛云朵 */}
      <g fill="#FFFDF7" stroke="#E4DFF2" strokeWidth="1.5">
        <circle cx="36" cy="26" r="7" />
        <circle cx="48" cy="22" r="8" />
        <circle cx="60" cy="26" r="7" />
        <circle cx="30" cy="34" r="6" />
        <circle cx="66" cy="34" r="6" />
      </g>
      {/* 垂耳朵 */}
      <ellipse
        cx="26"
        cy="58"
        rx="5.5"
        ry="9"
        fill="#FFF7EB"
        stroke="#EFE2CF"
        strokeWidth="1.5"
        transform="rotate(15 26 58)"
      />
      <ellipse cx="26" cy="58" rx="2.8" ry="5" fill="#F5B7C4" transform="rotate(15 26 58)" />
      <ellipse
        cx="70"
        cy="58"
        rx="5.5"
        ry="9"
        fill="#FFF7EB"
        stroke="#EFE2CF"
        strokeWidth="1.5"
        transform="rotate(-15 70 58)"
      />
      <ellipse cx="70" cy="58" rx="2.8" ry="5" fill="#F5B7C4" transform="rotate(-15 70 58)" />
      {/* 脸 */}
      <circle cx="48" cy="54" r="21" fill="#FFF7EB" stroke="#EFE2CF" strokeWidth="1.5" />
      {/* 眼睛 */}
      <circle cx="40" cy="52" r="3" fill={INK} />
      <circle cx="56" cy="52" r="3" fill={INK} />
      <circle cx="41" cy="51" r="1" fill={HIGHLIGHT} />
      <circle cx="57" cy="51" r="1" fill={HIGHLIGHT} />
      {/* 鼻子 + 嘴 */}
      <path d="M46.5 58.5 Q48 57 49.5 58.5 Q48.5 59.5 48 59.5 Q47.5 59.5 46.5 58.5 Z" fill="#E8A3A3" />
      <path
        d="M48 59.5 Q48 61.5 45.5 62 M48 59.5 Q48 61.5 50.5 62"
        stroke="#E0C9A8"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="33" cy="57" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
      <ellipse cx="63" cy="57" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🐵 猴 ---------- */

function MonkeyAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="猴头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFEBDD" />
          <stop offset="1" stopColor="#FFDDC9" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 耳朵 */}
      <circle cx="24" cy="50" r="7" fill="#C68B59" stroke="#B07A4A" strokeWidth="1.5" />
      <circle cx="72" cy="50" r="7" fill="#C68B59" stroke="#B07A4A" strokeWidth="1.5" />
      <circle cx="24" cy="50" r="3.5" fill="#E8B98A" />
      <circle cx="72" cy="50" r="3.5" fill="#E8B98A" />
      {/* 脸 */}
      <circle cx="48" cy="53" r="22" fill="#C68B59" stroke="#B07A4A" strokeWidth="1.5" />
      {/* 头顶卷毛 */}
      <circle cx="48" cy="29" r="5" fill="#8A5A2B" />
      {/* 面部浅色区 */}
      <ellipse cx="48" cy="56" rx="13" ry="12.5" fill="#F5D9B5" />
      {/* 眼睛 */}
      <circle cx="40" cy="52" r="3.2" fill={INK} />
      <circle cx="56" cy="52" r="3.2" fill={INK} />
      <circle cx="41" cy="51" r="1.1" fill={HIGHLIGHT} />
      <circle cx="57" cy="51" r="1.1" fill={HIGHLIGHT} />
      {/* 鼻子 + 大笑 */}
      <circle cx="45.5" cy="59" r="1.6" fill="#B07A4A" />
      <circle cx="50.5" cy="59" r="1.6" fill="#B07A4A" />
      <path
        d="M41 61 Q48 68 55 61"
        stroke="#8A5A2B"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="31" cy="58" rx="4" ry="2.6" fill="#FF9DB8" opacity="0.45" />
      <ellipse cx="65" cy="58" rx="4" ry="2.6" fill="#FF9DB8" opacity="0.45" />
    </svg>
  )
}

/* ---------- 🐓 鸡 ---------- */

function RoosterAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="鸡头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFF6DE" />
          <stop offset="1" stopColor="#FFEFC3" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 鸡冠 */}
      <circle cx="43" cy="24" r="4.5" fill="#F28A7B" />
      <circle cx="48" cy="20.5" r="5" fill="#F28A7B" />
      <circle cx="53" cy="24" r="4.5" fill="#F28A7B" />
      {/* 脸 */}
      <circle cx="48" cy="53" r="22" fill="#FFF9F2" stroke="#F0E3CC" strokeWidth="1.5" />
      {/* 眼睛 */}
      <circle cx="39" cy="50" r="3.2" fill={INK} />
      <circle cx="57" cy="50" r="3.2" fill={INK} />
      <circle cx="40" cy="49" r="1.1" fill={HIGHLIGHT} />
      <circle cx="58" cy="49" r="1.1" fill={HIGHLIGHT} />
      {/* 喙 + 肉垂 */}
      <path d="M42 57 L54 57 L48 65 Z" fill="#F2A93B" />
      <circle cx="48" cy="70" r="3.5" fill="#F28A7B" />
      {/* 腮红 */}
      <ellipse cx="33" cy="56" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
      <ellipse cx="63" cy="56" rx="4" ry="2.6" fill="#F5A9BC" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🐶 狗 ---------- */

function DogAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="狗头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFF1E2" />
          <stop offset="1" stopColor="#FFE5C9" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 垂耳 */}
      <ellipse cx="26" cy="52" rx="7" ry="11" fill="#A9703F" transform="rotate(18 26 52)" />
      <ellipse cx="70" cy="52" rx="7" ry="11" fill="#A9703F" transform="rotate(-18 70 52)" />
      {/* 脸 */}
      <circle cx="48" cy="53" r="22" fill="#E8B98A" stroke="#D9A06B" strokeWidth="1.5" />
      {/* 眼斑 */}
      <circle cx="57" cy="41" r="5.5" fill="#A9703F" />
      {/* 眼睛 */}
      <circle cx="39" cy="51" r="3.2" fill={INK} />
      <circle cx="57" cy="51" r="3.2" fill={INK} />
      <circle cx="40" cy="50" r="1.1" fill={HIGHLIGHT} />
      <circle cx="58" cy="50" r="1.1" fill={HIGHLIGHT} />
      {/* 口鼻 */}
      <ellipse cx="48" cy="61" rx="9" ry="6.5" fill="#F5D9B5" />
      <path
        d="M44.5 59 Q48 57.5 51.5 59 Q49.5 61.5 48 61.5 Q46.5 61.5 44.5 59 Z"
        fill={INK}
      />
      <path
        d="M48 61.5 Q48 64 45 64.5 M48 61.5 Q48 64 51 64.5"
        stroke="#8A5A2B"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 小舌头 */}
      <ellipse cx="48" cy="66" rx="2.8" ry="2" fill="#F28A7B" />
      {/* 腮红 */}
      <ellipse cx="32" cy="57" rx="4" ry="2.6" fill="#FF9D6B" opacity="0.5" />
      <ellipse cx="64" cy="57" rx="4" ry="2.6" fill="#FF9D6B" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🐷 猪 ---------- */

function PigAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="猪头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFEDF0" />
          <stop offset="1" stopColor="#FFDFE6" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 耳朵 */}
      <ellipse
        cx="33"
        cy="26"
        rx="7"
        ry="9"
        fill="#F3A4B8"
        stroke="#EFA4B6"
        strokeWidth="1.5"
        transform="rotate(-25 33 26)"
      />
      <ellipse
        cx="63"
        cy="26"
        rx="7"
        ry="9"
        fill="#F3A4B8"
        stroke="#EFA4B6"
        strokeWidth="1.5"
        transform="rotate(25 63 26)"
      />
      {/* 脸 */}
      <circle cx="48" cy="53" r="23" fill="#F9B9C8" stroke="#EFA4B6" strokeWidth="1.5" />
      {/* 眼睛 */}
      <circle cx="39" cy="50" r="3.2" fill={INK} />
      <circle cx="57" cy="50" r="3.2" fill={INK} />
      <circle cx="40" cy="49" r="1.1" fill={HIGHLIGHT} />
      <circle cx="58" cy="49" r="1.1" fill={HIGHLIGHT} />
      {/* 鼻子 */}
      <ellipse cx="48" cy="59" rx="8.5" ry="6" fill="#F5A2B5" stroke="#EFA4B6" strokeWidth="1" />
      <ellipse cx="44.5" cy="58.5" rx="1.7" ry="1.2" fill="#B96A7C" />
      <ellipse cx="51.5" cy="58.5" rx="1.7" ry="1.2" fill="#B96A7C" />
      {/* 嘴 */}
      <path
        d="M48 64 Q48 66 45.5 66.5 M48 64 Q48 66 50.5 66.5"
        stroke="#D97F94"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="31.5" cy="55" rx="4" ry="2.6" fill="#FF8FA8" opacity="0.5" />
      <ellipse cx="64.5" cy="55" rx="4" ry="2.6" fill="#FF8FA8" opacity="0.5" />
    </svg>
  )
}

/* ---------- 🦁 狮子（历史头像，保留插画渲染） ---------- */

function LionAvatar() {
  const gid = useId()
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label="狮子头像">
      <defs>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE9A8" />
          <stop offset="1" stopColor="#FFD36C" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="47" fill={`url(#${gid}-bg)`} />
      {/* 鬃毛花环 */}
      <circle cx="48" cy="50" r="29" fill="#F2A93B" />
      <g fill="#F2A93B">
        <circle cx="75" cy="50" r="8.5" />
        <circle cx="67" cy="69" r="8.5" />
        <circle cx="48" cy="77" r="8.5" />
        <circle cx="29" cy="69" r="8.5" />
        <circle cx="21" cy="50" r="8.5" />
        <circle cx="29" cy="31" r="8.5" />
        <circle cx="48" cy="23" r="8.5" />
        <circle cx="67" cy="31" r="8.5" />
      </g>
      {/* 耳朵 */}
      <circle cx="35" cy="27" r="6" fill="#F2A93B" />
      <circle cx="61" cy="27" r="6" fill="#F2A93B" />
      <circle cx="35" cy="27" r="3" fill="#FFE3AE" />
      <circle cx="61" cy="27" r="3" fill="#FFE3AE" />
      {/* 脸 */}
      <circle cx="48" cy="52" r="21" fill="#FFC94A" />
      {/* 眼睛 */}
      <circle cx="40" cy="51" r="3" fill={INK} />
      <circle cx="56" cy="51" r="3" fill={INK} />
      <circle cx="41" cy="50" r="1" fill={HIGHLIGHT} />
      <circle cx="57" cy="50" r="1" fill={HIGHLIGHT} />
      {/* 口鼻 */}
      <ellipse cx="48" cy="59" rx="9.5" ry="6" fill="#FFE3AE" />
      <path
        d="M45 55.5 Q48 54 51 55.5 Q49.5 57.5 48 57.5 Q46.5 57.5 45 55.5 Z"
        fill="#8A5A2B"
      />
      <path
        d="M48 57.5 Q48 60 45.5 60.5 M48 57.5 Q48 60 50.5 60.5"
        stroke="#8A5A2B"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* 腮红 */}
      <ellipse cx="33" cy="57" rx="4" ry="2.6" fill="#FF9D6B" opacity="0.55" />
      <ellipse cx="63" cy="57" rx="4" ry="2.6" fill="#FF9D6B" opacity="0.55" />
    </svg>
  )
}

/* ---------- 映射与回退 ---------- */

/** 已绘制插画的头像（12 生肖 + 历史狮子；其余旧头像回退为 Emoji + 渐变底卡） */
const ILLUSTRATED: Record<string, () => ReactElement> = {
  '🐭': RatAvatar,
  '🐮': OxAvatar,
  '🐯': TigerAvatar,
  '🐰': RabbitAvatar,
  '🐲': DragonAvatar,
  '🐍': SnakeAvatar,
  '🐴': HorseAvatar,
  '🐑': SheepAvatar,
  '🐵': MonkeyAvatar,
  '🐓': RoosterAvatar,
  '🐶': DogAvatar,
  '🐷': PigAvatar,
  '🦁': LionAvatar,
}

/** 未绘制插画时的渐变底卡（保持绘本暖色风格） */
const FALLBACK_BG: Record<string, string> = {
  '🦁': 'from-[#FFE1A8] to-[#FFC15E]',
  '🐻': 'from-[#F0DFC8] to-[#D9B58C]',
  '🐼': 'from-[#E8E8E8] to-[#C9C9C9]',
  '🦊': 'from-[#FFE0C2] to-[#FFB27D]',
  '🐨': 'from-[#E3E1E1] to-[#BDBDBD]',
  '🐉': 'from-[#E8F8EF] to-[#D3F0E0]',
  '🐐': 'from-[#F3F4FF] to-[#E2E6FB]',
  '🐔': 'from-[#FFF6DE] to-[#FFEFC3]',
}

type Props = {
  emoji: string
  /** 尺寸类（如 h-14 w-14） */
  className?: string
}

/** 孩子头像：已绘制的显示插画，其余回退 Emoji + 渐变底卡 */
export function ChildAvatar({ emoji, className = 'h-12 w-12' }: Props) {
  const Cmp = ILLUSTRATED[emoji]
  if (Cmp) {
    return (
      <span className={`block shrink-0 ${className}`}>
        <Cmp />
      </span>
    )
  }
  const bg = FALLBACK_BG[emoji] ?? 'from-[#FFE1A8] to-[#FFC15E]'
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-[30%] bg-gradient-to-br ${bg} ${className}`}
    >
      <span className="leading-none">{emoji}</span>
    </span>
  )
}
