import { notFound } from 'next/navigation'
import RoleWorkspace from '@/app/vistas/espacio-segun-rol'
import { vistasCatalogadas } from '@/app/vistas/catalogo-vistas'

function routeMatches(template: string, pathname: string) {
  const expected = template.split('/').filter(Boolean)
  const actual = pathname.split('/').filter(Boolean)
  return expected.length === actual.length && expected.every((segment, index) =>
    segment.startsWith(':') || segment === actual[index],
  )
}

export default function EnrutadorCatalogo({
  root,
  segmentos,
}: {
  root: 'estudiante' | 'docente' | 'admin'
  segmentos: string[]
}) {
  const pathname = `/${root}/${segmentos.join('/')}`
  const view = vistasCatalogadas.find((item) => routeMatches(item.ruta, pathname))

  if (!view) notFound()

  return <RoleWorkspace initialViewId={view.id} />
}
