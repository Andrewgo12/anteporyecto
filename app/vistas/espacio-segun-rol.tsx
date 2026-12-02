import DatabaseSetupNotice from '@/app/componentes-generales/aviso-configuracion-bd'
import PlatformPreview from '@/app/vistas/espacio-plataforma'
import { getAuthenticatedAppUser } from '@/lib/auth/server'
import type { AppRole } from '@/lib/auth/roles'
import { roleHome, roleLabel } from '@/lib/auth/roles'
import { puedeAccederAVista } from '@/app/vistas/catalogo-vistas'
import { redirect } from 'next/navigation'

export default async function RoleWorkspace({
  role,
  initialViewId,
}: {
  role?: AppRole
  initialViewId?: string
}) {
  if (!process.env.DATABASE_URL) return <DatabaseSetupNotice />
  const user = await getAuthenticatedAppUser()
  const isGlobalAdmin = user.role === 'admin'

  if (role && user.role !== role && !isGlobalAdmin) redirect(roleHome[user.role])
  if (initialViewId && !puedeAccederAVista(initialViewId, roleLabel[user.role])) {
    redirect(roleHome[user.role])
  }

  return (
    <PlatformPreview
      userName={user.name || user.email}
      userEmail={user.email}
      appRole={user.role}
      initialScreenId={initialViewId}
    />
  )
}
