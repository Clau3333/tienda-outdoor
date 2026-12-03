import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import TextField from '../components/ui/TextField'
import { adminRoles, userAdminApi } from '../services/userAdminApi'
import type { AdminRole, AdminUser, UserAdminRequest } from '../services/userAdminApi'

type Props = { api?: typeof userAdminApi }
const roleNames: Record<AdminRole, string> = {
  ROLE_CLIENTE: 'Cliente', ROLE_ADMINISTRADOR: 'Administrador', ROLE_VENDEDOR: 'Vendedor',
}
const blank = (): UserAdminRequest => ({ run: '', nombre: '', apellidos: '', correo: '', roles: ['ROLE_CLIENTE'] })

export default function GestionUsuarios({ api = userAdminApi }: Props) {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState<UserAdminRequest>(blank)
  const [editing, setEditing] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      void api.list().then((rows) => { if (active) { setUsers(rows); setError('') } })
        .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'No se pudieron cargar usuarios.') })
        .finally(() => { if (active) setLoading(false) })
    }, 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [api, attempt])

  function setRoles(role: AdminRole, checked: boolean) {
    setForm((current) => ({ ...current, roles: checked
      ? [...new Set([...current.roles, role])]
      : current.roles.filter((item) => item !== role) }))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      const payload = { ...form, run: form.run.trim(), nombre: form.nombre.trim(), apellidos: form.apellidos.trim(), correo: form.correo.trim().toLowerCase() }
      if (editing === null) await api.create(payload)
      else await api.update(editing, payload)
      setForm(blank()); setEditing(null); setMessage(editing === null ? 'Usuario creado.' : 'Usuario actualizado.')
      setLoading(true); setAttempt((value) => value + 1)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo guardar el usuario.') }
    finally { setBusy(false) }
  }

  async function remove(user: AdminUser) {
    if (busy || !window.confirm(`¿Eliminar la cuenta de ${user.nombre} ${user.apellidos}?`)) return
    setBusy(true); setError(''); setMessage('')
    try { await api.remove(user.id); setMessage('Usuario eliminado.'); setLoading(true); setAttempt((value) => value + 1) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo eliminar el usuario.') }
    finally { setBusy(false) }
  }

  function edit(user: AdminUser) {
    setEditing(user.id)
    setForm({ run: user.run, nombre: user.nombre, apellidos: user.apellidos, correo: user.correo, roles: [...user.roles] })
    setError(''); setMessage('')
  }

  return (
    <main className="container py-5">
      <h1>Administrar usuarios</h1>
      <p>Usuarios y roles cargados desde la API.</p>
      {loading && <p role="status">Cargando usuarios…</p>}
      {error && <p className="alert alert-danger" role="alert">{error}<button className="btn btn-sm btn-outline-danger ms-2" onClick={() => { setLoading(true); setError(''); setAttempt((value) => value + 1) }}>Reintentar</button></p>}
      {message && <p className="alert alert-success" role="status">{message}</p>}
      {!loading && !error && users.length === 0 && <p role="status">La API no tiene usuarios para mostrar.</p>}
      {!loading && users.length > 0 && <div className="table-responsive">
        <table className="table align-middle"><thead><tr><th>ID</th><th>RUN</th><th>Nombre</th><th>Correo</th><th>Roles</th><th>Acciones</th></tr></thead>
          <tbody>{users.map((user) => <tr key={user.id}>
            <td>{user.id}</td><td>{user.run}</td><td>{user.nombre} {user.apellidos}</td><td>{user.correo}</td>
            <td>{user.roles.map((role) => roleNames[role]).join(', ')}</td>
            <td><div className="commerce-actions"><button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={() => edit(user)}>Editar</button>
              <button type="button" className="btn btn-outline-danger" disabled={busy} onClick={() => void remove(user)}>Eliminar</button></div></td>
          </tr>)}</tbody>
        </table>
      </div>}
      <form onSubmit={(event) => void save(event)} className="commerce-form mt-4">
        <h2>{editing === null ? 'Crear usuario' : `Editar usuario #${editing}`}</h2>
        <div className="row g-3">
          {([['run', 'RUN'], ['nombre', 'Nombre'], ['apellidos', 'Apellidos'], ['correo', 'Correo electrónico']] as const).map(([key, label]) => (
            <div className="col-12 col-md-6" key={key}><TextField label={label} id={`usuario-${key}`} type={key === 'correo' ? 'email' : 'text'} required maxLength={key === 'run' ? 20 : key === 'nombre' ? 100 : key === 'apellidos' ? 120 : 254} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></div>
          ))}
          <div className="col-12 col-md-6"><TextField label={editing === null ? 'Contraseña' : 'Nueva contraseña (opcional)'} id="usuario-contrasena" type="password" autoComplete="new-password" required={editing === null} minLength={editing === null ? 10 : undefined} maxLength={200} value={form.contrasena ?? ''} onChange={(event) => setForm({ ...form, contrasena: event.target.value || undefined })} hint="La API exige 10–200 caracteres sin espacios." /></div>
        </div>
        <fieldset className="mt-3"><legend className="fs-6">Roles (selecciona uno o más)</legend>
          {adminRoles.map((role) => <label className="form-check form-check-inline" key={role}><input className="form-check-input" type="checkbox" checked={form.roles.includes(role)} onChange={(event) => setRoles(role, event.target.checked)} /> <span className="form-check-label">{roleNames[role]}</span></label>)}
        </fieldset>
        <div className="commerce-actions mt-3"><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Guardando…' : editing === null ? 'Crear usuario' : 'Guardar cambios'}</button>
          {editing !== null && <button className="btn btn-outline-secondary" type="button" disabled={busy} onClick={() => { setEditing(null); setForm(blank()); setError('') }}>Cancelar edición</button>}</div>
      </form>
    </main>
  )
}
