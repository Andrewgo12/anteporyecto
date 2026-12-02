import Link from 'next/link'

export default function RecuperacionAcceso({
  token,
}: {
  token?: string
}) {
  const isReset = Boolean(token)

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="recovery-title">
        <div className="auth-brand-mark" aria-hidden="true">a+</div>
        <p className="auth-eyebrow">UNIAJC · PLATAFORMA ACADÉMICA</p>
        <h1 id="recovery-title">{isReset ? 'Restablecer contraseña' : 'Recuperar acceso'}</h1>
        <p className="auth-description">
          {isReset
            ? 'La validación de enlaces y el cambio de contraseña requieren habilitar el servicio institucional de correo.'
            : 'El envío de enlaces de recuperación requiere habilitar el servicio institucional de correo.'}
        </p>
        <p className="auth-error" role="status">
          Esta función todavía no está conectada. No se ha enviado ni cambiado ninguna contraseña.
        </p>
        <Link className="auth-submit recovery-link" href="/iniciar-sesion">
          Volver al inicio de sesión
        </Link>
      </section>
    </main>
  )
}
