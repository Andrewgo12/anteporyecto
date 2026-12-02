import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { assertDatabaseConfigured } from '@/lib/db'
import { isAppRole, roleHome, type AppRole } from '@/lib/auth/roles'

export async function getAuthenticatedAppUser() {
  assertDatabaseConfigured()
  const session = await auth.api.getSession({ headers: await headers() })

  if (!session?.user) redirect('/iniciar-sesion')
  if (!isAppRole(session.user.role)) redirect('/acceso-denegado')

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
  }
}

export async function requireAppRole(expectedRole: AppRole) {
  const user = await getAuthenticatedAppUser()
  if (user.role !== expectedRole) redirect(roleHome[user.role])
  return user
}
