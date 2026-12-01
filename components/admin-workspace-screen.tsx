'use client'

import { createContext, useContext, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import useSWR from 'swr'
import { Activity, BookOpen, Check, ClipboardCheck, GraduationCap, Layers3, Plus, ShieldCheck, Users } from 'lucide-react'
import AdminDataTable from '@/components/admin-data-table'
import { additionalAdminForms, additionalAdminModules } from '@/components/additional-admin-modules'
import InteractionDialog, { type DialogSpec } from '@/components/interaction-dialog'

type AdminView = {
  title: string
  description: string
  columns: string[]
  rows: string[][]
  actionLabel?: string
  rowActionLabel?: string
}

const views: Record<string, AdminView> = {
  'P-23': {
    title: 'Usuarios registrados', description: 'Gestiona las cuentas y permisos institucionales.',
    columns: ['Nombre', 'Correo institucional', 'Rol', 'Estado', 'Último acceso'],
    rows: [
      ['Laura Gómez', 'laura.gomez@estudiantes.uniajc.edu.co', 'Estudiante', 'Activo', 'Hoy, 9:42 a. m.'],
      ['Javier Pérez', 'javier.perez@uniajc.edu.co', 'Docente', 'Activo', 'Hoy, 8:10 a. m.'],
      ['Mateo Rojas', 'mateo.rojas@estudiantes.uniajc.edu.co', 'Estudiante', 'Activo', 'Ayer, 4:26 p. m.'],
      ['Sofía Ramírez', 'sofia.ramirez@uniajc.edu.co', 'Administrador', 'Activo', '7 oct, 2:11 p. m.'],
      ['Andrés Valencia', 'andres.valencia@uniajc.edu.co', 'Docente', 'Inactivo', '6 oct, 5:03 p. m.'],
    ], actionLabel: 'Crear usuario',
  },
  'P-24': {
    title: 'Cursos y horarios', description: 'Administra la oferta académica del periodo.',
    columns: ['Curso', 'Programa', 'Grupo', 'Horario', 'Docente'],
    rows: [
      ['Fundamentos de programación', 'Ing. de Sistemas', '841A', 'Lun y jue · 10:00 a. m.', 'Javier Pérez'],
      ['Bases de datos', 'Ing. de Sistemas', '831B', 'Mar y vie · 2:00 p. m.', 'Mónica Salazar'],
      ['Matemáticas discretas', 'Ing. de Sistemas', '841A', 'Lun y mié · 8:00 a. m.', 'Carlos Ríos'],
      ['Ingeniería de software', 'Ing. de Sistemas', '802A', 'Mié · 6:00 p. m.', 'Javier Pérez'],
      ['Diseño de interfaces', 'Diseño Gráfico', '701C', 'Jue · 4:00 p. m.', 'Paula Mora'],
    ], actionLabel: 'Crear curso',
  },
  'P-25': {
    title: 'Matrículas del curso', description: 'Fundamentos de programación · Grupo 841A · Periodo 2026-2.',
    columns: ['Estudiante', 'Correo institucional', 'Código', 'Estado'],
    rows: [
      ['Laura Gómez', 'laura.gomez@estudiantes.uniajc.edu.co', '2200384', 'Matriculado'],
      ['Mateo Rojas', 'mateo.rojas@estudiantes.uniajc.edu.co', '2200417', 'Matriculado'],
      ['Valentina Cruz', 'valentina.cruz@estudiantes.uniajc.edu.co', '2200420', 'Matriculado'],
      ['Samuel Torres', 'samuel.torres@estudiantes.uniajc.edu.co', '2200442', 'Pendiente'],
      ['Camila Díaz', 'camila.diaz@estudiantes.uniajc.edu.co', '2200471', 'Pendiente'],
    ], actionLabel: 'Matricular estudiante',
  },
  'P-27': {
    title: 'Registro de auditoría', description: 'Registro de solo lectura para seguimiento y trazabilidad.',
    columns: ['Fecha y hora', 'Usuario', 'Acción', 'Entidad', 'Resultado'],
    rows: [
      ['Hoy, 9:14 a. m.', 'Javier Pérez', 'Actualizó enlace', 'Sesión · Grupo 841A', 'Exitoso'],
      ['Hoy, 8:03 a. m.', 'Sofía Ramírez', 'Creó grupo', 'Grupo 843B', 'Exitoso'],
      ['Ayer, 4:28 p. m.', 'Laura Gómez', 'Actualizó perfil', 'Cuenta de usuario', 'Exitoso'],
      ['7 oct, 2:10 p. m.', 'Sistema', 'Generó resumen', 'Notificaciones', 'Exitoso'],
      ['6 oct, 5:03 p. m.', 'Andrés Valencia', 'Actualizó permisos', 'Perfil docente', 'Pendiente'],
    ],
  },
  'P-28': {
    title: 'Reclamaciones de datos', description: 'Atiende solicitudes de consulta o eliminación de datos personales.',
    columns: ['Radicado', 'Solicitante', 'Solicitud', 'Fecha', 'Estado'],
    rows: [
      ['RD-2026-014', 'Estudiante ·•••184', 'Consulta de datos', '7 oct, 10:42 a. m.', 'En revisión'],
      ['RD-2026-012', 'Estudiante ·•••092', 'Eliminación fotografía', '5 oct, 3:10 p. m.', 'Pendiente'],
      ['RD-2026-009', 'Estudiante ·•••337', 'Consulta de datos', '2 oct, 11:25 a. m.', 'Resuelta'],
      ['RD-2026-008', 'Docente ·•••041', 'Corrección de correo', '1 oct, 9:18 a. m.', 'Pendiente'],
      ['RD-2026-006', 'Estudiante ·•••215', 'Eliminación de datos', '29 sep, 3:40 p. m.', 'Resuelta'],
    ], rowActionLabel: 'Revisar',
  },
  'P-29': {
    title: 'Catálogo académico', description: 'Organiza facultades, programas, cursos y periodos.',
    columns: ['Nombre', 'Tipo', 'Código', 'Estado'],
    rows: [
      ['Facultad de Ingeniería', 'Facultad', 'FING', 'Activo'],
      ['Ingeniería de Sistemas', 'Programa', 'IS-01', 'Activo'],
      ['Fundamentos de programación', 'Materia · Semestre 1', 'SIS-101', 'Activo'],
      ['Periodo académico 2026-2', 'Periodo', '2026-2', 'Activo'],
      ['Diseño de interfaces', 'Materia · Semestre 3', 'DIS-203', 'Borrador'],
    ], actionLabel: 'Nuevo elemento',
  },
  'P-30': {
    title: 'Grupos académicos', description: 'Crea, organiza y archiva grupos del periodo actual.',
    columns: ['Grupo', 'Materia', 'Docente', 'Jornada', 'Estudiantes'],
    rows: [
      ['841A', 'Fundamentos de programación', 'Javier Pérez', 'Mañana', '32'],
      ['831B', 'Bases de datos', 'Mónica Salazar', 'Tarde', '28'],
      ['802A', 'Ingeniería de software', 'Javier Pérez', 'Noche', '30'],
      ['843B', 'Matemáticas discretas', 'Carlos Ríos', 'Mañana', '26'],
      ['701C', 'Diseño de interfaces', 'Paula Mora', 'Tarde', '24'],
    ], actionLabel: 'Crear grupo',
  },
  'P-31': {
    title: 'Perfiles administrativos', description: 'Define perfiles institucionales y su ámbito de gestión.',
    columns: ['Nombre', 'Correo institucional', 'Ámbito', 'Estado'],
    rows: [
      ['Sofía Ramírez', 'sofia.ramirez@uniajc.edu.co', 'Institucional', 'Activo'],
      ['Andrés Valencia', 'andres.valencia@uniajc.edu.co', 'Facultad de Ingeniería', 'Activo'],
      ['María López', 'maria.lopez@uniajc.edu.co', 'Programa · Sistemas', 'Activo'],
      ['Felipe Castro', 'felipe.castro@uniajc.edu.co', 'Facultad de Ciencias', 'Pendiente'],
      ['Daniela Ortiz', 'daniela.ortiz@uniajc.edu.co', 'Institucional', 'Activo'],
    ], actionLabel: 'Asignar perfil',
  },
}

const formByView: Record<string, DialogSpec> = {
  'P-23': { title: 'Crear usuario', description: 'Registra una cuenta institucional con el rol adecuado.', successMessage: 'Usuario agregado a tu cuenta', submitLabel: 'Crear usuario', fields: [
    { label: 'Nombre completo', placeholder: 'Nombre y apellidos' },
    { label: 'Correo institucional', type: 'email', placeholder: 'nombre@uniajc.edu.co' },
    { label: 'Rol', type: 'select', options: ['Estudiante', 'Docente', 'Administrador'] },
    { label: 'Estado', type: 'select', options: ['Activo', 'Pendiente', 'Inactivo'] },
  ] },
  'P-24': { title: 'Crear curso', description: 'Completa los datos básicos para ofrecer una nueva clase.', successMessage: 'Curso agregado a tu cuenta', submitLabel: 'Crear curso', fields: [
    { label: 'Nombre del curso', placeholder: 'Nombre de la asignatura' },
    { label: 'Programa académico', placeholder: 'Ingeniería de Sistemas' },
    { label: 'Grupo', placeholder: 'Ej. 841A' },
    { label: 'Horario', placeholder: 'Lunes y miércoles · 10:00 a. m.' },
    { label: 'Docente responsable', placeholder: 'Nombre del docente' },
  ] },
  'P-25': { title: 'Matricular estudiante', description: 'Asocia un estudiante al grupo seleccionado.', successMessage: 'Matrícula agregada a tu cuenta', submitLabel: 'Matricular estudiante', fields: [
    { label: 'Nombre completo', placeholder: 'Nombre y apellidos' },
    { label: 'Correo institucional', type: 'email', placeholder: 'estudiante@estudiantes.uniajc.edu.co' },
    { label: 'Código estudiantil', placeholder: 'Ej. 2200417' },
    { label: 'Estado de matrícula', type: 'select', options: ['Matriculado', 'Pendiente'] },
  ] },
  'P-29': { title: 'Añadir al catálogo académico', description: 'Registra un elemento de la estructura académica.', successMessage: 'Elemento agregado a tu cuenta', submitLabel: 'Añadir elemento', fields: [
    { label: 'Nombre', placeholder: 'Nombre del elemento' },
    { label: 'Tipo', type: 'select', options: ['Facultad', 'Programa', 'Materia', 'Periodo'] },
    { label: 'Código', placeholder: 'Código institucional' },
    { label: 'Estado', type: 'select', options: ['Activo', 'Borrador'] },
  ] },
  'P-30': { title: 'Crear grupo académico', description: 'Organiza una clase dentro del periodo académico actual.', successMessage: 'Grupo agregado a tu cuenta', submitLabel: 'Crear grupo', fields: [
    { label: 'Nombre del grupo', placeholder: 'Ej. 843B' },
    { label: 'Curso', placeholder: 'Selecciona o escribe una materia' },
    { label: 'Docente responsable', placeholder: 'Nombre del docente' },
    { label: 'Jornada y horario', placeholder: 'Mañana · Lunes y miércoles' },
    { label: 'Estudiantes activos', placeholder: 'Ej. 28' },
  ] },
  'P-31': { title: 'Asignar perfil administrativo', description: 'Define el alcance de acceso para una cuenta autorizada.', successMessage: 'Perfil agregado a tu cuenta', submitLabel: 'Asignar perfil', fields: [
    { label: 'Nombre completo', placeholder: 'Nombre y apellidos' },
    { label: 'Correo institucional', type: 'email', placeholder: 'nombre@uniajc.edu.co' },
    { label: 'Ámbito', type: 'select', options: ['Institucional', 'Facultad de Ingeniería', 'Programa académico'] },
    { label: 'Estado', type: 'select', options: ['Activo', 'Pendiente', 'Inactivo'] },
  ] },
}

const fieldColumns: Record<string, Record<string, number>> = {
  'P-23': { 'Nombre completo': 0, 'Correo institucional': 1, Rol: 2, Estado: 3 },
  'P-24': { 'Nombre del curso': 0, 'Programa académico': 1, Grupo: 2, Horario: 3, 'Docente responsable': 4 },
  'P-25': { 'Nombre completo': 0, 'Correo institucional': 1, 'Código estudiantil': 2, 'Estado de matrícula': 3 },
  'P-29': { Nombre: 0, Tipo: 1, Código: 2, Estado: 3 },
  'P-30': { 'Nombre del grupo': 0, Curso: 1, 'Docente responsable': 2, 'Jornada y horario': 3, 'Estudiantes activos': 4 },
  'P-31': { 'Nombre completo': 0, 'Correo institucional': 1, Ámbito: 2, Estado: 3 },
}

const crudViewIds = new Set([...Object.keys(fieldColumns), ...Object.keys(additionalAdminModules)])
const viewDefaults: Record<string, string[]> = {
  'P-23': ['', '', '', 'Activo', 'Sin acceso'],
  'P-24': ['', '', '', '', ''],
  'P-25': ['', '', '', 'Pendiente'],
  'P-29': ['', '', '', 'Activo'],
  'P-30': ['', '', '', '', '0'],
  'P-31': ['', '', '', 'Activo'],
}

const moduleCopy: Record<string, { eyebrow: string; note: string; metrics: [string, string, string][] }> = {
  'P-23': { eyebrow: 'IDENTIDADES Y ACCESOS', note: 'Revisa roles, vigencia y actividad de las cuentas institucionales.', metrics: [['Estudiantes', 'Estudiante', 'blue'], ['Docentes', 'Docente', 'purple'], ['Administradores', 'Administrador', 'mint']] },
  'P-24': { eyebrow: 'OFERTA ACADÉMICA', note: 'Organiza asignaturas, programas, grupos y horarios del semestre.', metrics: [['Cursos', 'total', 'blue'], ['Programas', 'programs', 'purple'], ['Docentes vinculados', 'teachers', 'mint']] },
  'P-25': { eyebrow: 'VINCULACIÓN DE ESTUDIANTES', note: 'Controla matrículas activas y solicitudes pendientes para este grupo.', metrics: [['Matriculados', 'Matriculado', 'mint'], ['Pendientes', 'Pendiente', 'amber'], ['Registros visibles', 'total', 'blue']] },
  'P-29': { eyebrow: 'ESTRUCTURA INSTITUCIONAL', note: 'Mantén alineados los catálogos que alimentan cursos y periodos.', metrics: [['Facultades', 'Facultad', 'blue'], ['Programas', 'Programa', 'purple'], ['Materias', 'Materia', 'mint']] },
  'P-30': { eyebrow: 'ORGANIZACIÓN DE CLASES', note: 'Consulta la carga por jornada y administra los grupos del periodo.', metrics: [['Grupos abiertos', 'total', 'blue'], ['Jornadas', 'shifts', 'purple'], ['Estudiantes', 'students', 'mint']] },
  'P-31': { eyebrow: 'PERMISOS ADMINISTRATIVOS', note: 'Asigna el alcance institucional apropiado a cada persona autorizada.', metrics: [['Perfiles activos', 'Activo', 'mint'], ['Ámbitos', 'scopes', 'blue'], ['Por aprobar', 'Pendiente', 'amber']] },
}

function columnsForView(id: string) {
  return views[id] ?? additionalAdminModules[id]
}

function fieldsForView(id: string) {
  return formByView[id] ?? additionalAdminForms[id]
}

function fieldMappingForView(id: string) {
  if (fieldColumns[id]) return fieldColumns[id]
  const fields = additionalAdminModules[id]?.fields ?? []
  return Object.fromEntries(fields.map((field, index) => [field.label, index]))
}

function rowFromValues(id: string, values: Record<string, string>, existing?: string[]) {
  const mapping = fieldMappingForView(id)
  const columnByIndex = Object.fromEntries(Object.entries(mapping).map(([label, index]) => {
    const value = values[label] ?? existing?.[index] ?? ''
    const field = additionalAdminModules[id]?.fields.find((item) => item.label === label)
    return [index, field?.type === 'datetime-local' ? value.replace('T', ' ') : value]
  }))
  return columnsForView(id).columns.map((_, index) => columnByIndex[index] ?? existing?.[index] ?? viewDefaults[id]?.[index] ?? '')
}

function AdminModuleOverview({ id, rows }: { id: string; rows: string[][] }) {
  const config = moduleCopy[id]
  const isAdditionalModule = Boolean(additionalAdminModules[id])
  if (!config && !isAdditionalModule) return null
  const eyebrow = config?.eyebrow ?? 'GESTIÓN ADMINISTRATIVA'
  const note = config?.note ?? additionalAdminModules[id].description
  const metrics = config?.metrics ?? [['Registros', 'total', 'blue'], ['Estados activos', 'active', 'mint'], ['Valores únicos', 'unique', 'purple']] as [string, string, string][]
  const Icon = id === 'P-23' ? Users : id === 'P-24' || id === 'P-29' ? BookOpen : id === 'P-25' ? ClipboardCheck : id === 'P-30' ? GraduationCap : Layers3
  const valuesFor = (key: string) => {
    if (key === 'total') return String(rows.length)
    if (key === 'active') return String(rows.filter((row) => ['activo', 'activa', 'abierta', 'publicado', 'programada'].includes((row.at(-1) ?? '').toLocaleLowerCase('es'))).length)
    if (key === 'unique') return String(new Set(rows.map((row) => row[1]).filter(Boolean)).size)
    if (key === 'programs') return String(new Set(rows.map((row) => row[1])).size)
    if (key === 'teachers') return String(new Set(rows.map((row) => row[4]).filter(Boolean)).size)
    if (key === 'shifts') return String(new Set(rows.map((row) => row[3])).size)
    if (key === 'students') return String(rows.reduce((total, row) => total + (Number(row[4]) || 0), 0))
    if (key === 'scopes') return String(new Set(rows.map((row) => row[2])).size)
    const columnIndex = id === 'P-23' ? 2 : id === 'P-29' ? 1 : id === 'P-25' || id === 'P-31' ? Math.max(0, (rows[0]?.length ?? 1) - 1) : -1
    return String(rows.filter((row) => row[columnIndex]?.toLocaleLowerCase('es') === key.toLocaleLowerCase('es')).length)
  }

  return <section className="admin-module-overview" aria-label={eyebrow}>
    <div className="admin-module-copy"><div className="admin-module-icon"><Icon size={17} /></div><div><span className="section-kicker">{eyebrow}</span><p>{note}</p></div></div>
    <div className="admin-module-metrics">{metrics.map(([label, key, tone]) => <div className="admin-module-metric" key={label}><span className={`module-metric-dot ${tone}`} /><span>{label}</span><strong>{valuesFor(key)}</strong></div>)}</div>
  </section>
}

type AdminRows = Record<string, string[][]>
type AdminWorkspaceContextValue = {
  rows: AdminRows
  setRows: Dispatch<SetStateAction<AdminRows>>
  isLoading: boolean
  isSaving: boolean
  persistenceError: string
}
const AdminWorkspaceContext = createContext<AdminWorkspaceContextValue | null>(null)
const initialRows: AdminRows = Object.fromEntries(
  [...Object.entries(views), ...Object.entries(additionalAdminModules)]
    .filter(([key]) => crudViewIds.has(key))
    .map(([key, value]) => [key, value.rows]),
)

async function fetchAdminRows(url: string): Promise<AdminRows> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('No se pudieron cargar los registros de Neon.')
  return response.json() as Promise<AdminRows>
}

export function AdminWorkspaceProvider({ children }: { children: ReactNode }) {
  const { data: savedRows, error, isLoading, mutate } = useSWR<AdminRows>('/api/admin-data', fetchAdminRows, {
    revalidateOnFocus: false,
  })
  const rows = useMemo(() => ({ ...initialRows, ...savedRows }), [savedRows])
  const [isSaving, setIsSaving] = useState(false)
  const [persistenceError, setPersistenceError] = useState('')

  const setRows: Dispatch<SetStateAction<AdminRows>> = (updater) => {
    const nextRows = typeof updater === 'function' ? updater(rows) : updater
    setIsSaving(true)
    setPersistenceError('')
    void mutate(
      fetch('/api/admin-data', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modules: nextRows }),
      }).then(async (response) => {
        if (!response.ok) throw new Error('No se pudieron guardar los cambios en Neon.')
        return response.json() as Promise<AdminRows>
      }),
      { optimisticData: nextRows, rollbackOnError: true, revalidate: false },
    ).catch(() => {
      setPersistenceError('No se pudieron guardar los cambios. Verifica tu conexión e inténtalo de nuevo.')
    }).finally(() => setIsSaving(false))
  }

  const statusError = persistenceError || (error ? 'No se pudieron cargar los datos de tu cuenta.' : '')
  return <AdminWorkspaceContext.Provider value={{ rows, setRows, isLoading, isSaving, persistenceError: statusError }}>{children}</AdminWorkspaceContext.Provider>
}

function useAdminWorkspaceData() {
  const value = useContext(AdminWorkspaceContext)
  if (!value) throw new Error('AdminWorkspaceScreen debe estar dentro de AdminWorkspaceProvider')
  return value
}

export default function AdminWorkspaceScreen({ id }: { id: string }) {
  const { rows: tableRows, setRows: setTableRows, isLoading, isSaving, persistenceError } = useAdminWorkspaceData()
  const [dialog, setDialog] = useState<DialogSpec | null>(null)
  const [notice, setNotice] = useState('')
  const [editingRow, setEditingRow] = useState<string[] | null>(null)
  const baseView = columnsForView(id)
  const view = baseView ? { ...baseView, rows: tableRows[id] ?? baseView.rows } : undefined

  function openCreateForm() {
    setEditingRow(null)
    const form = fieldsForView(id)
    setDialog(form ? { ...form, title: form.title, submitLabel: form.submitLabel, persisted: true } : null)
  }

  function openEditForm(row: string[]) {
    const form = fieldsForView(id)
    if (!form) return
    const fieldMapping = fieldMappingForView(id)
    setEditingRow(row)
    setDialog({ ...form, title: `Editar ${(form.title ?? 'registro').replace(/^(Crear|Matricular|Añadir|Asignar|Programar|Asignar|Registrar|Crear)\s*/i, '').toLocaleLowerCase('es')}`, description: 'Actualiza los datos de este registro.', submitLabel: 'Guardar cambios', successMessage: 'Registro actualizado en tu cuenta', persisted: true, fields: form.fields?.map((field) => {
      const value = row[fieldMapping[field.label] ?? -1] ?? ''
      return { ...field, value: field.type === 'datetime-local' ? value.replace(' ', 'T') : value }
    }) })
  }


  function openImportForm() {
    setDialog({ title: 'Importar matrículas', description: 'Pega los códigos estudiantiles, uno por línea. Los códigos duplicados se omiten automáticamente.', successMessage: 'Matrículas importadas', submitLabel: 'Importar matrículas', persisted: true, fields: [{ label: 'Códigos de estudiante', type: 'textarea', placeholder: '2200417\n2200420' }] })
  }

  function openRequest(row: string[]) {
    setDialog({
      title: `Revisar solicitud ${row[0]}`,
      description: `${row[1]} · ${row[2]}. Actualiza el estado y deja una nota de seguimiento.`,
      successMessage: `Solicitud ${row[0]} actualizada en la vista de demostración`,
      submitLabel: 'Actualizar solicitud',
      fields: [
        { label: 'Estado de la solicitud', type: 'select', options: ['Pendiente', 'En revisión', 'Resuelta'] },
        { label: 'Nota de seguimiento', type: 'textarea', placeholder: 'Describe la gestión realizada' },
      ],
    })
  }

  function handleSave(message: string, values?: Record<string, string>) {
    if (id === 'P-25' && values?.['Códigos de estudiante']) {
      const activeRows = tableRows[id] ?? columnsForView(id).rows
      const existingCodes = new Set(activeRows.map((row) => row[2]?.trim()).filter(Boolean))
      const seenCodes = new Set<string>()
      const importedRows = values['Códigos de estudiante']
        .split(/[\n,;]+/)
        .map((code) => code.trim())
        .filter((code) => {
          if (!code || existingCodes.has(code) || seenCodes.has(code)) return false
          seenCodes.add(code)
          return true
        })
        .map((code) => ['', '', code, 'Pendiente'])

      setTableRows((current) => ({ ...current, [id]: [...importedRows, ...activeRows] }))
      setDialog(null)
      const skippedCount = values['Códigos de estudiante'].split(/[\n,;]+/).map((code) => code.trim()).filter(Boolean).length - importedRows.length
      setNotice(`${importedRows.length} matrícula${importedRows.length === 1 ? '' : 's'} importada${importedRows.length === 1 ? '' : 's'}; ${skippedCount} duplicada${skippedCount === 1 ? '' : 's'} omitida${skippedCount === 1 ? '' : 's'}`)
      window.setTimeout(() => setNotice(''), 4000)
      return
    }

    if (values && crudViewIds.has(id)) {
      const activeRows = tableRows[id] ?? columnsForView(id).rows
      const updatedRow = rowFromValues(id, values, editingRow ?? undefined)
      const updatedRows = editingRow
        ? activeRows.map((row) => row === editingRow ? updatedRow : row)
        : [updatedRow, ...activeRows]
      setTableRows((current) => ({ ...current, [id]: updatedRows }))
      setEditingRow(null)
    }
    setDialog(null)
    setNotice(message)
    window.setTimeout(() => setNotice(''), 2800)
  }

  if (id === 'P-26') return <ParametersScreen onSave={handleSave} notice={notice} />
  if (!view) return null

  return (
    <>
      <section className="panel data-panel admin-view-panel">
        <div className="data-toolbar admin-view-heading">
          <div>
            <span className="section-kicker">{id === 'P-27' ? 'SEGURIDAD · TRAZABILIDAD' : 'GESTIÓN ACADÉMICA · 2026-2'}</span>
            <h2>{view.title}</h2>
            <p className="toolbar-description">{view.description}</p>
            <p className={`persistence-status ${persistenceError ? 'has-error' : ''}`} role="status">
              {persistenceError || (isSaving ? 'Guardando cambios…' : isLoading ? 'Sincronizando registros…' : 'Datos privados guardados en Neon')}
            </p>
          </div>
          <div className="admin-view-actions">
            {id === 'P-25' && <button className="outline-button" type="button" onClick={openImportForm} disabled={isLoading || isSaving || Boolean(persistenceError)}>Importar matrículas</button>}
            {view.actionLabel && <button className="primary-button" type="button" onClick={openCreateForm} disabled={isLoading || isSaving || Boolean(persistenceError)}><Plus size={15} />{view.actionLabel}</button>}
          </div>
        </div>
        {crudViewIds.has(id) && <AdminModuleOverview id={id} rows={view.rows} />}
        <AdminDataTable
          columns={view.columns}
          rows={view.rows}
          rowActionLabel={view.rowActionLabel}
          onRowAction={view.rowActionLabel ? openRequest : undefined}
          onRowEdit={crudViewIds.has(id) ? openEditForm : undefined}
          disabled={isLoading || isSaving || Boolean(persistenceError)}
          onRowDelete={crudViewIds.has(id) ? (row) => {
            if (!window.confirm(`¿Eliminar el registro «${row[0]}» de tu cuenta?`)) return
            setTableRows((current) => ({ ...current, [id]: (current[id] ?? columnsForView(id).rows).filter((item) => item !== row) }))
            setNotice('Registro eliminado de tu cuenta')
            window.setTimeout(() => setNotice(''), 2800)
          } : undefined}
        />
      </section>
      {notice && <div className="toast" role="status"><Check size={16} />{notice}</div>}
      {dialog && <InteractionDialog spec={dialog} notificationsRead={false} onClose={() => setDialog(null)} onSave={handleSave} onMarkNotificationsRead={() => setDialog(null)} />}
    </>
  )
}

const parameters = [
  { label: 'Ventana de verificación de asistencia', description: 'Tiempo disponible para responder la pregunta de verificación.', options: ['3 minutos', '5 minutos', '10 minutos'] },
  { label: 'Bloqueo de enlace antes de clase', description: 'El enlace queda bloqueado antes del inicio de la sesión.', options: ['30 minutos', '15 minutos', 'Sin bloqueo'] },
  { label: 'Retención de registros de asistencia', description: 'Periodo de conservación según política institucional.', options: ['12 meses', '6 meses', '24 meses'] },
  { label: 'Notificación de dudas nuevas', description: 'Frecuencia de avisos al docente responsable.', options: ['Resumen diario', 'Inmediata', 'Semanal'] },
]

function ParametersScreen({ onSave, notice }: { onSave: (message: string) => void; notice: string }) {
  const [values, setValues] = useState(parameters.map((parameter) => parameter.options[0]))

  return (
    <>
      <section className="panel settings-panel">
        <div className="data-toolbar">
          <div><span className="section-kicker">CONFIGURACIÓN INSTITUCIONAL</span><h2>Parámetros del sistema</h2></div>
          <button className="outline-button" type="button" onClick={() => onSave('Historial de cambios abierto')}><Activity size={15} />Historial de cambios</button>
        </div>
        <div className="parameter-list">
          {parameters.map((parameter, index) => (
            <label className="parameter-row" key={parameter.label}>
              <span><strong>{parameter.label}</strong><p>{parameter.description}</p></span>
              <select aria-label={parameter.label} value={values[index]} onChange={(event) => setValues((current) => current.map((value, itemIndex) => itemIndex === index ? event.target.value : value))}>
                {parameter.options.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
          ))}
        </div>
        <button className="primary-button" type="button" onClick={() => onSave('Parámetros guardados en la vista de demostración')}><ShieldCheck size={15} />Guardar cambios</button>
      </section>
      {notice && <div className="toast" role="status"><Check size={16} />{notice}</div>}
    </>
  )
}
