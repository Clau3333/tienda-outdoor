import type { AuthApi, AuthUser } from './authApi.ts'
import {
  validateRegistration,
  type RegistrationErrors,
  type RegistrationValues,
} from './registrationValidation.ts'

export type RegistrationResult =
  | { status: 'invalid'; errors: RegistrationErrors; message: string }
  | { status: 'success'; user: AuthUser; message: string }

export function createRegistrationService(
  api: Pick<AuthApi, 'register'>,
  now = () => new Date(),
) {
  return {
    async register(values: RegistrationValues): Promise<RegistrationResult> {
      const errors = validateRegistration(values, now())
      if (Object.keys(errors).length) {
        return {
          status: 'invalid',
          errors,
          message: 'No se pudo crear la cuenta. Revisa los campos marcados en rojo.',
        }
      }

      const user = await api.register({
        run: values.rutNumero.trim() + values.digitoVerificador.trim().toUpperCase(),
        nombre: values.nombre.trim(),
        apellidos: values.apellidos.trim(),
        correo: values.correo.trim().toLowerCase(),
        contrasena: values.contrasena,
        fechaNacimiento: values.fechaNacimiento || null,
        region: values.region,
        comuna: values.comuna,
        calle: values.calle.trim(),
        numeroDomicilio: values.numeroDomicilio.trim(),
        tipoDomicilio: values.tipoDomicilio,
        numeroUnidad: values.tipoDomicilio === 'Departamento' ? values.numeroUnidad.trim() : '',
        codigoPostal: values.codigoPostal.trim(),
      })

      return {
        status: 'success',
        user,
        message: 'Cuenta creada correctamente. Serás redirigido al inicio de sesión.',
      }
    },
  }
}
