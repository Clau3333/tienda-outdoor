import type { AuthApi, AuthRole, AuthUser } from './authApi.ts'
import { validateLoginEmail, validateLoginPassword } from './loginValidation.ts'

export type LoginRole = AuthRole
export type LoginSession = AuthUser
export type LoginDestination = '/admin.html' | '/vendedor.html' | '/index.html'
export type LoginResult =
  | { status: 'invalid'; errors: { email: string; password: string }; message: string }
  | { status: 'success'; session: LoginSession; destination: LoginDestination }

export function createLoginService(api: Pick<AuthApi, 'login'>) {
  return {
    async authenticate(email: string, password: string): Promise<LoginResult> {
      const errors = {
        email: validateLoginEmail(email),
        password: validateLoginPassword(password),
      }
      if (errors.email || errors.password) {
        return { status: 'invalid', errors, message: 'Revisa los datos ingresados.' }
      }

      const session = await api.login(email.trim().toLowerCase(), password)
      const destination: LoginDestination = session.roles.includes('Administrador')
        ? '/admin.html'
        : session.roles.includes('Vendedor')
          ? '/vendedor.html'
          : '/index.html'

      return { status: 'success', session, destination }
    },
  }
}
