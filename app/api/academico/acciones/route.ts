import { accionDeAsistencia } from './asistencia'
import { accionAcademica } from './operaciones'
import { databaseError, getActor, isRecord, sameOrigin } from './validaciones'

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'Origen no permitido.' }, { status: 403 })
  const actorResult = await getActor()
  if ('response' in actorResult) return actorResult.response

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 })
  }
  if (!isRecord(body) || typeof body.accion !== 'string') {
    return Response.json({ error: 'Indica una acción válida.' }, { status: 400 })
  }

  try {
    const attendanceResponse = await accionDeAsistencia(body, actorResult.actor)
    if (attendanceResponse) return attendanceResponse
    const academicResponse = await accionAcademica(body, actorResult.actor)
    return academicResponse ?? Response.json({ error: 'La acción no está implementada.' }, { status: 400 })
  } catch (error) {
    return databaseError(error)
  }
}
