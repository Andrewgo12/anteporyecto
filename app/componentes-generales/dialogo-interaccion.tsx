'use client'

import { useEffect, useRef, type FormEvent } from 'react'
import { CalendarDays, Check, X } from 'lucide-react'

export type DialogField = {
  label: string
  placeholder?: string
  type?: 'text' | 'email' | 'date' | 'datetime-local' | 'textarea' | 'select'
  options?: string[]
  value?: string
}


export type DialogSpec = {
  title?: string
  description?: string
  fields?: DialogField[]
  successMessage?: string
  submitLabel?: string
  persisted?: boolean
}

export default function InteractionDialog({ spec, onClose, onSave }: {
  spec: DialogSpec
  onClose: () => void
  onSave: (message: string, values?: Record<string, string>) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => { if (dialog?.open) dialog.close() }
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const values = Object.fromEntries(Array.from(formData.entries()).map(([key, value]) => [key, String(value)]))
    onSave(spec.successMessage ?? (
      spec.persisted
        ? 'Cambios guardados en PostgreSQL'
        : 'Esta acción todavía no está conectada a PostgreSQL'
    ), values)
  }

  return (
    <dialog
      ref={dialogRef}
      className="aula-dialog"
      aria-labelledby="interaction-dialog-title"
      aria-describedby="interaction-dialog-description"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <section className="dialog-card">
        <header className="dialog-header">
          <div className="dialog-heading-icon"><CalendarDays size={18} /></div>
          <div className="dialog-heading-copy">
            <span className="section-kicker">AULA+ · ACCIÓN</span>
            <h2 id="interaction-dialog-title">{spec.title}</h2>
            <p id="interaction-dialog-description">{spec.description}</p>
          </div>
          <button className="dialog-close" type="button" aria-label="Cerrar ventana" onClick={onClose}><X size={17} /></button>
        </header>

        <form className="dialog-form" onSubmit={handleSubmit}>
          <div className="dialog-fields">
            {(spec.fields ?? []).map((field) => (
              <label className={`dialog-field ${field.type === 'textarea' ? 'dialog-field-wide' : ''}`} key={field.label}>
                <span>{field.label}</span>
                {field.type === 'textarea'
                  ? <textarea required name={field.label} defaultValue={field.value} placeholder={field.placeholder} rows={3} />
                  : field.type === 'select'
                    ? <select required name={field.label} defaultValue={field.value ?? ''}><option value="" disabled>Selecciona una opción</option>{field.options?.map((option) => <option key={option}>{option}</option>)}</select>
                    : <input required name={field.label} type={field.type ?? 'text'} defaultValue={field.value} placeholder={field.placeholder} />}
              </label>
            ))}
          </div>
          <p className="dialog-demo-note"><span />{spec.persisted ? 'Los cambios se guardan en PostgreSQL y se asocian a tu cuenta.' : 'Esta acción aún no guarda datos en PostgreSQL.'}</p>
          <footer className="dialog-footer">
            <button className="outline-button" type="button" onClick={onClose}>Cancelar</button>
            <button className="primary-button" type="submit"><Check size={15} />{spec.submitLabel ?? 'Guardar cambios'}</button>
          </footer>
        </form>
      </section>
    </dialog>
  )
}
