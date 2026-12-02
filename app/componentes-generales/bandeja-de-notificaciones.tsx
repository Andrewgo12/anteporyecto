'use client'

import { useEffect, useState } from 'react'
import { Bell, BookOpen, CheckCheck, Clock3, Link2 } from 'lucide-react'
import { EmptyState } from '@/app/componentes-generales/elementos-vista'

type Notification = {
  id: string
  tipo: string
  titulo: string
  cuerpo: string
  leida: boolean
  creado_en: string
}

type NotificationState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; notifications: Notification[] }

function iconForType(type: string) {
  if (type.includes('enlace')) return Link2
  if (type.includes('tarea') || type.includes('entrega')) return Clock3
  if (type.includes('duda') || type.includes('respuesta')) return BookOpen
  return Bell
}

export default function NotificationsScreen() {
  const [state, setState] = useState<NotificationState>({ status: 'loading' })
  const [isSaving, setIsSaving] = useState(false)

  async function loadNotifications(signal?: AbortSignal) {
    const response = await fetch('/api/notifications', { cache: 'no-store', signal })
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.error ?? 'No se pudieron consultar las notificaciones.')
    setState({ status: 'ready', notifications: payload.notifications as Notification[] })
  }

  useEffect(() => {
    const controller = new AbortController()
    loadNotifications(controller.signal).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setState({
        status: 'error',
        message: error instanceof Error ? error.message : 'No se pudieron consultar las notificaciones.',
      })
    })
    return () => controller.abort()
  }, [])

  async function markAsRead() {
    setIsSaving(true)
    try {
      const response = await fetch('/api/notifications', { method: 'PATCH' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error ?? 'No se pudieron actualizar las notificaciones.')
      await loadNotifications()
    } catch (error) {
      setState({
        status: 'error',
        message: error instanceof Error ? error.message : 'No se pudieron actualizar las notificaciones.',
      })
    } finally {
      setIsSaving(false)
    }
  }

  const notifications = state.status === 'ready' ? state.notifications : []
  const hasUnread = notifications.some((notification) => !notification.leida)

  return (
    <section className="panel data-panel">
      <div className="data-toolbar">
        <div>
          <span className="section-kicker">NOTIFICACIONES · POSTGRESQL</span>
          <h2>{hasUnread ? 'Tienes avisos sin leer' : 'Bandeja de notificaciones'}</h2>
        </div>
        <button
          className="text-button"
          type="button"
          onClick={() => void markAsRead()}
          disabled={!hasUnread || isSaving || state.status !== 'ready'}
        >
          <CheckCheck size={15} />
          {isSaving ? 'Actualizando…' : 'Marcar todas como leídas'}
        </button>
      </div>
      {state.status === 'loading' && (
        <EmptyState title="Consultando PostgreSQL" description="Cargando las notificaciones de tu cuenta." />
      )}
      {state.status === 'error' && <p className="persistence-status has-error" role="alert">{state.message}</p>}
      {state.status === 'ready' && notifications.length === 0 && (
        <EmptyState title="No tienes notificaciones" description="Los avisos de tus cursos aparecerán aquí." />
      )}
      {state.status === 'ready' && notifications.length > 0 && (
        <div className="notification-list">
          {notifications.map((notification) => {
            const Icon = iconForType(notification.tipo.toLocaleLowerCase('es'))
            return (
              <article className={notification.leida ? 'notification-row read' : 'notification-row'} key={notification.id}>
                <div className="notification-icon blue"><Icon size={17} /></div>
                <div>
                  <strong>{notification.titulo}</strong>
                  <p>{notification.cuerpo}</p>
                  <small>{new Date(notification.creado_en).toLocaleString('es-CO')}</small>
                </div>
                {!notification.leida && <span className="unread-dot" aria-label="No leída" />}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
