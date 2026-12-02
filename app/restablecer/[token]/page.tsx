import RecuperacionAcceso from '@/app/vistas/autenticacion/recuperacion-acceso'

export default async function PaginaRestablecerContrasena({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  return <RecuperacionAcceso token={token} />
}
