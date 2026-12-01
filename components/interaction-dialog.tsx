'use client'

import { useEffect, useRef, type FormEvent } from 'react'
import { Bell, BookOpen, CalendarDays, Check, Clock3, Link2, X } from 'lucide-react'

export type DialogField = {
  label: string
  placeholder?: string
  type?: 'text' | 'email' | 'date' | 'datetime-local' | 'textarea' | 'select'
  options?: string[]
  value?: string
}


export type DialogSpec = {
  kind?: 'notifications'
  title?: string
  description?: string
  fields?: DialogField[]
  successMessage?: string
  submitLabel?: string
  persisted?: boolean
}

const notificationItems = [
  { icon: Link2, title: 'Enlace actualizado', body: 'El docente publicó un nuevo enlace para Fundamentos de programación.', time: 'Hoy, 9:14 a. m.', tone: 'blue' },
  { icon: Clock3, title: 'Entrega próxima', body: 'El Taller 04 vence mañana a las 11:59 p. m.', time: 'Ayer, 4:30 p. m.', tone: 'amber' },
  { icon: BookOpen, title: 'Nueva respuesta', body: 'Javier Pérez respondió tu pregunta en el muro del curso.', time: '7 oct, 2:10 p. m.', tone: 'purple' },
]

export default function InteractionDialog({ spec, notificationsRead, onClose, onSave, onMarkNotificationsRead }: {
  spec: DialogSpec
  notificationsRead: boolean
  onClose: () => void
  onSave: (message: string, values?: Record<string, string>) => void
  onMarkNotificationsRead: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const isNotifications = spec.kind === 'notifications'

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => { if (dialog?.open) dialog.close() }
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const values = Object.fromEntries(Array.from(formData.entries()).map(([key, value]) => [key, String(value)]))
    onSave(spec.successMessage ?? 'Cambios guardados en esta vista de demostración', values)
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
          <div className="dialog-heading-icon">{isNotifications ? <Bell size={18} /> : <CalendarDays size={18} />}</div>
          <div className="dialog-heading-copy">
            <span className="section-kicker">{isNotifications ? 'CENTRO DE ACTIVIDAD' : 'AULA+ · ACCIÓN RÁPIDA'}</span>
            <h2 id="interaction-dialog-title">{isNotifications ? 'Tus notificaciones' : spec.title}</h2>
            <p id="interaction-dialog-description">{isNotifications ? 'Novedades recientes de tus cursos y actividades.' : spec.description}</p>
          </div>
          <button className="dialog-close" type="button" aria-label="Cerrar ventana" onClick={onClose}><X size={17} /></button>
        </header>

        {isNotifications ? (
          <>
            <div className="dialog-notification-list">
              {notificationItems.map(({ icon: Icon, title, body, time, tone }) => (
                <article className={`dialog-notification ${notificationsRead ? 'read' : ''}`} key={title}>
                  <div className={`dialog-notification-icon ${tone}`}><Icon size={16} /></div>
                  <div className="dialog-notification-copy"><strong>{title}</strong><p>{body}</p><small>{time}</small></div>
                  {!notificationsRead && <span className="dialog-unread-dot" aria-label="No leída" />}
                </article>
              ))}
            </div>
            <footer className="dialog-footer">
              <button className="outline-button" type="button" onClick={onClose}>Cerrar</button>
              <button className="primary-button" type="button" onClick={onMarkNotificationsRead} disabled={notificationsRead}><Check size={15} />{notificationsRead ? 'Todo leído' : 'Marcar todo como leído'}</button>
            </footer>
          </>
        ) : (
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
            <p className="dialog-demo-note"><span />{spec.persisted ? 'Los cambios se guardan de forma privada en tu cuenta.' : 'Los datos se muestran únicamente como demostración y no se envían a un servidor.'}</p>
            <footer className="dialog-footer">
              <button className="outline-button" type="button" onClick={onClose}>Cancelar</button>
              <button className="primary-button" type="submit"><Check size={15} />{spec.submitLabel ?? 'Guardar cambios'}</button>
            </footer>
          </form>
        )}
      </section>
    </dialog>
  )
}
