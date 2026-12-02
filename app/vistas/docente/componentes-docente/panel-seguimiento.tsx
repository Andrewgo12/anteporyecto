import { EmptyState } from '@/app/componentes-generales/elementos-vista'

export default function PanelSeguimientoDocente() {
  return (
    <section className="panel data-panel">
      <div className="data-toolbar">
        <div>
          <span className="section-kicker">ESPACIO DOCENTE</span>
          <h2>Seguimiento de actividad académica</h2>
          <p className="toolbar-description">
            Cursos, sesiones y pendientes vinculados a tu cuenta.
          </p>
        </div>
      </div>
      <EmptyState
        title="Aún no hay datos académicos conectados"
        description="El resumen aparecerá aquí cuando estén disponibles las consultas de cursos, asistencia y tareas en PostgreSQL."
      />
    </section>
  )
}
