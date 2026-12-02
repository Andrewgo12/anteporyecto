import EnrutadorCatalogo from '@/app/vistas/enrutador-catalogo'

export default async function VistaAdministradorPage({
  params,
}: {
  params: Promise<{ segmentos: string[] }>
}) {
  const { segmentos } = await params
  return <EnrutadorCatalogo root="admin" segmentos={segmentos} />
}
