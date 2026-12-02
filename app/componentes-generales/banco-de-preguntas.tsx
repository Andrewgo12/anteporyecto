'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { BookOpen, CircleHelp } from 'lucide-react'
import { EmptyState } from '@/app/componentes-generales/elementos-vista'

type QuestionOption = { id: string; texto: string; correcta: boolean }
type Question = {
  id: string
  curso_id: string
  materia: string
  numero_grupo: string
  enunciado: string
  activa: boolean
  version: number
  cantidad_opciones: number
  opciones: QuestionOption[]
}
type Course = { id: string; materia: string; numero_grupo: string; periodo: string }

type QuestionState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; questions: Question[]; courses: Course[] }

export default function QuestionBankScreen({ isInstitutional }: { isInstitutional: boolean }) {
  const [state, setState] = useState<QuestionState>({ status: 'loading' })
  const [reload, setReload] = useState(0)
  const [courseId, setCourseId] = useState('')
  const [enunciado, setEnunciado] = useState('')
  const [opciones, setOpciones] = useState([{ texto: '', correcta: true }, { texto: '', correcta: false }])
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [errorGuardar, setErrorGuardar] = useState('')
  const [versionando, setVersionando] = useState<Question | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/question-bank', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json()
        if (!response.ok) {
          throw new Error(payload.error ?? 'No se pudieron consultar las preguntas.')
        }
        return payload as { questions: Question[]; courses: Course[] }
      })
      .then(({ questions, courses }) => setState({ status: 'ready', questions, courses }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : 'No se pudieron consultar las preguntas.',
        })
      })

    return () => controller.abort()
  }, [reload])

  async function crearPregunta(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setGuardando(true)
    setErrorGuardar('')
    setMensaje('')
    try {
      const response = await fetch('/api/question-bank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cursoId: courseId,
          enunciado,
          opciones,
          ...(versionando ? { reemplazaId: versionando.id } : {}),
        }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error ?? 'No se pudo guardar la pregunta.')
      setMensaje(versionando ? 'La nueva versión se guardó en PostgreSQL.' : 'La pregunta se guardó en PostgreSQL.')
      setEnunciado('')
      setVersionando(null)
      setOpciones([{ texto: '', correcta: true }, { texto: '', correcta: false }])
      setReload((value) => value + 1)
    } catch (cause) {
      setErrorGuardar(cause instanceof Error ? cause.message : 'No se pudo guardar la pregunta.')
    } finally {
      setGuardando(false)
    }
  }

  async function desactivarPregunta(question: Question) {
    if (!window.confirm('¿Desactivar esta pregunta? El historial de intentos se conservará.')) return
    setErrorGuardar('')
    setMensaje('')
    try {
      const response = await fetch('/api/question-bank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'desactivar', preguntaId: question.id }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error ?? 'No se pudo desactivar la pregunta.')
      setMensaje('La pregunta se desactivó en PostgreSQL.')
      setReload((value) => value + 1)
    } catch (cause) {
      setErrorGuardar(cause instanceof Error ? cause.message : 'No se pudo desactivar la pregunta.')
    }
  }

  return (
    <section className="panel data-panel">
      <div className="data-toolbar">
        <div>
          <span className="section-kicker">BANCO DE PREGUNTAS · POSTGRESQL</span>
          <h2>{isInstitutional ? 'Banco institucional de preguntas' : 'Preguntas para validar asistencia'}</h2>
          <p className="toolbar-description">
            {isInstitutional
              ? 'Preguntas registradas y disponibles para los cursos que puedes administrar.'
              : 'Preguntas activas de los cursos que tienes asignados.'}
          </p>
        </div>
      </div>
      {state.status === 'loading' && (
        <EmptyState title="Consultando PostgreSQL" description="Cargando las preguntas autorizadas para tu cuenta." />
      )}
      {state.status === 'error' && (
        <p className="persistence-status has-error" role="alert">{state.message}</p>
      )}
      {state.status === 'ready' && state.courses.length > 0 && (
        <form className="admin-view-panel" onSubmit={crearPregunta}>
          <h3>{versionando ? `Crear versión de la pregunta ${versionando.version}` : 'Crear pregunta de verificación'}</h3>
          <label className="form-field">Curso
            <select required disabled={Boolean(versionando)} value={courseId} onChange={(event) => setCourseId(event.target.value)}>
              <option value="">Selecciona un curso</option>
              {state.courses.map((course) => <option key={course.id} value={course.id}>{course.materia} · {course.numero_grupo} · {course.periodo}</option>)}
            </select>
          </label>
          <label className="form-field">Enunciado
            <textarea required minLength={1} maxLength={300} value={enunciado} onChange={(event) => setEnunciado(event.target.value)} />
          </label>
          {opciones.map((option, index) => (
            <div className="form-field" key={index}>
              <label>Opción {index + 1}<input required maxLength={200} value={option.texto} onChange={(event) => setOpciones((current) => current.map((item, position) => position === index ? { ...item, texto: event.target.value } : item))} /></label>
              <label><input type="radio" name="opcion-correcta" checked={option.correcta} onChange={() => setOpciones((current) => current.map((item, position) => ({ ...item, correcta: position === index })))} /> Respuesta correcta</label>
              {opciones.length > 2 && <button type="button" className="outline-button" onClick={() => setOpciones((current) => {
                const next = current.filter((_, position) => position !== index)
                if (!next.some((item) => item.correcta)) next[0] = { ...next[0], correcta: true }
                return next
              })}>Quitar opción</button>}
            </div>
          ))}
          {opciones.length < 8 && <button type="button" className="outline-button" onClick={() => setOpciones((current) => [...current, { texto: '', correcta: false }])}>Agregar opción</button>}
          <button className="primary-button" disabled={guardando || !courseId}>{versionando ? 'Guardar nueva versión' : 'Guardar pregunta'}</button>
          {versionando && <button type="button" className="outline-button" onClick={() => setVersionando(null)}>Cancelar versión</button>}
        </form>
      )}
      {(mensaje || errorGuardar) && <p className={`persistence-status ${errorGuardar ? 'has-error' : ''}`} role={errorGuardar ? 'alert' : 'status'}>{errorGuardar || mensaje}</p>}
      {state.status === 'ready' && state.questions.length === 0 && (
        <EmptyState
          title="Aún no hay preguntas registradas"
          description="Las preguntas creadas para tus cursos aparecerán aquí."
        />
      )}
      {state.status === 'ready' && state.questions.length > 0 && (
        <div className="question-list">
          {state.questions.map((question) => (
            <article className="question-card" key={question.id}>
              <div className="avatar question-avatar"><BookOpen size={17} /></div>
              <div className="question-content">
                <div className="question-author">
                  <strong>{question.materia} · Grupo {question.numero_grupo}</strong>
                  <span>{question.activa ? 'Activa' : 'Inactiva'}</span>
                </div>
                <p>{question.enunciado}</p>
                <div className="question-foot">
                  <span className="topic-tag">Versión {question.version}</span>
                  <span><CircleHelp size={13} /> {question.cantidad_opciones} opciones</span>
                </div>
                {question.activa && (
                  <div className="question-actions">
                    <button type="button" className="outline-button" onClick={() => {
                      setVersionando(question)
                      setCourseId(question.curso_id)
                      setEnunciado(question.enunciado)
                      setOpciones(question.opciones.map(({ texto, correcta }) => ({ texto, correcta })))
                    }}>Crear nueva versión</button>
                    <button type="button" className="outline-button" onClick={() => void desactivarPregunta(question)}>Desactivar</button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
