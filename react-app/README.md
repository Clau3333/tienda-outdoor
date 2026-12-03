# ALBEDO Outdoor — frontend React

Para clonar, instalar, ejecutar en Windows y configurar el backend, consultar el [README raíz](../README.md).

## Requisitos y comandos

Node.js 24.x y npm 11.x; las versiones admitidas están declaradas en `package.json` y el lockfile. Desde la raíz del repositorio:

```powershell
npm.cmd --prefix .\react-app ci
npm.cmd --prefix .\react-app run dev -- --host 127.0.0.1
npm.cmd --prefix .\react-app run build
npm.cmd --prefix .\react-app run lint
```

Pruebas: `npm.cmd --prefix .\react-app run test:unit`, `npm.cmd --prefix .\react-app test` y `npm.cmd --prefix .\react-app run test:navigation`. Jasmine/Karma y navegación requieren Chrome. Las pruebas frontend usan respuestas simuladas, no alteran la base de datos.

## Organización

- `src/components`: Header, Navbar, Footer, tarjetas, controles accesibles y protección de rutas.
- `src/pages`: tienda, contenido editorial, login/registro, carrito, pedidos y paneles por rol.
- `src/services`: API de Spring, sesión, catálogo, boletas, usuarios y estado persistido del carrito.
- `src/data`: modelos y contenido inicial de la interfaz.
- `tests`: suites Jasmine/Karma y Node.
- `tools/legacySite.ts`: integra la carpeta hermana `../Sitio Old/` en desarrollo y build. Esa carpeta es necesaria y se incluye en el paquete académico.

El build de producción queda en `dist`. La conexión a Spring Boot usa rutas relativas `/api`; Vite solo configura el proxy en desarrollo. En producción se requiere un proxy del servidor web. No se deben guardar secretos en variables `VITE_*`, pues quedan visibles en el código cliente.
