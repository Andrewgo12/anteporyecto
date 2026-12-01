import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import PlatformPreview from '@/components/platform-preview'
import { auth } from '@/lib/auth'

export default async function Page() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/iniciar-sesion')
  return <PlatformPreview userName={session.user.name || session.user.email} />
}

