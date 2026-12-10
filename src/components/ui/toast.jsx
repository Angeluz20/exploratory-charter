import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useT } from '../../i18n/index.jsx'

const DURATION_MS = 3800
const EXIT_MS = 180

const TYPE_CONFIG = {
  success: { icon: CheckCircle2, iconClass: 'text-sev-low', border: 'border-sev-low/30' },
  error: { icon: XCircle, iconClass: 'text-sev-high', border: 'border-sev-high/30' },
  warning: { icon: AlertTriangle, iconClass: 'text-sev-med', border: 'border-sev-med/30' },
  info: { icon: Info, iconClass: 'text-primary', border: 'border-white/[0.16]' },
}

function ToastItem({ toast, onDismiss }) {
  const { t } = useT()
  const [closing, setClosing] = useState(false)
  const { icon: Icon, iconClass, border } = TYPE_CONFIG[toast.type] || TYPE_CONFIG.info

  const remainingRef = useRef(toast.action ? DURATION_MS * 2 : DURATION_MS)
  const startedAtRef = useRef(null)
  const timerRef = useRef(null)

  const close = () => {
    clearTimeout(timerRef.current)
    timerRef.current = null
    setClosing(true)
    setTimeout(() => onDismiss(toast.id), EXIT_MS)
  }

  const arm = (ms) => {
    startedAtRef.current = Date.now()
    timerRef.current = setTimeout(close, ms)
  }

  useEffect(() => {
    arm(remainingRef.current)
    return () => clearTimeout(timerRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast.id])

  const pause = () => {
    if (!timerRef.current) return
    clearTimeout(timerRef.current)
    timerRef.current = null
    remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current))
  }

  const resume = () => {
    if (closing || timerRef.current) return
    arm(remainingRef.current)
  }

  return (
    <div
      role="status"
      onMouseEnter={pause}
      onMouseLeave={resume}
      className={cn(
        'pointer-events-auto flex items-center gap-2.5 rounded-lg border px-4 py-3',
        'bg-surface-high shadow-[0_6px_20px_rgba(0,0,0,0.45)]',
        'max-w-[380px]',
        border,
        closing
          ? 'animate-out fade-out-0 slide-out-to-bottom-2 duration-150'
          : 'animate-in fade-in-0 slide-in-from-bottom-2 zoom-in-95 duration-200',
      )}
    >
      <Icon size={16} className={cn('flex-shrink-0', iconClass)} />
      <span className="text-sm font-medium text-on-surface leading-snug">{toast.msg}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => { toast.action.onClick(); close() }}
          className="ml-1 flex-shrink-0 rounded-md px-2 py-0.5 text-sm font-semibold text-primary hover:bg-white/[0.08] transition-colors"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={close}
        aria-label={t('common.close')}
        className="ml-1 flex-shrink-0 text-on-s3 hover:text-on-surface transition-colors"
      >
        <X size={14} />
      </button>
    </div>
  )
}

export function Toaster({ toasts, onDismiss }) {
  if (!toasts?.length) return null
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex flex-col items-center gap-2 pointer-events-none">
      {toasts.map(t => (
        <ToastItem key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  )
}
