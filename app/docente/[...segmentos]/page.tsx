import EnrutadorCatalogo from '@/app/vistas/enrutador-catalogo'

export default async function VistaDocentePage({
  params,
}: {
  params: Promise<{ segmentos: string[] }>
}) {
  const { segmentos } = await params
  return <EnrutadorCatalogo root="docente" segmentos={segmentos} />
}
