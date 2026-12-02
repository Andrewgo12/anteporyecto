import { redirect } from 'next/navigation'
import DatabaseSetupNotice from '@/app/componentes-generales/aviso-configuracion-bd'
import { getAuthenticatedAppUser } from '@/lib/auth/server'
import { roleHome } from '@/lib/auth/roles'

export default async function Page() {
  if (!process.env.DATABASE_URL) return <DatabaseSetupNotice />
  const user = await getAuthenticatedAppUser()
  redirect(roleHome[user.role])
}

