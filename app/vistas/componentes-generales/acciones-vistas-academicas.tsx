'use client'

import { useState } from 'react'

type Registro = Record<string, unknown>
type Curso = { id: string; materia: string; numero_grupo: string; periodo: string }
type Intento = {
  intentoId: string
  sesionId: string
  venceEn: string
  pregunta: { enunciado: string; opciones: { id: string; texto: string }[] } | null
  resultado?: string
}

async function post(accion: string, datos: Record<string, unknown>) {
  const response = await fetch('/api/academico/acciones', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion, ...datos }),
  })
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? 'No se pudo guardar el cambio.')
  return payload
}

function valor(record: Registro, key: string) {
  const value = record[key]
  return value === null || value === undefined ? '' : String(value)
}

export default function AccionesVistasAcademicas({
  vistaId,
  registros,
  cursos,
  estudiantes = [],
  sesiones = [],
  cursoId,
  alGuardar,
}: {
  vistaId: string
  registros: Registro[]
  cursos: Curso[]
  estudiantes?: Registro[]
  sesiones?: Registro[]
  cursoId: string
  alGuardar: () => void
}) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [seleccionado, setSeleccionado] = useState('')
  const [intento, setIntento] = useState<Intento | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const set = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }))

  async function ejecutar(action: string, datos: Record<string, unknown>, refrescar = true) {
    setGuardando(true)
    setError('')
    setMensaje('')
    try {
      await post(action, datos)
      setMensaje('El cambio se guardó en PostgreSQL.')
      if (refrescar) alGuardar()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el cambio.')
    } finally {
      setGuardando(false)
    }
  }

  async function iniciarIntento(sesionId: string, registrar: boolean) {
    setGuardando(true)
    setError('')
    setMensaje('')
    try {
      if (registrar) await post('registrar-ingreso', { sesionId })
      const current = await post('iniciar-intento', { sesionId })
      setIntento({ ...(current as Omit<Intento, 'sesionId'>), sesionId })
      setSeleccionado('')
      setMensaje('Selecciona tu respuesta antes de que venza el intento.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo iniciar la verificación.')
    } finally {
      setGuardando(false)
    }
  }

  async function responderIntento() {
    if (!intento || !seleccionado) return
    setGuardando(true)
    setError('')
    try {
      const result = await post('responder-intento', { intentoId: intento.intentoId, opcionId: seleccionado })
      setIntento({ ...intento, resultado: result.resultado })
      setMensaje(result.resultado === 'correcto'
        ? 'Respuesta correcta. La asistencia quedó verificada.'
        : 'La respuesta no fue correcta; PostgreSQL registró el resultado.')
      alGuardar()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo registrar la respuesta.')
    } finally {
      setGuardando(false)
    }
  }

  const campo = (key: string, label: string, type = 'text') => (
    <label className="form-field">{label}<input required value={values[key] ?? ''} type={type} onChange={(event) => set(key, event.target.value)} /></label>
  )

  return (
    <div className="academic-actions">
      {vistaId === 'P-09' && (
        <>
          <h3>Registrar asistencia y verificación</h3>
          {registros.map((record) => (
            <article className="admin-view-panel" key={valor(record, 'sesion_id')}>
              <strong>{valor(record, 'materia')} · Grupo {valor(record, 'numero_grupo')} · Sesión {valor(record, 'numero')}</strong>
              <p>{valor(record, 'inicio_programado')} · {valor(record, 'estado')}</p>
              {!record.verificacion_abierta_en && <p>La verificación aún no está abierta por el docente.</p>}
              <button className="primary-button" disabled={guardando || !record.verificacion_abierta_en} onClick={() => iniciarIntento(valor(record, 'sesion_id'), true)}>
                Registrar ingreso e iniciar verificación
              </button>
            </article>
          ))}
          {intento?.pregunta && (
            <article className="admin-view-panel" aria-live="polite">
              <h3>{intento.pregunta.enunciado}</h3>
              {intento.pregunta.opciones.map((option) => (
                <label key={option.id} className="form-field">
                  <input type="radio" name="opcion-verificacion" value={option.id} checked={seleccionado === option.id} disabled={Boolean(intento.resultado)} onChange={() => setSeleccionado(option.id)} />
                  {option.texto}
                </label>
              ))}
              <p>Vence: {new Date(intento.venceEn).toLocaleString('es-CO')}</p>
              {!intento.resultado
                ? <button className="primary-button" disabled={guardando || !seleccionado} onClick={responderIntento}>Enviar respuesta</button>
                : intento.resultado !== 'correcto' && <button className="outline-button" disabled={guardando} onClick={() => iniciarIntento(intento.sesionId, false)}>Solicitar segundo intento</button>}
            </article>
          )}
        </>
      )}

      {vistaId === 'P-11' && (
        <form className="admin-view-panel" onSubmit={(event) => { event.preventDefault(); void ejecutar('crear-duda', { cursoId, contenido: values.contenido }) }}>
          <h3>Publicar una duda</h3>
          <label className="form-field">Pregunta<textarea required minLength={1} maxLength={1000} value={values.contenido ?? ''} onChange={(event) => set('contenido', event.target.value)} /></label>
          <button className="primary-button" disabled={guardando || !cursoId}>Enviar pregunta</button>
        </form>
      )}

      {vistaId === 'P-19' && registros.filter((record) => !valor(record, 'respuesta')).map((record) => (
        <form className="admin-view-panel" key={valor(record, 'id')} onSubmit={(event) => { event.preventDefault(); void ejecutar('responder-duda', { dudaId: valor(record, 'id'), contenido: values[valor(record, 'id')] }) }}>
          <h3>{valor(record, 'materia')} · {valor(record, 'autor')}</h3>
          <p>{valor(record, 'contenido')}</p>
          {valor(record, 'respuesta') && <p>Respuesta registrada: {valor(record, 'respuesta')}</p>}
          <label className="form-field">Respuesta<textarea required maxLength={2000} value={values[valor(record, 'id')] ?? ''} onChange={(event) => set(valor(record, 'id'), event.target.value)} /></label>
          <button className="primary-button" disabled={guardando}>Guardar respuesta</button>
        </form>
      ))}

      {vistaId === 'P-13' && registros.map((record) => (
        <article className="admin-view-panel" key={valor(record, 'id')}>
          <h3>{valor(record, 'titulo')}</h3><p>{valor(record, 'descripcion')}</p>
          <p>Fecha límite: {valor(record, 'fecha_limite')} · Entregada: {valor(record, 'entregada') === 'true' ? 'Sí' : 'No'}</p>
          {valor(record, 'entregada') !== 'true' && <button className="primary-button" disabled={guardando} onClick={() => void ejecutar('registrar-entrega', { tareaId: valor(record, 'id') })}>Registrar entrega</button>}
        </article>
      ))}

      {vistaId === 'P-21' && (
        <form className="admin-view-panel" onSubmit={(event) => { event.preventDefault(); void ejecutar('crear-tarea', { cursoId, titulo: values.titulo, descripcion: values.descripcion, fechaLimite: values.fechaLimite }) }}>
          <h3>Crear tarea para el curso seleccionado</h3>
          {campo('titulo', 'Título')}
          <label className="form-field">Descripción<textarea maxLength={1000} value={values.descripcion ?? ''} onChange={(event) => set('descripcion', event.target.value)} /></label>
          {campo('fechaLimite', 'Fecha límite', 'datetime-local')}
          <button className="primary-button" disabled={guardando || !cursoId}>Crear tarea</button>
        </form>
      )}

      {vistaId === 'P-15' && registros.map((record) => (
        <article className="admin-view-panel" key={valor(record, 'sesion_id')}>
          <h3>{valor(record, 'materia')} · Sesión {valor(record, 'numero')}</h3>
          <p>Enlace vigente: {valor(record, 'enlace_vigente') || 'No hay enlace vigente.'}</p>
          {seleccionado === valor(record, 'sesion_id') ? (
            <form onSubmit={(event) => { event.preventDefault(); void ejecutar('publicar-enlace', { sesionId: seleccionado, url: values.url, plataforma: values.plataforma, emergencia: values.emergencia === 'true', motivo: values.motivo }) }}>
              {campo('url', 'URL de reunión', 'url')}
              <label className="form-field">Plataforma<select required value={values.plataforma ?? ''} onChange={(event) => set('plataforma', event.target.value)}><option value="">Selecciona</option><option value="teams">Teams</option><option value="zoom">Zoom</option><option value="meet">Meet</option></select></label>
              <label className="form-field">¿Enlace de emergencia?<select value={values.emergencia ?? 'false'} onChange={(event) => set('emergencia', event.target.value)}><option value="false">No</option><option value="true">Sí</option></select></label>
              {values.emergencia === 'true' && campo('motivo', 'Motivo')}
              <button className="primary-button" disabled={guardando}>Publicar y rotar enlace</button>
            </form>
          ) : <button className="outline-button" onClick={() => setSeleccionado(valor(record, 'sesion_id'))}>Administrar enlace</button>}
        </article>
      ))}

      {vistaId === 'P-16' && sesiones.map((record) => {
        const abierta = Boolean(record.verificacion_abierta_en)
        const cerrada = Boolean(record.verificacion_cerrada_en)
        const enCurso = record.estado === 'en_curso'
        const inicio = new Date(valor(record, 'inicio_programado')).getTime()
        const fin = new Date(valor(record, 'fin_programado')).getTime()
        const puedeIniciar = !enCurso && Date.now() >= inicio - 10 * 60 * 1000 && Date.now() < fin
        const puedeCerrar = enCurso && fin <= Date.now()
        return (
          <div className="admin-view-panel" key={valor(record, 'sesion_id')}>
            <p>{valor(record, 'materia')} · Grupo {valor(record, 'numero_grupo')} · Sesión {valor(record, 'numero')}</p>
            {!enCurso && (puedeIniciar
              ? <button className="outline-button" disabled={guardando} onClick={() => void ejecutar('iniciar-sesion', { sesionId: valor(record, 'sesion_id') })}>Iniciar sesión</button>
              : <p>La sesión se podrá iniciar diez minutos antes de su hora programada.</p>)}
            {enCurso && <button className="outline-button" disabled={guardando || cerrada} onClick={() => void ejecutar(abierta ? 'cerrar-verificacion' : 'abrir-verificacion', { sesionId: valor(record, 'sesion_id') })}>
              {cerrada ? 'Verificación cerrada' : abierta ? 'Cerrar verificación' : 'Abrir verificación'}
            </button>}
            {puedeCerrar && <button className="outline-button" disabled={guardando} onClick={() => void ejecutar('cerrar-sesion', { sesionId: valor(record, 'sesion_id') })}>Cerrar sesión y registrar ausencias</button>}
          </div>
        )
      })}

      {vistaId === 'P-16' && registros.filter((record) => ['incompleta', 'ausente'].includes(valor(record, 'estado'))).map((record) => (
        <form className="admin-view-panel" key={valor(record, 'id')} onSubmit={(event) => { event.preventDefault(); void ejecutar('confirmar-asistencia', { asistenciaId: valor(record, 'id'), motivo: values[valor(record, 'id')] }) }}>
          <p>{valor(record, 'estudiante')} · {valor(record, 'materia')} · {valor(record, 'estado')}</p>
          <label className="form-field">Motivo de confirmación<input required maxLength={200} value={values[valor(record, 'id')] ?? ''} onChange={(event) => set(valor(record, 'id'), event.target.value)} /></label>
          <button className="primary-button" disabled={guardando}>Confirmar asistencia</button>
        </form>
      ))}

      {vistaId === 'P-25' && (
        <form className="admin-view-panel" onSubmit={(event) => { event.preventDefault(); void ejecutar('matricular-estudiante', { cursoId, estudianteId: values.estudianteId }) }}>
          <h3>Matricular estudiante</h3>
          <label className="form-field">Estudiante<select required value={values.estudianteId ?? ''} onChange={(event) => set('estudianteId', event.target.value)}><option value="">Selecciona</option>{estudiantes.map((student) => <option key={valor(student, 'id')} value={valor(student, 'id')}>{valor(student, 'name')} · {valor(student, 'email')}</option>)}</select></label>
          <button className="primary-button" disabled={guardando || !cursoId}>Matricular</button>
        </form>
      )}

      {vistaId === 'P-26' && registros.map((record) => (
        <form className="admin-view-panel" key={valor(record, 'clave')} onSubmit={(event) => { event.preventDefault(); void ejecutar('actualizar-parametro', { clave: valor(record, 'clave'), valor: values[valor(record, 'clave')] ?? valor(record, 'valor') }) }}>
          <h3>{valor(record, 'clave')}</h3><p>{valor(record, 'descripcion')}</p>
          <label className="form-field">Valor<input required maxLength={100} defaultValue={valor(record, 'valor')} onChange={(event) => set(valor(record, 'clave'), event.target.value)} /></label>
          <button className="primary-button" disabled={guardando}>Guardar parámetro</button>
        </form>
      ))}

      {vistaId === 'P-34' && registros.map((record) => (
        <article className="admin-view-panel" key={valor(record, 'sesion_id')}>
          <h3>{valor(record, 'materia')} · Sesión {valor(record, 'numero')}</h3>
          <p>{valor(record, 'inicio_programado')} · {valor(record, 'estado')}</p>
          {valor(record, 'enlace_vigente') && <a href={valor(record, 'enlace_vigente')} target="_blank" rel="noopener noreferrer">Abrir clase</a>}
        </article>
      ))}

      {(mensaje || error) && <p className={`persistence-status ${error ? 'has-error' : ''}`} role={error ? 'alert' : 'status'}>{error || mensaje}</p>}
      {cursos.length === 0 && ['P-11', 'P-21', 'P-25'].includes(vistaId) && <p role="status">No hay cursos activos disponibles para esta cuenta.</p>}
    </div>
  )
}
