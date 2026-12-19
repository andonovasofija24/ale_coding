import { X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import { useDialogKeys } from '../lib/keys'

/** A dialog over the page: Escape, × or a click on the dimmed background closes it; ↑ / ↓ scroll it. */
export default function Modal({ title, onClose, wide = false, children }: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  const { t } = useLanguage()
  const backdrop = useDialogKeys(onClose)
  return (
    <div className="fixed inset-0 z-50 bg-ink/50 flex items-start sm:items-center justify-center p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-label={title}
      {...backdrop}>
      <div className={`card-stamp w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} p-5 max-h-[90vh] flex flex-col overflow-y-auto`}>
        <div className="flex items-center gap-2">
          <h2 className="font-extrabold text-lg flex-1">{title}</h2>
          <button className="btn-ghost btn-sm px-1.5" onClick={onClose} aria-label={t('form.cancel')}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
