import { useLang } from '../lib/i18n'

// Переключатель языка интерфейса: O‘zbekcha / Русский
export default function LangSwitch({ dark = false }: { dark?: boolean }) {
  const [lang, setLang] = useLang()
  return (
    <div role="radiogroup" aria-label="Til / Язык" className={`flex rounded-lg p-0.5 text-xs font-medium ${dark ? 'bg-white/8' : 'bg-raised ring-1 ring-line'}`}>
      {(['uz', 'ru'] as const).map((l) => (
        <button key={l} role="radio" aria-checked={lang === l} onClick={() => setLang(l)}
          className={`h-7 rounded-md px-2.5 transition-colors ${lang === l ? (dark ? 'bg-white/15 text-nav-fg' : 'bg-panel text-fg shadow-sm') : dark ? 'text-nav-muted hover:text-nav-fg' : 'text-fg-faint hover:text-fg'}`}>
          {l === 'uz' ? 'UZ' : 'RU'}
        </button>
      ))}
    </div>
  )
}
