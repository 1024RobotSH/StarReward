import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/common/ErrorBoundary'

// 兼容旧版 iOS Safari（15.4 以下没有 Object.hasOwn）
if (typeof Object.hasOwn !== 'function') {
  ;(Object as unknown as Record<string, unknown>).hasOwn = (obj: object, key: PropertyKey) =>
    Object.prototype.hasOwnProperty.call(obj, key)
}

/** 加载失败时显示可见提示，避免白屏（PRD 22：主要功能有明确反馈） */
function showFatal(message: string): void {
  const root = document.getElementById('root')
  if (!root || root.childElementCount > 0) return
  root.style.cssText =
    'padding:32px 24px;color:#6B4F3A;background:#FFF7E8;font-size:15px;line-height:1.7;font-family:system-ui,-apple-system,"Segoe UI",sans-serif'
  root.textContent = `星愿加载失败：${message}\n\n请尝试：\n1. 刷新页面\n2. 检查网络连接\n3. 升级浏览器 / iOS 版本\n\n如果问题持续，请将以上错误信息反馈给开发者。`
}

window.addEventListener('error', (event) => {
  if (event.error) {
    showFatal(
      event.error instanceof Error ? `${event.error.name}: ${event.error.message}` : String(event.error),
    )
  }
})

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason
  showFatal(reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason))
})

try {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
} catch (error) {
  showFatal(error instanceof Error ? `${error.name}: ${error.message}` : String(error))
}
