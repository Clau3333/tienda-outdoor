import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useSession, sessionState } from '../services/sessionStore'
import type { LoginRole } from '../services/loginService'
import { roleAllows } from '../services/rolePolicy'

export default function RequireRole({ roles, children }: { roles: LoginRole[]; children: ReactNode }) {
  const { user, error, loading } = useSession()

  if (loading) {
    return <main className="container py-5"><p role="status">Verificando sesión…</p></main>
  }
  if (error) {
    return (
      <main className="container py-5">
        <h1>Sesión no disponible</h1>
        <p role="alert">{error}</p>
        <button className="btn btn-outline-secondary" onClick={() => void sessionState.retry()}>
          Reintentar
        </button>
      </main>
    )
  }
  if (!user) {
    return (
      <main className="container py-5">
        <h1>Inicia sesión</h1>
        <p>Necesitas una cuenta para acceder a esta página.</p>
        <Link to="/login.html">Iniciar sesión</Link>
      </main>
    )
  }
  if (!roleAllows(user.tipoUsuario, roles)) {
    return (
      <main className="container py-5">
        <h1>Acceso no permitido</h1>
        <p role="alert">Tu rol no permite acceder a esta sección.</p>
        <Link to="/">Volver al inicio</Link>
      </main>
    )
  }

  return children
}
