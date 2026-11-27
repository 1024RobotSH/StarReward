import type { ReactNode } from 'react'

type Props = {
  children: ReactNode
  className?: string
}

/** 卡片容器（PRD 4.1 卡片式布局） */
export function Card({ children, className = '' }: Props) {
  return <div className={`rounded-3xl bg-white/80 p-4 shadow-sm ${className}`}>{children}</div>
}
