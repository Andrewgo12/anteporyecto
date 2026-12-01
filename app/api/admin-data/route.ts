import { eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { adminModuleData } from '@/lib/db/schema'

const moduleIdPattern = /^P-(2[3-9]|3[0-9]|4[0-9]|5[0-9]|6[0-6])$/
const maxRowsPerModule = 250
const maxColumnsPerRow = 20
const maxCellLength = 1_000

type ModuleRows = Record<string, string[][]>

async function getUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

function isModuleRows(value: unknown): value is ModuleRows {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const entries = Object.entries(value)
  return entries.length <= 60 && entries.every(([moduleId, rows]) =>
    moduleIdPattern.test(moduleId) &&
    Array.isArray(rows) &&
    rows.length <= maxRowsPerModule &&
    rows.every((row) => Array.isArray(row) && row.length <= maxColumnsPerRow &&
      row.every((cell) => typeof cell === 'string' && cell.length <= maxCellLength)),
  )
}

export async function GET() {
  const currentUser = await getUser()
  if (!currentUser) return Response.json({ error: 'No autorizado' }, { status: 401 })

  const records = await db
    .select({ moduleId: adminModuleData.moduleId, rows: adminModuleData.rows })
    .from(adminModuleData)
    .where(eq(adminModuleData.userId, currentUser.id))

  return Response.json(Object.fromEntries(records.map(({ moduleId, rows }) => [moduleId, rows])), {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}

export async function PUT(request: Request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  try {
    if (!origin || !host || new URL(origin).host !== host) {
      return Response.json({ error: 'Origen no permitido' }, { status: 403 })
    }
  } catch {
    return Response.json({ error: 'Origen no permitido' }, { status: 403 })
  }

  const currentUser = await getUser()
  if (!currentUser) return Response.json({ error: 'No autorizado' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Formato de solicitud inválido' }, { status: 400 })
  }

  const modules = body && typeof body === 'object' && !Array.isArray(body)
    ? (body as { modules?: unknown }).modules
    : undefined
  if (!isModuleRows(modules)) {
    return Response.json({ error: 'Los registros enviados no son válidos' }, { status: 400 })
  }

  await db.transaction(async (transaction) => {
    for (const [moduleId, rows] of Object.entries(modules)) {
      await transaction
        .insert(adminModuleData)
        .values({ moduleId, userId: currentUser.id, rows, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: [adminModuleData.moduleId, adminModuleData.userId],
          set: { rows, updatedAt: new Date() },
        })
    }
  })

  return Response.json(modules, { headers: { 'Cache-Control': 'private, no-store' } })
}
