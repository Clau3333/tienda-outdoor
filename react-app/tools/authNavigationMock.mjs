import { createServer } from 'node:http'

const makeUser = (correo, tipoUsuario, nombre, run, profile = {}) => ({
  run,
  nombre,
  apellidos: 'Prueba Navegación',
  correo,
  tipoUsuario,
  region: 'Biobío',
  comuna: 'Concepción',
  calle: 'Calle de prueba',
  numeroDomicilio: '123',
  tipoDomicilio: 'Casa',
  numeroUnidad: '',
  codigoPostal: '4030000',
  fechaNacimiento: null,
  ...profile,
})

const seededUsers = [
  { user: makeUser('admin@duoc.cl', 'Administrador', 'Admin', '123456785'), password: 'Admin2026#' },
  { user: makeUser('vendedor@duoc.cl', 'Vendedor', 'Vendedor', '222222222'), password: 'Vendedor2026#' },
  { user: makeUser('cliente.prueba@duoc.cl', 'Cliente', 'Cliente', '333333333'), password: 'Prueba2026#' },
]

function readCookies(header = '') {
  return Object.fromEntries(header.split(';').map((part) => {
    const [name, ...value] = part.trim().split('=')
    return [name, value.join('=')]
  }).filter(([name]) => name))
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    request.on('data', (chunk) => chunks.push(chunk))
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

export function createAuthNavigationMock() {
  const state = {
    users: new Map(seededUsers.map((row) => [row.user.correo, row])),
    accessTokens: new Map(),
    refreshTokens: new Map(),
    csrfToken: null,
    csrfSequence: 0,
    sessionSequence: 0,
    expireNextMe: false,
    forceProtected401: 0,
    refreshCalls: 0,
    rejectedRefreshes: 0,
  }

  function respond(response, status, body, cookies = []) {
    response.statusCode = status
    if (body !== undefined) response.setHeader('Content-Type', 'application/json')
    if (cookies.length) response.setHeader('Set-Cookie', cookies)
    response.end(body === undefined ? undefined : JSON.stringify(body))
  }

  function sessionCookies(session) {
    return [
      `ALBEDO_ACCESS=${session.access}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`,
      `ALBEDO_REFRESH=${session.refresh}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=604800`,
    ]
  }

  function clearCookies() {
    return [
      'ALBEDO_ACCESS=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
      'ALBEDO_REFRESH=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0',
    ]
  }

  function rotate(session) {
    const suffix = ++state.sessionSequence
    session.access = `mock-access-${suffix}`
    session.refresh = `mock-refresh-${suffix}`
    session.accessTokens.add(session.access)
    session.refreshTokens.add(session.refresh)
    state.accessTokens.set(session.access, session)
    state.refreshTokens.set(session.refresh, session)
  }

  function issueSession(account) {
    const session = {
      user: account.user,
      revoked: false,
      accessTokens: new Set(),
      refreshTokens: new Set(),
    }
    rotate(session)
    return session
  }

  const server = createServer(async (request, response) => {
    const bodyText = await readBody(request)
    const path = new URL(request.url ?? '/', 'http://mock.local').pathname
    const method = request.method ?? 'GET'
    const cookies = readCookies(request.headers.cookie)
    const accessSession = state.accessTokens.get(cookies.ALBEDO_ACCESS)
    const refreshSession = state.refreshTokens.get(cookies.ALBEDO_REFRESH)
    const csrfValid = !!state.csrfToken && request.headers['x-xsrf-token'] === state.csrfToken

    if (method === 'GET' && path === '/api/auth/csrf') {
      state.csrfToken = `mock-csrf-${++state.csrfSequence}`
      respond(response, 200, { token: state.csrfToken }, [
        `XSRF-TOKEN=${state.csrfToken}; Path=/; SameSite=Lax`,
      ])
      return
    }

    if (['POST', 'PATCH', 'DELETE'].includes(method)
      && path !== '/api/auth/refresh' && !csrfValid) {
      respond(response, 403, { message: 'CSRF inválido en mock aislado.' })
      return
    }

    if (method === 'POST' && path === '/api/auth/registro') {
      let body
      try { body = JSON.parse(bodyText) } catch { body = null }
      if (!body || typeof body.correo !== 'string' || typeof body.run !== 'string') {
        respond(response, 400, { message: 'Datos de registro inválidos.' })
        return
      }

      const correo = body.correo.trim().toLowerCase()
      const duplicate = [...state.users.values()].some((account) =>
        account.user.correo.toLowerCase() === correo || account.user.run === body.run)
      if (duplicate) {
        respond(response, 409, { message: 'Cuenta duplicada en mock aislado.' })
        return
      }

      const { contrasena, ...profile } = body
      const accountUser = makeUser(correo, 'Cliente', String(body.nombre ?? ''), body.run, profile)
      state.users.set(correo, { user: accountUser, password: String(contrasena ?? '') })
      respond(response, 201, accountUser)
      return
    }

    if (method === 'POST' && path === '/api/auth/login') {
      let body
      try { body = JSON.parse(bodyText) } catch { body = null }
      const account = state.users.get(String(body?.correo ?? '').trim().toLowerCase())
      if (!account || account.password !== body?.contrasena) {
        respond(response, 401, { message: 'Correo o contraseña incorrectos.' })
        return
      }

      const session = issueSession(account)
      state.csrfToken = null
      respond(response, 200, session.user, [
        ...sessionCookies(session),
        'XSRF-TOKEN=; Path=/; SameSite=Lax; Max-Age=0',
      ])
      return
    }

    if (method === 'GET' && path === '/api/auth/me') {
      if (state.expireNextMe) {
        state.expireNextMe = false
        respond(response, 401, { message: 'Access expirado en mock.' })
        return
      }
      if (!accessSession || accessSession.revoked) {
        respond(response, 401, { message: 'Sesión no autenticada.' })
        return
      }
      respond(response, 200, accessSession.user)
      return
    }

    if (method === 'POST' && path === '/api/auth/refresh') {
      state.refreshCalls++
      if (!refreshSession || refreshSession.revoked) {
        state.rejectedRefreshes++
        respond(response, 401, { message: 'Refresh inválido en mock.' }, clearCookies())
        return
      }
      state.refreshTokens.delete(refreshSession.refresh)
      refreshSession.refreshTokens.delete(refreshSession.refresh)
      rotate(refreshSession)
      respond(response, 200, refreshSession.user, sessionCookies(refreshSession))
      return
    }

    if (method === 'POST' && path === '/api/auth/logout') {
      const session = accessSession ?? refreshSession
      if (session) {
        session.revoked = true
        for (const token of session.accessTokens) state.accessTokens.delete(token)
        for (const token of session.refreshTokens) state.refreshTokens.delete(token)
      }
      state.csrfToken = null
      respond(response, 204, undefined, [
        ...clearCookies(),
        'XSRF-TOKEN=; Path=/; SameSite=Lax; Max-Age=0',
      ])
      return
    }

    if (path.startsWith('/api/private/')) {
      if (state.forceProtected401 > 0) {
        state.forceProtected401--
        respond(response, 401, { message: 'Access expirado en mock.' })
        return
      }
      if (!accessSession || accessSession.revoked) {
        respond(response, 401, { message: 'Se requiere autenticación.' })
        return
      }
      respond(response, 200, { ok: true })
      return
    }

    respond(response, 404, { message: 'Ruta ausente en mock de navegación aislado.' })
  })

  return { server, state }
}
