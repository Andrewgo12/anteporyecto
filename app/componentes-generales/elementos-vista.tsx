'use client'

import { SearchX } from 'lucide-react'

export function StatusBadge({ value }: { value: string }) {
  const normalized = value.toLowerCase()
  const tone = ['activo', 'matriculado', 'exitoso', 'resuelta', 'operativo'].includes(normalized)
    ? 'green'
    : ['pendiente', 'en revisión', 'en revision', 'borrador'].includes(normalized)
      ? 'amber'
      : ['inactivo', 'rechazado', 'ausente'].includes(normalized)
        ? 'rose'
        : 'muted'

  return <span className={`status-pill ${tone}`}>{value}</span>
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="view-empty-state" role="status">
      <SearchX size={20} aria-hidden="true" />
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  )
}
