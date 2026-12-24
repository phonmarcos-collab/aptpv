# TPVAP — instrucciones para Claude Code

## Misión
> **Nombre:** la aplicación se llama **TPVAP** (decisión del titular, 2026-12-15; antes APTPV y, hasta la 1.2.0, ALEDEPOV TPV). Ventana, pantalla de inicio, configuración, acceso directo, «Aplicaciones instaladas» de Windows e instalador (`TPVAP-Setup-<versión>.exe`) muestran «TPVAP». Desde el 2026-12-24 (1.5.3) lo que se llamaba aptpv se llama tpvap: actualizaciones en `/descargas/tpvap/` (el servidor sirve también `/descargas/aptpv/` para la 1.5.2 o anterior), cuenta `tpvap-pub`, secretos `TPVAP_SSH_*` y carpeta de datos `%APPDATA%\TPVAP` (configuración, impresora emparejada y credencial del equipo; la 1.5.3 renombra `%APPDATA%\APTPV` al arrancar). Por compatibilidad no cambian el `appId` `es.aledepov.tpv` (así cada versión se instala sobre la anterior) ni la marca `ALEDEPOV-TPV/` del agente de usuario. El repositorio se llama `phonmarcos-collab/tpvap` desde el 2026-12-24 (antes `aptpv`; GitHub redirige el nombre antiguo).

Aplicación de escritorio (Electron, Windows) del TPV de ALEDEPOV. Abre el TPV del panel
(`https://<panel>/tpv/tienda`) y añade lo que el navegador no puede: impresión directa de tickets,
puerto serie/USB, 2.º monitor, vista aislada de simyo, botones de ventana y actualización automática.

## Qué vive aquí y qué no
- **Aquí:** la aplicación (`src/`), su instalador NSIS, la CI de Windows y la publicación de
  actualizaciones, y la memoria del TPV (`docs/MEMORIA-TPV.md`).
- **En `phonmarcos-collab/aledepov-platform`:** las pantallas del TPV (Next.js), la API de ventas y
  caja (NestJS), las migraciones de PostgreSQL y la infraestructura del servidor (Caddy, scripts).
  Son la única fuente de verdad: no se duplican aquí.

## Reglas (del titular y de aledepov-platform/CLAUDE.md)
- Responde en español, como consultor senior.
- Cada pantalla igual que la imagen enviada, con colores y marca de ALEDEPOV (azul, verde y blanco);
  nunca marca ni colores de TPVSOL/DELSOL. No quites nada sin que se pida.
- Fusionar solo cuando el titular dice «fusiona» y con la CI en verde.
- Nunca secretos en Git ni en el chat. No desplegar, migrar datos reales ni conectar servicios
  externos sin autorización explícita. Datos reales de PHONMARCOS nunca en Git, pruebas ni capturas.
- Seguridad de Electron: `contextIsolation`, `sandbox`, sin `nodeIntegration`; el panel solo navega por
  su origen; IPC validado (remitente = ventana principal y mismo origen).
- Cada cambio de la aplicación sube la versión de `package.json` (los equipos solo instalan versiones
  mayores). Dependencias nuevas solo justificadas (mantenimiento, licencia, superficie de ataque).

## Comandos
- `npm ci` · `npm run check` · `npm audit --audit-level high`
- Instalador: lo genera GitHub Actions («TPV de escritorio (Windows)»); en `main` se publica solo si
  existen los secretos `TPVAP_SSH_*` (ver `docs/TPVAP-ACTUALIZACIONES.md`).
