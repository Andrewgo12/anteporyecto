import EnrutadorCatalogo from '@/app/vistas/enrutador-catalogo'

export default async function VistaEstudiantePage({
  params,
}: {
  params: Promise<{ segmentos: string[] }>
}) {
  const { segmentos } = await params
  return <EnrutadorCatalogo root="estudiante" segmentos={segmentos} />
}
