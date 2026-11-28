import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { error: Error | null }

/**
 * 全局错误边界：捕获渲染/生命周期中的未处理异常，
 * 对 IndexedDB 常见错误（QuotaExceededError、DataError 等）给出备份恢复指引。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info)
  }

  private handleReload = () => {
    this.setState({ error: null })
    window.location.reload()
  }

  render() {
    if (!this.state.error) return this.props.children

    const err = this.state.error
    const isQuota = err.name === 'QuotaExceededError' || err.message?.includes('Quota')
    const isIDBError =
      isQuota ||
      err.name === 'DataError' ||
      err.name === 'InvalidStateError' ||
      err.message?.includes('IndexedDB')

    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center bg-cream px-6 text-center text-cocoa">
        <div className="mb-4 text-5xl">😵</div>
        <h2 className="text-xl font-bold">出了点小问题</h2>
        <p className="mt-2 text-sm text-muted">
          {isIDBError
            ? '数据存储可能有问题，建议先清理浏览器缓存，再尝试从备份恢复数据。'
            : '应用遇到了意外错误，请重新打开试试。'}
        </p>
        <p className="mt-1 break-all text-[11px] text-cocoa/40">{err.message}</p>
        <button
          type="button"
          onClick={this.handleReload}
          className="mt-4 rounded-full bg-sun px-6 py-2.5 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E]"
        >
          重新加载
        </button>
      </div>
    )
  }
}
