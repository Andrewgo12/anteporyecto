import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import AuthForm from '@/app/vistas/autenticacion/componentes-autenticacion/formulario-autenticacion'
import DatabaseSetupNotice from '@/app/componentes-generales/aviso-configuracion-bd'
import { auth } from '@/lib/auth'

export default async function SignInPage() {
  if (!process.env.DATABASE_URL) return <DatabaseSetupNotice />
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user) redirect('/')
  return <AuthForm mode="sign-in" />
}
