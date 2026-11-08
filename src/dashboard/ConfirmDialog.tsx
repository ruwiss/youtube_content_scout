import { useEffect, useRef, type ReactNode } from 'react'
import { t } from '../shared/i18n'

interface Props {
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  confirmDisabled?: boolean
  /** Extra content under the body (quota estimate, etc.) */
  extra?: ReactNode
}

let dialogSeq = 0

/** Modal confirm card: Escape or a backdrop click cancels. */
export function ConfirmDialog({
  title,
  children,
  extra,
  confirmLabel,
  onConfirm,
  onCancel,
  confirmDisabled,
}: Props) {
  const copy = t()
  const idRef = useRef(`confirm-title-${++dialogSeq}`)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef(onCancel)
  cancelRef.current = onCancel

  useEffect(() => {
    confirmRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="confirm-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="confirm-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={idRef.current}
        onClick={(e) => e.stopPropagation()}
      >
        <p id={idRef.current} className="confirm-title">
          {title}
        </p>
        <p className="confirm-body">{children}</p>
        {extra}
        <div className="confirm-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            {copy.dismiss}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className="btn btn-primary"
            disabled={confirmDisabled}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export interface QuotaEstimateData {
  channels: number
  units: number
  remaining: number
}

/** "≈X units · Y channels · Z left today", warning style when it will not fit. */
export function QuotaEstimateLine({ estimate }: { estimate: QuotaEstimateData | 'loading' | null }) {
  const copy = t()
  if (!estimate) return null
  if (estimate === 'loading') return <p className="quota-estimate">{copy.quotaEstimateLoading}</p>
  const over = estimate.units > estimate.remaining
  return (
    <p className={`quota-estimate ${over ? 'warn' : ''}`} role={over ? 'alert' : undefined}>
      {copy.quotaEstimate(estimate.units, estimate.channels, estimate.remaining)}
      {over ? <span className="quota-estimate-note">{copy.quotaEstimateOver}</span> : null}
    </p>
  )
}
