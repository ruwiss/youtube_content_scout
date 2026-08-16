import type { Locale } from './i18n'
import { t } from './i18n'

export function LocaleSwitch({
  locale,
  onChange,
}: {
  locale: Locale
  onChange: (locale: Locale) => void
}) {
  const copy = t()
  return (
    <div className="locale-switch" role="group" aria-label={copy.language}>
      <button
        type="button"
        className={locale === 'en' ? 'is-active' : ''}
        aria-pressed={locale === 'en'}
        onClick={() => onChange('en')}
      >
        EN
      </button>
      <button
        type="button"
        className={locale === 'tr' ? 'is-active' : ''}
        aria-pressed={locale === 'tr'}
        onClick={() => onChange('tr')}
      >
        TR
      </button>
    </div>
  )
}
