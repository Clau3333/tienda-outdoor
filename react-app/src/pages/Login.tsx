import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import TextField from '../components/ui/TextField'
import Button from '../components/ui/Button'
import { sessionLoginService, sessionState } from '../services/sessionStore'
import { validateLoginEmail, validateLoginPassword } from '../services/loginValidation'
import type { createLoginService } from '../services/loginService'
import './Login.css'

type LoginProps = { service?: ReturnType<typeof createLoginService> }

export default function Login({ service = sessionLoginService }: LoginProps) {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState({ email: false, password: false })
  const [neutral, setNeutral] = useState(false)
  const [message, setMessage] = useState('')
  const [successName, setSuccessName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const submitted = useRef(false)
  const errors = {
    email: validateLoginEmail(email),
    password: validateLoginPassword(password),
  }

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'ALBEDO Outdoor | Iniciar sesión'
    return () => {
      document.title = previousTitle
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitted.current) return

    setTouched({ email: true, password: true })
    setNeutral(false)
    setMessage('')
    try {
      const result = await service.authenticate(email, password)
      if (result.status === 'invalid') {
        setMessage(result.message)
        return
      }

      submitted.current = true
      sessionState.setUser(result.session)
      setSuccessName(result.session.nombre)
      setMessage('Inicio de sesión exitoso.')
      timer.current = setTimeout(() => navigate(result.destination), 500)
    } catch (cause) {
      setMessage(cause instanceof Error
        ? cause.message
        : 'No se pudo iniciar sesión. Inténtalo nuevamente.')
    } finally {
      if (!submitted.current) setBusy(false)
    }
  }

  function edit(field: 'email' | 'password', value: string) {
    if (field === 'email') setEmail(value)
    else setPassword(value)
    setTouched((previous) => ({ ...previous, [field]: true }))
    setNeutral(false)
    setMessage('')
  }

  return (
    <main className="container py-5 login-page">
      <div className="row justify-content-center">
        <div className="col-12 col-lg-6 col-xl-5">
          <div className="mb-5">
            <p className="etiqueta mb-2">ALBEDO OUTDOOR</p>
            <h1 className="fs-1">Iniciar sesión</h1>
            <p className="login-description mt-3">
              Ingresa tu correo y contraseña para acceder a tu cuenta.
            </p>
          </div>
          <form
            id="formularioLogin"
            noValidate
            onSubmit={(event) => {
              setBusy(true)
              void submit(event)
            }}
          >
            <div className="mb-4">
              <TextField
                id="correoLogin"
                name="correoLogin"
                label="Correo electrónico"
                type="text"
                maxLength={100}
                autoComplete="email"
                placeholder="nombre@dominio.cl"
                required
                value={email}
                disabled={busy || successName !== null}
                onChange={(event) => edit('email', event.target.value)}
                hint={`Ingresa el correo asociado a tu cuenta.${!neutral && touched.email && !errors.email
                  ? ' Formato válido; no confirma que exista una cuenta.'
                  : ''}`}
                error={!neutral && touched.email ? errors.email : undefined}
              />
            </div>
            <div className="mb-4">
              <TextField
                id="contrasenaLogin"
                name="contrasenaLogin"
                label="Contraseña"
                type="password"
                minLength={10}
                autoComplete="current-password"
                placeholder="Ingresa tu contraseña"
                required
                value={password}
                disabled={busy || successName !== null}
                onChange={(event) => edit('password', event.target.value)}
                hint={'Mínimo 10 caracteres, al menos una letra, un número y un símbolo: % & $ # / ( ) = " !.'
                  + (!neutral && touched.password && !errors.password
                    ? ' Formato válido; no confirma la contraseña de una cuenta.'
                    : '')}
                error={!neutral && touched.password ? errors.password : undefined}
              />
            </div>
            <Button
              type="submit"
              className="login-submit px-4 py-2"
              disabled={busy || successName !== null}
            >
              {busy ? 'Ingresando…' : 'Iniciar sesión'}
            </Button>
            <p className="mt-4 mb-0 small">
              ¿No tienes una cuenta? <Link to="/registro.html">Registrarse</Link>
            </p>
            <div
              id="mensajeResultadoLogin"
              role="alert"
              className={message
                ? `alert ${successName !== null ? 'alert-success' : 'alert-danger'} mt-4`
                : ''}
            >
              {message}
              {successName !== null && <div className="mt-1">Bienvenido {successName}.</div>}
            </div>
          </form>
        </div>
      </div>
    </main>
  )
}
