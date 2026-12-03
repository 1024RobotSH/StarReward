import type { ReactNode } from 'react'

type Props = {
  children: ReactNode
  className?: string
}

/** 卡片容器：22px 圆角 + 1px 描边 + 统一阴影（设计系统 Token） */
export function Card({ children, className = '' }: Props) {
  return (
    <div
      className={`card-surface rounded-[22px] border border-line bg-white p-4 shadow-[0_4px_12px_rgba(133,99,48,0.06)] ${className}`}
    >
      {children}
    </div>
  )
}
