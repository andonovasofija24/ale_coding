import { X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

/** A dialog over the page: Escape or × closes it. */
export default function Modal({ title, onClose, wide = false, children }: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  const { t } = useLanguage()
  return (
    <div className="fixed inset-0 z-50 bg-ink/50 flex items-start sm:items-center justify-center p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-label={title}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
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
