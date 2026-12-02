import { toNextJsHandler } from 'better-auth/next-js'
import { auth } from '@/lib/auth'

const handlers = toNextJsHandler(auth)

function databaseUnavailable() {
  return Response.json(
    { error: 'Configura DATABASE_URL con las credenciales de PostgreSQL.' },
    { status: 503 },
  )
}

export const GET = (request: Request) =>
  process.env.DATABASE_URL ? handlers.GET(request) : databaseUnavailable()

export const POST = (request: Request) =>
  process.env.DATABASE_URL ? handlers.POST(request) : databaseUnavailable()
