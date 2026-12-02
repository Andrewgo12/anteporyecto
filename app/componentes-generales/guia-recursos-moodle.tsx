import { ExternalLink, GraduationCap, ShieldCheck } from 'lucide-react'

function urlMoodleSegura(value?: string) {
  if (!value) return null

  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

export default function GuiaRecursosMoodle({
  esDocente,
  direccionMoodle,
}: {
  esDocente: boolean
  direccionMoodle?: string
}) {
  const urlMoodle = urlMoodleSegura(direccionMoodle)

  return (
    <section className="panel utility-main">
      <div className="utility-art">
        <div className="utility-art-icon"><GraduationCap size={26} /></div>
      </div>
      <span className="section-kicker">RECURSOS DEL CURSO</span>
      <h2>{esDocente ? 'Comparte recursos desde Moodle' : 'Consulta los recursos en Moodle'}</h2>
      <p>
        Aula+ no almacena un catálogo paralelo de herramientas. Los materiales y recursos
        del curso se consultan en el espacio institucional de Moodle.
      </p>
      {urlMoodle ? (
        <a className="primary-button" href={urlMoodle} target="_blank" rel="noreferrer">
          Abrir Moodle <ExternalLink size={15} />
        </a>
      ) : (
        <p className="persistence-status has-error" role="status">
          La dirección institucional de Moodle aún no está configurada.
        </p>
      )}
      <p className="privacy-note"><ShieldCheck size={14} />No se muestran recursos de demostración.</p>
    </section>
  )
}
