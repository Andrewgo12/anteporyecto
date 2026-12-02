'use client'

import { useEffect, useState } from 'react'
import { CalendarDays, ClipboardCheck, MessageCircleQuestion, NotebookPen } from 'lucide-react'
import AdminDataTable from '@/app/componentes-generales/tabla-de-datos'
import { EmptyState } from '@/app/componentes-generales/elementos-vista'
import AccionesVistasAcademicas from '@/app/vistas/componentes-generales/acciones-vistas-academicas'

type Registro = Record<string, unknown>
type Curso = { id: string; materia: string; numero_grupo: string; periodo: string }
type EstadoConsulta =
  | { estado: 'cargando' }
  | { estado: 'error'; mensaje: string }
  | { estado: 'listo'; registros: Registro[]; resumen?: Record<string, number>; cursos?: Curso[]; estudiantes?: Registro[]; sesiones?: Registro[] }

const columnasPorVista: Record<string, { titulo: string; columnas: string[]; campos: string[] }> = {
  'P-08': { titulo: 'Clases y sesiones', columnas: ['Curso', 'Grupo', 'Sesión', 'Inicio', 'Horario', 'Estado'], campos: ['materia', 'numero_grupo', 'numero', 'inicio_programado', 'horario', 'estado'] },
  'P-09': { titulo: 'Sesiones disponibles para asistencia', columnas: ['Curso', 'Grupo', 'Sesión', 'Inicio', 'Estado', 'Asistencia'], campos: ['materia', 'numero_grupo', 'numero', 'inicio_programado', 'estado', 'verificacion_abierta_en'] },
  'P-10': { titulo: 'Historial de asistencia', columnas: ['Estudiante', 'Curso', 'Grupo', 'Sesión', 'Ingreso', 'Estado'], campos: ['estudiante', 'materia', 'numero_grupo', 'inicio_programado', 'ingreso_en', 'estado'] },
  'P-11': { titulo: 'Dudas de mis cursos', columnas: ['Curso', 'Grupo', 'Pregunta', 'Estado', 'Creada', 'Respuesta'], campos: ['materia', 'numero_grupo', 'contenido', 'estado', 'creado_en', 'respuesta'] },
  'P-13': { titulo: 'Tareas y entregas', columnas: ['Tarea', 'Curso', 'Grupo', 'Fecha límite', 'Entregada'], campos: ['titulo', 'materia', 'numero_grupo', 'fecha_limite', 'entregada'] },
  'P-15': { titulo: 'Enlaces de sesión de mis cursos', columnas: ['Curso', 'Grupo', 'Sesión', 'Inicio', 'Plataforma', 'Enlace vigente'], campos: ['materia', 'numero_grupo', 'numero', 'inicio_programado', 'plataforma', 'enlace_vigente'] },
  'P-16': { titulo: 'Asistencia por sesión', columnas: ['Estudiante', 'Curso', 'Grupo', 'Sesión', 'Ingreso', 'Estado'], campos: ['estudiante', 'materia', 'numero_grupo', 'inicio_programado', 'ingreso_en', 'estado'] },
  'P-18': { titulo: 'Informe de asistencia', columnas: ['Estudiante', 'Curso', 'Grupo', 'Sesión', 'Ingreso', 'Estado'], campos: ['estudiante', 'materia', 'numero_grupo', 'inicio_programado', 'ingreso_en', 'estado'] },
  'P-19': { titulo: 'Dudas pendientes de respuesta', columnas: ['Curso', 'Grupo', 'Estudiante', 'Pregunta', 'Estado', 'Respuesta'], campos: ['materia', 'numero_grupo', 'autor', 'contenido', 'estado', 'respuesta'] },
  'P-21': { titulo: 'Tareas de los cursos asignados', columnas: ['Tarea', 'Curso', 'Grupo', 'Fecha límite', 'Entregas'], campos: ['titulo', 'materia', 'numero_grupo', 'fecha_limite', 'entregas'] },
  'P-25': { titulo: 'Matrículas por curso', columnas: ['Estudiante', 'Correo', 'Estado', 'Fecha de matrícula'], campos: ['estudiante', 'email', 'estado', 'creado_en'] },
  'P-26': { titulo: 'Parámetros del sistema', columnas: ['Parámetro', 'Valor', 'Descripción', 'Actualizado'], campos: ['clave', 'valor', 'descripcion', 'actualizado_en'] },
  'P-29': { titulo: 'Catálogo académico', columnas: ['Tipo', 'Identificador', 'Nombre', 'Estado'], campos: ['tipo', 'id', 'nombre', 'activo'] },
  'P-31': { titulo: 'Ámbitos administrativos', columnas: ['Cuenta', 'Correo', 'Programa', 'Asignado el'], campos: ['name', 'email', 'programa', 'creado_en'] },
  'P-32': { titulo: 'Grupos académicos asignados', columnas: ['Curso', 'Grupo', 'Sesión', 'Inicio', 'Horario', 'Estado'], campos: ['materia', 'numero_grupo', 'numero', 'inicio_programado', 'horario', 'estado'] },
  'P-33': { titulo: 'Agenda de clases', columnas: ['Curso', 'Grupo', 'Sesión', 'Inicio', 'Horario', 'Enlace vigente'], campos: ['materia', 'numero_grupo', 'numero', 'inicio_programado', 'horario', 'enlace_vigente'] },
}

const iconosResumen = [
  { campo: 'cursos', etiqueta: 'Cursos activos', Icono: NotebookPen },
  { campo: 'sesiones_hoy', etiqueta: 'Sesiones de hoy', Icono: CalendarDays },
  { campo: 'dudas_pendientes', etiqueta: 'Dudas pendientes', Icono: MessageCircleQuestion },
  { campo: 'tareas_abiertas', etiqueta: 'Tareas abiertas', Icono: ClipboardCheck },
]

function mostrarValor(value: unknown) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (value instanceof Date) return value.toLocaleString('es-CO')
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(value)
    if (!Number.isNaN(date.getTime())) return date.toLocaleString('es-CO')
  }
  return String(value)
}

export default function VistaDatosAcademicos({ vistaId }: { vistaId: string }) {
  const [cursoId, setCursoId] = useState('')
  const [recarga, setRecarga] = useState(0)
  const [consulta, setConsulta] = useState<EstadoConsulta>({ estado: 'cargando' })
  const resumen = vistaId === 'P-07' || vistaId === 'P-14' || vistaId === 'P-22'
  const tabla = columnasPorVista[vistaId]

  useEffect(() => {
    const controller = new AbortController()
    setConsulta({ estado: 'cargando' })
    const query = new URLSearchParams({ vista: vistaId })
    if (cursoId) query.set('cursoId', cursoId)

    fetch(`/api/academico?${query}`, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error ?? 'No se pudieron consultar los datos académicos.')
        return payload as { registros?: Registro[]; resumen?: Record<string, number>; cursos?: Curso[]; estudiantes?: Registro[]; sesiones?: Registro[] }
      })
      .then((payload) => setConsulta({
        estado: 'listo',
        registros: payload.registros ?? [],
        resumen: payload.resumen,
        cursos: payload.cursos,
        estudiantes: payload.estudiantes,
        sesiones: payload.sesiones,
      }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setConsulta({
          estado: 'error',
          mensaje: error instanceof Error ? error.message : 'No se pudieron consultar los datos académicos.',
        })
      })

    return () => controller.abort()
  }, [vistaId, cursoId, recarga])

  const rows = consulta.estado === 'listo' && tabla
    ? consulta.registros.map((record) => tabla.campos.map((field) => mostrarValor(record[field])))
    : []

  return (
    <section className="panel data-panel">
      <div className="data-toolbar">
        <div>
          <span className="section-kicker">DATOS ACADÉMICOS · POSTGRESQL</span>
          <h2>{tabla?.titulo ?? 'Resumen académico'}</h2>
        </div>
        {consulta.estado === 'listo' && consulta.cursos && (
          <label className="form-field">
            Curso
            <select aria-label="Filtrar por curso" value={cursoId} onChange={(event) => setCursoId(event.target.value)}>
              <option value="">Selecciona un curso</option>
              {consulta.cursos.map((curso) => (
                <option key={curso.id} value={curso.id}>
                  {curso.materia} · {curso.numero_grupo} · {curso.periodo}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {consulta.estado === 'cargando' && (
        <EmptyState title="Consultando PostgreSQL" description="Cargando los registros autorizados para tu cuenta." />
      )}
      {consulta.estado === 'error' && (
        <p className="persistence-status has-error" role="alert">{consulta.mensaje}</p>
      )}
      {consulta.estado === 'listo' && resumen && consulta.resumen && (
        <div className="stat-grid">
          {iconosResumen.map(({ campo, etiqueta, Icono }) => (
            <article className="stat-card" key={campo}>
              <div className="stat-icon blue"><Icono size={17} /></div>
              <span>{etiqueta}</span>
              <strong>{consulta.resumen?.[campo] ?? 0}</strong>
              <small>Registros consultados desde PostgreSQL</small>
            </article>
          ))}
        </div>
      )}
      {consulta.estado === 'listo' && tabla && (
        <AdminDataTable columns={tabla.columnas} rows={rows} isLoading={false} />
      )}
      {consulta.estado === 'listo' && !resumen && (
        <AccionesVistasAcademicas
          vistaId={vistaId}
          registros={consulta.registros}
          cursos={consulta.cursos ?? []}
          estudiantes={consulta.estudiantes ?? []}
          sesiones={consulta.sesiones ?? []}
          cursoId={cursoId}
          alGuardar={() => setRecarga((value) => value + 1)}
        />
      )}
      {consulta.estado === 'listo' && !tabla && !resumen && !['P-34'].includes(vistaId) && (
        <EmptyState title="Vista aún sin datos de dominio" description="No hay una consulta académica configurada para esta pantalla." />
      )}
      {consulta.estado === 'listo' && vistaId === 'P-34' && consulta.registros.length === 0 && (
        <EmptyState title="No hay clases disponibles" description="Las sesiones próximas con un enlace vigente aparecerán aquí." />
      )}
    </section>
  )
}
