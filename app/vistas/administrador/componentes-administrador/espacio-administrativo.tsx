'use client'

import { createContext, useContext, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import useSWR from 'swr'
import { Check, Plus } from 'lucide-react'
import AdminDataTable from '@/app/componentes-generales/tabla-de-datos'
import {
  formulariosAdministrativosAdicionales,
  modulosAdministrativosAdicionales,
} from '@/app/vistas/administrador/componentes-administrador/modulos-administrativos-adicionales'
import InteractionDialog, { type DialogSpec } from '@/app/componentes-generales/dialogo-interaccion'
import { formulariosAdministrativos, vistasAdministrativas } from '@/app/vistas/administrador/componentes-administrador/configuracion-vistas'

type AdminRows = Record<string, string[][]>
type WorkspaceContext = {
  rows: AdminRows
  setRows: Dispatch<SetStateAction<AdminRows>>
  isLoading: boolean
  isSaving: boolean
  error: string
}

const liveViewIds = new Set(['P-23', 'P-24', 'P-27', 'P-30'])
const WorkspaceDataContext = createContext<WorkspaceContext | null>(null)

async function fetchAdminRows(url: string): Promise<AdminRows> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('No se pudieron cargar los registros de PostgreSQL.')
  return response.json() as Promise<AdminRows>
}

export function AdminWorkspaceProvider({ children }: { children: ReactNode }) {
  const { data, error, isLoading, mutate } = useSWR<AdminRows>('/api/admin-data', fetchAdminRows, {
    revalidateOnFocus: false,
  })
  const rows = useMemo(() => data ?? {}, [data])
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const setRows: Dispatch<SetStateAction<AdminRows>> = (updater) => {
    const nextRows = typeof updater === 'function' ? updater(rows) : updater
    const persistedRows = Object.fromEntries(
      Object.entries(nextRows).filter(([id]) => !liveViewIds.has(id)),
    )
    setIsSaving(true)
    setSaveError('')
    void mutate(
      fetch('/api/admin-data', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modules: persistedRows }),
      }).then(async (response) => {
        if (!response.ok) throw new Error('No se pudieron guardar los cambios en PostgreSQL.')
        const saved = await response.json() as AdminRows
        const liveRows = Object.fromEntries(
          Object.entries(rows).filter(([id]) => liveViewIds.has(id)),
        )
        return { ...saved, ...liveRows }
      }),
      { optimisticData: nextRows, rollbackOnError: true, revalidate: false },
    ).catch(() => {
      setSaveError('No se pudieron guardar los cambios. Verifica tu conexión e inténtalo de nuevo.')
    }).finally(() => setIsSaving(false))
  }

  return (
    <WorkspaceDataContext.Provider value={{
      rows,
      setRows,
      isLoading,
      isSaving,
      error: saveError || (error ? 'No se pudieron cargar los datos de tu cuenta.' : ''),
    }}>
      {children}
    </WorkspaceDataContext.Provider>
  )
}

function useWorkspaceData() {
  const data = useContext(WorkspaceDataContext)
  if (!data) throw new Error('AdminWorkspaceScreen debe estar dentro de AdminWorkspaceProvider')
  return data
}

function viewForId(id: string) {
  return vistasAdministrativas[id] ?? modulosAdministrativosAdicionales[id]
}

function formForId(id: string) {
  return formulariosAdministrativos[id] ?? formulariosAdministrativosAdicionales[id]
}

function fieldIndexes(id: string, form: DialogSpec) {
  const knownIndexes: Record<string, Record<string, number>> = {
    'P-23': { 'Nombre completo': 0, 'Correo institucional': 1, Rol: 2, Estado: 3 },
    'P-24': { 'Nombre del curso': 0, 'Programa académico': 1, Grupo: 2, Horario: 3, 'Docente responsable': 4 },
    'P-25': { 'Nombre completo': 0, 'Correo institucional': 1, 'Código estudiantil': 2, 'Estado de matrícula': 3 },
    'P-29': { Nombre: 0, Tipo: 1, Código: 2, Estado: 3 },
    'P-30': { 'Nombre del grupo': 0, Curso: 1, 'Docente responsable': 2, 'Jornada y horario': 3, 'Estudiantes activos': 4 },
    'P-31': { 'Nombre completo': 0, 'Correo institucional': 1, Ámbito: 2, Estado: 3 },
  }
  if (knownIndexes[id]) return knownIndexes[id]
  return Object.fromEntries((form.fields ?? []).map((field, index) => [field.label, index]))
}

function rowFromForm(id: string, form: DialogSpec, values: Record<string, string>, existing?: string[]) {
  const view = viewForId(id)
  if (!view) return []
  const indexes = fieldIndexes(id, form)
  return view.columns.map((_, columnIndex) => {
    const field = form.fields?.find((item) => indexes[item.label] === columnIndex)
    const value = field ? values[field.label] : existing?.[columnIndex]
    return field?.type === 'datetime-local' ? (value ?? '').replace('T', ' ') : value ?? ''
  })
}

export default function AdminWorkspaceScreen({ id }: { id: string }) {
  const { rows, setRows, isLoading, isSaving, error } = useWorkspaceData()
  const [dialog, setDialog] = useState<DialogSpec | null>(null)
  const [notice, setNotice] = useState('')
  const [editingRow, setEditingRow] = useState<string[] | null>(null)
  const view = viewForId(id)

  if (!view) return null

  const activeRows = rows[id] ?? []
  const form = formForId(id)
  const canEdit = Boolean(form && !liveViewIds.has(id))

  function openCreateForm() {
    setEditingRow(null)
    setDialog(form ? { ...form, persisted: true } : null)
  }

  function openEditForm(row: string[]) {
    if (!form) return
    const indexes = fieldIndexes(id, form)
    setEditingRow(row)
    setDialog({
      ...form,
      title: `Editar ${(form.title ?? 'registro').toLocaleLowerCase('es')}`,
      description: 'Actualiza los datos de este registro.',
      submitLabel: 'Guardar cambios',
      persisted: true,
      fields: form.fields?.map((field) => {
        const value = row[indexes[field.label] ?? -1] ?? ''
        return { ...field, value: field.type === 'datetime-local' ? value.replace(' ', 'T') : value }
      }),
    })
  }

  function saveRow(message: string, values?: Record<string, string>) {
    if (form && values) {
      const newRow = rowFromForm(id, form, values, editingRow ?? undefined)
      const nextRows = editingRow
        ? activeRows.map((row) => row === editingRow ? newRow : row)
        : [newRow, ...activeRows]
      setRows((current) => ({ ...current, [id]: nextRows }))
      setEditingRow(null)
    }
    setDialog(null)
    setNotice(message)
    window.setTimeout(() => setNotice(''), 2800)
  }

  return (
    <>
      <section className="panel data-panel admin-view-panel">
        <div className="data-toolbar admin-view-heading">
          <div>
            <span className="section-kicker">{id === 'P-27' ? 'SEGURIDAD · TRAZABILIDAD' : 'GESTIÓN ACADÉMICA · 2026-2'}</span>
            <h2>{view.title}</h2>
            <p className="toolbar-description">{view.description}</p>
            <p className={`persistence-status ${error ? 'has-error' : ''}`} role="status">
              {error || (isSaving ? 'Guardando cambios en PostgreSQL…' : isLoading ? 'Consultando PostgreSQL…' : 'Datos sincronizados con PostgreSQL')}
            </p>
          </div>
          {view.actionLabel && canEdit && (
            <button className="primary-button" type="button" onClick={openCreateForm} disabled={isLoading || isSaving || Boolean(error)}>
              <Plus size={15} />{view.actionLabel}
            </button>
          )}
        </div>
        <AdminDataTable
          columns={view.columns}
          rows={activeRows}
          rowActionLabel={view.rowActionLabel}
          onRowEdit={canEdit ? openEditForm : undefined}
          disabled={isLoading || isSaving || Boolean(error)}
          isLoading={isLoading}
          onRowDelete={canEdit ? (row) => {
            if (!window.confirm(`¿Eliminar el registro «${row[0]}» de tu cuenta?`)) return
            setRows((current) => ({ ...current, [id]: (current[id] ?? []).filter((item) => item !== row) }))
            setNotice('Registro eliminado de tu cuenta')
            window.setTimeout(() => setNotice(''), 2800)
          } : undefined}
        />
      </section>
      {notice && <div className="toast" role="status"><Check size={16} />{notice}</div>}
      {dialog && <InteractionDialog spec={dialog} onClose={() => setDialog(null)} onSave={saveRow} />}
    </>
  )
}
