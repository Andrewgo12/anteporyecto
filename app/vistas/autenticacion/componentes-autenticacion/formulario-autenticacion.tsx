'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'
import { authClient } from '@/lib/auth-client'

type AuthFormProps = { mode: 'sign-in' | 'sign-up' }

export default function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setPending(true)

    try {
      const result = isSignUp
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
        : await authClient.signIn.email({ email: email.trim(), password })

      if (result.error) {
        setError(isSignUp
          ? 'No se pudo crear la cuenta. Verifica los datos e inténtalo de nuevo.'
          : 'No se pudo iniciar sesión. Revisa tu correo y contraseña.')
        return
      }

      router.replace('/')
      router.refresh()
    } catch {
      setError('Ocurrió un problema al conectar. Inténtalo de nuevo.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand-mark" aria-hidden="true">a+</div>
        <p className="auth-eyebrow">UNIAJC · PLATAFORMA ACADÉMICA</p>
        <h1 id="auth-title">{isSignUp ? 'Crea tu cuenta' : 'Bienvenido de nuevo'}</h1>
        <p className="auth-description">{isSignUp ? 'Regístrate para guardar y administrar tus registros.' : 'Inicia sesión para continuar con tu espacio de trabajo.'}</p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignUp && (
            <label className="auth-field">
              <span>Nombre completo</span>
              <input autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} />
            </label>
          )}
          <label className="auth-field">
            <span>Correo electrónico</span>
            <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="auth-field">
            <span>Contraseña</span>
            <input type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={pending}>
            {pending ? 'Procesando…' : isSignUp ? 'Crear cuenta' : 'Iniciar sesión'}
          </button>
        </form>

        <p className="auth-switch">
          {isSignUp ? '¿Ya tienes una cuenta?' : '¿Aún no tienes una cuenta?'}{' '}
          <Link href={isSignUp ? '/iniciar-sesion' : '/crear-cuenta'}>{isSignUp ? 'Inicia sesión' : 'Crear cuenta'}</Link>
        </p>
        <p className="auth-security-note">Tus registros se guardan de forma privada en tu cuenta.</p>
      </section>
    </main>
  )
}
