# ALBEDO Outdoor — Evaluación Parcial 3 (DSY1104)

Frontend académico en React, TypeScript y Vite, integrado con el backend Spring Boot de ALBEDO. El backend y PostgreSQL se ejecutan por separado y no están incluidos en este repositorio. No hay pasarela de pago.

## Requisitos

- Windows 10/11 de 64 bits.
- Node.js 24.x y npm 11.x. El proyecto declara estos rangos en `react-app/package.json`.
- Backend Spring Boot operativo en `http://localhost:18473` y su base PostgreSQL configurada.
- Chrome solo para ejecutar las pruebas Jasmine/Karma y navegación.

Comprobado en este equipo con Node `v24.22.1` y npm `11.19.1`.

## Clonar, instalar y ejecutar en Windows

Desde PowerShell:

```powershell
git clone --branch react --single-branch https://github.com/Clau3333/tienda-outdoor.git
Set-Location .\tienda-outdoor
npm.cmd --prefix .\react-app ci
npm.cmd --prefix .\react-app run dev -- --host 127.0.0.1
```

Abrir la URL que informa Vite. No abrir `index.html` mediante doble clic. Si se ejecuta desde otro puerto, el origen y su `localStorage` son distintos.

### Conexión al backend

El frontend usa rutas relativas `/api`. En desarrollo, Vite las reenvía a `http://localhost:18473`. Para cambiar el host o puerto, copiar `react-app/.env.example` como `react-app/.env.local` y ajustar:

```dotenv
VITE_BACKEND_PROXY_TARGET=http://localhost:18473
```

`.env.local` está excluido de Git y del ZIP. Las variables `VITE_*` se incorporan al frontend público: no guardar contraseñas, tokens ni claves ahí. `VITE_BACKEND_PROXY_TARGET` contiene solo una URL de conexión. En producción, configurar el servidor web para reenviar `/api` al backend; el proxy de Vite funciona solo durante desarrollo.

El frontend consume el catálogo, autenticación, administración de usuarios y boletas desde Spring. El checkout envía únicamente `{ items: [{ productoId, cantidad }] }`, confirma la compra usando la respuesta del servidor y conserva el carrito si recibe un error como HTTP 409 por stock. Para habilitarlo, el catálogo del backend debe exponer `productoId` numérico junto al `id` público string. El formulario visual de entrega no se envía ni se persiste: el contrato de boletas no contempla esos campos.

Usar cuentas de prueba configuradas en la instancia académica del backend. El login heredado y algunos mocks conservan credenciales públicas de demostración; no corresponden a cuentas de Spring ni deben reutilizarse. El empaquetador omite además el archivo de perfil demostrativo obsoleto `react-app/src/data/demoAdministrator.ts`. No versionar credenciales reales ni datos personales.

## Verificación

```powershell
npm.cmd --prefix .\react-app run build
npm.cmd --prefix .\react-app run lint
npm.cmd --prefix .\react-app run test:unit
npm.cmd --prefix .\react-app test
npm.cmd --prefix .\react-app run test:navigation
```

Build incluye TypeScript. Jasmine/Karma usa ChromeHeadless; Node es una suite separada. Las pruebas de integración frontend usan mocks y no deben ejecutar compras ni eliminaciones sobre la base real. Los resultados generados quedan en `react-app/test-results/`, excluidos de Git y del ZIP.

## Contenido del proyecto y ZIP

- `react-app/`: frontend, `package.json`, `package-lock.json`, `.env.example`, código y pruebas.
- `Sitio Old/`: páginas e imágenes heredadas que el plugin de Vite sirve y copia durante el build.
- `docs/`: documentación académica conservada como antecedente; los documentos EP2 no sustituyen la rúbrica vigente de EP3.
- `README.md` y `.gitignore` raíz.

El ZIP de fuentes excluye `.git`, `node_modules`, `dist`, datos de pruebas generados, `.env.local`, archivos de continuidad personal y configuraciones privadas. Para generarlo no se requieren Python ni utilidades adicionales:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\react-app\tools\prepare-delivery.ps1 -Zip .\entregas\ALBEDO-frontend-EP3.zip
```

El script valida extensiones y nombres, busca rutas locales y patrones de secretos, excluye el perfil local obsoleto y comprueba cada archivo contra `INVENTARIO-SHA256.json`. Revisar el inventario y el ZIP antes de entregarlo; el análisis automático no garantiza que detecte todos los datos sensibles. La política de ejecución se sobreescribe solo para ese proceso de PowerShell; no se cambia la configuración persistente del equipo.

La versión compilada está en `react-app/dist`. El despliegue debe servir esas páginas, resolver las rutas React a `index.html`, conservar `/Sitio%20Old/` y configurar el proxy `/api` hacia el backend.
