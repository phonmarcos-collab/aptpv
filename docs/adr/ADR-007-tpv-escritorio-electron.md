# ADR-007 — TPV de escritorio para Windows (Electron)

- **Estado:** Propuesto (2026-11-25), a petición del titular: «compila TPV como un software para instalarlo».
- **Fecha:** 2026-11-25

## Contexto

El TPV es una pantalla del panel web (TPV → Tienda). En el mostrador hay un PC con Windows, una impresora POS-80C con cajón y, opcionalmente, visor, balanza y segunda pantalla. En el navegador:

- cada ticket muestra el diálogo de impresión, salvo con Chrome en modo `--kiosk-printing`;
- con la impresora del sistema, el cajón solo se abre si el controlador imprime algo;
- los puertos serie y USB piden permiso en un selector del navegador;
- el 2º monitor hay que arrastrarlo a mano a la segunda pantalla.

## Opciones

| Opción | Ventajas | Inconvenientes |
|---|---|---|
| **Aplicación Electron que abre el panel del servidor** (elegida) | Instalador `.exe`, acceso directo y pantalla completa. Tickets sin diálogo en la impresora elegida (y cajón con el controlador). Puertos serie y USB con lista propia y permiso solo para el panel. 2º monitor en la segunda pantalla. Los datos siguen solo en el servidor | Instalador grande (~100 MB). Hay que mantener Electron al día (seguridad). Sin firma de código, SmartScreen avisa |
| PWA (instalar desde Chrome o Edge) | Sin dependencias nuevas; muy ligera | Sigue el diálogo de impresión y los selectores del navegador. No coloca el 2º monitor |
| Tauri (WebView2) | Instalador pequeño | Rust en el proyecto. La impresión silenciosa y Web Serial dependen de WebView2 y de complementos. La compilación cruzada desde Linux no está madura |
| Aplicación nativa con datos locales (sin conexión) | Funciona sin Internet | Segunda base de datos y sincronización. Riesgo de descuadres y de duplicados fiscales. Contradice «una sola base de datos» (Gestión ↔ Tienda) |

## Decisión

- `apps/tpv-desktop`, **fuera del espacio de trabajo pnpm**, con npm y `package-lock.json` propios. Así la CI principal y las imágenes del servidor no descargan Electron.
- Dependencias de desarrollo fijadas a versiones exactas, publicadas hace más de dos semanas:
  - **Electron 45.3.0** (MIT): el motor de la aplicación;
  - **electron-builder 26.18.1** (MIT): el instalador NSIS y el .zip.
- **Seguridad**:
  - `contextIsolation`, `sandbox`, sin `nodeIntegration` ni `<webview>`;
  - solo navega por el origen del panel configurado (HTTPS, o localhost para pruebas); los enlaces externos se abren en el navegador del sistema;
  - permisos (serie, USB, portapapeles, pantalla completa) solo para ese origen;
  - el preload expone únicamente «imprimir», «configuración» y «reintentar»;
  - la configuración del equipo (`%APPDATA%\ALEDEPOV TPV\config.json`) no contiene secretos.
- **Impresión**:
  - los documentos con `#ticket` o con el justificante del cajón salen sin diálogo por la impresora de tickets elegida;
  - el resto (A4) abre el diálogo de impresión.
- **Construcción**:
  - `.github/workflows/tpv-desktop.yml` genera en `windows-latest` el instalador (con icono) y el .zip;
  - desde Linux solo se genera el .zip: el instalador NSIS necesita Wine.

## Consecuencias

- **Actualizaciones**:
  - lo que cambia en el panel llega solo al recargar, sin reinstalar;
  - solo hay que reinstalar cuando cambia la propia aplicación;
  - no hay actualización automática: queda pendiente si se decide un canal de publicación.
- **Firma de código**: sin certificado, Windows SmartScreen muestra «Windows protegió su PC» la primera vez («Más información → Ejecutar de todas formas»). Pendiente: decidir si se compra un certificado de firma.
- **Revisar Electron cada mes**: cada versión mayor tiene soporte durante unas tres versiones (~6 meses). La CI audita las dependencias de la aplicación.
- **`tar` forzado a ^8.0.2** (`overrides` en `package.json`, 2026-12-04): electron-builder 26 pide tar 7, afectado por avisos altos (GHSA-p96f-8xj2-g85p y otros). tar 8 es del mismo mantenedor, mantiene la API CommonJS (`extract`, `create`) y pide Node ≥ 22 (el de la CI). Comprobado generando el .zip.
- **Avisos de auditoría**: `npm audit` da 6 avisos moderados de `minimatch` en la parte de macOS de electron-builder. Es una dependencia solo de construcción y no va dentro del instalador.

## Adenda (2026-12-04): el TPV solo en la aplicación

Decisión del titular: el TPV se separa del panel web y se usa **solo desde la aplicación ALEDEPOV TPV** instalada en el PC con Windows de la tienda; **siempre conectada** (sin modo sin conexión: no guarda ventas en el PC). Los datos (artículos, precios, ofertas, clientes, dependientes) se mantienen en **Gestión** del panel web y llegan al TPV al momento.

- La aplicación se reconoce por `window.aledepovDesktop` (desde la 1.0.0) o por `ALEDEPOV-TPV/<versión>` en el agente de usuario (desde la 1.1.0). Es una **separación de producto, no una barrera de seguridad**: la API sigue autorizando cada acción por permisos.
- **En el navegador**: menú lateral Gestión y Configuración; `/tpv`, `/tpv/tienda` y `/tpv/monitor` muestran «Se usa desde la aplicación ALEDEPOV TPV». La Bandeja (`/tpv/bandeja`) sigue en el panel.
- **En la aplicación**: menú lateral TPV y Configuración; al abrirla, **pantalla de inicio** (`src/splash.html`, 1,5–15 s mientras conecta) y después la **pantalla de acceso** con los dependientes dados de alta en Gestión (Laboral → Dependientes del TPV). El ✕ de esa pantalla cierra la aplicación.
- La primera vez en cada PC hay que iniciar sesión en el panel con un usuario (la sesión del equipo); los dependientes entran después con su contraseña.
- Las pruebas E2E van «como la aplicación» (agente de usuario con la marca); `20-panel-web.spec.ts` prueba el navegador.

### Ajuste (2026-12-04, tarde): entrada directa al TPV y acceso siempre

- La aplicación entra **directamente en el TPV** (`/tpv/tienda`): sin menú intermedio Tienda / Web / Bandeja. El menú lateral de la aplicación lleva «TPV» y «Configuración»; la ✕ de la barra cierra el programa.
- **Web y Bandeja vuelven al panel web** (navegador): menú lateral Gestión, Web, Bandeja y Configuración; en la aplicación, sus direcciones llevan al TPV.
- **Nunca entra directamente**: al abrir o recargar la aplicación siempre sale «Acceso al TPV» (dependiente y contraseña), aunque la sesión del equipo siga abierta. La primera vez en cada PC, antes, el inicio de sesión del panel.
- Aplicación 1.1.1: el menú «Ir a la Tienda» pasa a «Ir al TPV».


### Ajuste (2026-12-04, noche): APTPV y equipo de confianza

Decisión del titular: una sola aplicación que, al hacer clic, abre directamente la pantalla **AP** (dependiente y contraseña) y después la apertura de caja; sin más opciones.

- **Nombre**: la aplicación pasa a llamarse **APTPV** (1.2.0). Mismo identificador `es.aledepov.tpv`: el instalador sustituye a «ALEDEPOV TPV» (no quedan dos). Los datos del equipo siguen en `%APPDATA%\ALEDEPOV TPV` (`app.setPath("userData")`) y el agente de usuario conserva `ALEDEPOV-TPV/`.
- **Sin menú lateral** en la aplicación: solo el TPV. Configuración, personal, dependientes y equipos se gestionan en el panel web; la configuración del puesto (impresora, visor, cajón…) sigue en **+ Opciones** del TPV.
- **Equipo de confianza** (migración 046, ADR-003): el inicio de sesión del programa se pide una sola vez, para dar de alta el equipo. Después, la aplicación abre sesión con la credencial del equipo y solo pide «AP». Ver [ADR-003](ADR-003-autenticacion-sesiones.md#equipos-de-confianza-del-tpv-migración-046).
- **1.3.0** (2026-12-05): recuadro web bajo el teclado con simyo «Tarifas Móvil» como `WebContentsView` aislada (partición `persist:web-simyo`, sin preload, permisos y descargas denegados, navegación limitada a `https://*.simyo.es`; la URL es fija en la aplicación y el panel solo envía la posición, validada y recortada a la ventana). Botones minimizar y maximizar/restaurar en la barra del TPV (IPC `aledepov:window`, solo desde el panel).
- **1.4.0** (2026-12-05): **actualización automática** con `electron-updater` 6.8.11 (proveedor `generic`): al abrir, la pantalla de inicio busca `https://<panel>/descargas/aptpv/latest.yml`, descarga, instala en silencio y reabre; comprobación cada 4 h con instalación al cerrar. CI publica por SFTP con la cuenta `tpvap-pub` (chroot, sin shell) si existen los secretos `TPVAP_SSH_*`. Sin firma de código, la confianza recae en el servidor HTTPS (riesgo aceptado temporalmente; recomendado certificado OV/EV). Ver `docs/TPVAP-ACTUALIZACIONES.md`.
- **aptpv pasa a tpvap** (decisión del titular, 2026-12-24; 1.5.3): actualizaciones en `/descargas/tpvap/` (el servidor sigue sirviendo `/descargas/aptpv/` para la 1.5.2 o anterior), cuenta `tpvap-pub`, secretos `TPVAP_SSH_*` y datos en `%APPDATA%\TPVAP` (al arrancar se renombra `%APPDATA%\APTPV`). El identificador `es.aledepov.tpv` no cambia.
