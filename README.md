# TPVAP (Windows) — antes APTPV

> **Nombre:** la aplicación se llama **TPVAP** (decisión del titular, 2026-12-15; antes APTPV y, hasta la 1.2.0, ALEDEPOV TPV). Ventana, pantalla de inicio, configuración, acceso directo, «Aplicaciones instaladas» de Windows e instalador (`TPVAP-Setup-<versión>.exe`) muestran «TPVAP». Desde el 2026-12-24 (1.5.3) lo que se llamaba aptpv se llama tpvap: actualizaciones en `/descargas/tpvap/` (el servidor sirve también `/descargas/aptpv/` para la 1.5.2 o anterior), cuenta `tpvap-pub`, secretos `TPVAP_SSH_*` y carpeta de datos `%APPDATA%\TPVAP` (configuración, impresora emparejada y credencial del equipo; la 1.5.3 renombra `%APPDATA%\APTPV` al arrancar). Por compatibilidad no cambian el `appId` `es.aledepov.tpv` (así cada versión se instala sobre la anterior) ni la marca `ALEDEPOV-TPV/` del agente de usuario. El repositorio se llama `phonmarcos-collab/tpvap` desde el 2026-12-24 (antes `aptpv`; GitHub redirige el nombre antiguo).

> **Repositorio de TPVAP** (decisión del titular, 2026-12-05): todo lo del TPV que puede vivir aparte. El panel, la API de ventas y caja y la base de datos siguen en [`phonmarcos-collab/aledepov-platform`](https://github.com/phonmarcos-collab/aledepov-platform) (panel.aledepov): son una sola fuente de verdad compartida por el panel y el TPV (tickets, caja, VERI*FACTU). Memoria completa: [docs/MEMORIA-TPV.md](docs/MEMORIA-TPV.md).

Antes «ALEDEPOV TPV»; desde la 1.2.0 se llama **APTPV** (decisión del titular, 2026-12-04). Al actualizar se sustituye la versión anterior (mismo identificador `es.aledepov.tpv`) y se conservan los datos de `%APPDATA%\ALEDEPOV TPV`.

Aplicación de escritorio que abre **TPV → Tienda** del panel de ALEDEPOV a pantalla completa. Los datos siguen en el servidor: la aplicación no guarda ventas, caja ni clientes en el PC. Decisión técnica en [ADR-007](docs/adr/ADR-007-tpv-escritorio-electron.md).

**Desde la 1.1.0 el TPV solo se usa aquí** (decisión del titular, 2026-12-04): en el navegador, el panel queda para Gestión, Contabilidad y Laboral. La aplicación siempre está conectada al panel; los datos se mantienen en Gestión.

Al abrirla: **pantalla de inicio** mientras conecta y después **Acceso al TPV** (dependiente y contraseña, dados de alta en Laboral → Dependientes del TPV). La primera vez en el PC se inicia sesión en el panel con un usuario. El ✕ cierra la aplicación. Las **tres rayas** abren «Información» (versión, panel al que conecta, sesión del equipo) y «Servicios» (Configuración de este equipo, Recargar y Comprobar actualizaciones).

## Qué añade frente al navegador

- **Tickets sin diálogo** por la impresora de tickets elegida. Si el controlador de la POS-80C tiene activado el cajón, «Abrir cajón» lo abre al momento.
- **Facturas A4 y listados** con el diálogo de impresión, para elegir impresora.
- **Puerto serie y USB** (impresora en conexión directa, visor, balanza): se elige el puerto en una lista y el permiso queda guardado solo para el panel.
- **2º monitor**: se abre solo en la segunda pantalla, a pantalla completa.
- **Sin conexión**: muestra «No se puede conectar con el panel», con Reintentar y Configuración.

## Instalar en el PC de la tienda

1. Descarga `TPVAP-Setup-<versión>.exe` (hasta la 1.4.3, `APTPV-Setup-<versión>.exe`) en GitHub, en Actions → «TPV de escritorio (Windows)» → última ejecución → Artifacts. Otra opción es la versión portátil `.zip`: se descomprime y se abre `TPVAP.exe`.
2. Ejecuta el instalador. Si aparece «Windows protegió su PC», pulsa **Más información → Ejecutar de todas formas** (la aplicación aún no está firmada).
3. Abre **TPVAP** desde el escritorio. La primera vez entra el encargado con su usuario y contraseña y pulsa **Dar de alta este equipo** (elige el usuario del TPV, con rol Ventas y sin segundo factor). Desde entonces, al abrir APTPV sale directamente la pantalla **AP** (dependiente y contraseña) y después la apertura de caja. Si el equipo se pierde o lo roban, dalo de baja en el panel web: Configuración → Equipos del TPV.
4. Pulsa **Ctrl+Mayús+S** (Configuración de este equipo):
   - **Dirección del panel**: `https://panel.aledepov.es`, o la que uses en el navegador.
   - **Impresora de tickets**: la POS-80C.
   - **Imprimir los tickets sin diálogo**, **pantalla completa** y **2º monitor en la segunda pantalla**.

Atajos: **F5** recarga, **F11** pantalla completa, **Ctrl+Inicio** vuelve a la Tienda, **Ctrl+Mayús+S** abre la configuración.

## Desarrollo

```bash
cd apps/tpv-desktop
npm ci
npm start -- --url=http://localhost:3000   # panel local
npm run dist:win          # en Windows: instalador .exe y .zip en dist/
npm run dist:win:linux    # en Linux: solo .zip (el instalador necesita Wine)
```

Antes de publicar una versión, sube `version` en `package.json`.

## 1.3.0

- Recuadro web bajo el teclado del TPV: simyo «Tarifas Móvil» en una vista aislada (sesión propia, sin acceso al panel ni a Node, sin permisos ni descargas, solo `https://*.simyo.es`).
- Botones minimizar y maximizar/restaurar al lado de ✕ en la barra del TPV.

## 1.4.0

- **Actualización automática**: al abrir, busca e instala sola la versión nueva publicada en `https://<panel>/descargas/tpvap/` (ver `docs/TPVAP-ACTUALIZACIONES.md`). Es la última versión que se instala a mano.

## 1.4.1

- Icono de la aplicación sin el fondo negro (decisión del titular, 2026-12-07): `build/icon.png` (512 px) generado desde el logo transparente de la guía de marca. Se ve en la pantalla de inicio, la barra de tareas, el acceso directo y el instalador.
- La sesión ya no se cierra por inactividad: depende del panel (`aledepov-platform`), no de la aplicación.

## 1.4.2

- **La impresora de tickets se configura en el panel** (panel → Configuración → Impresora; decisión del titular, 2026-12-07): nombre de la impresora en Windows e «imprimir sin diálogo», además de papel, imprimir al cobrar, cajón y corte, guardados en el servidor y comunes a todos los equipos. La configuración de este equipo (Ctrl+Mayús+S) queda como reserva si el panel no indica impresora.

## 1.4.3

- **Abrir cajón** con los códigos configurados en el panel (panel → Configuración → Impresora → cajón): se envían en crudo (ESC/POS) a la impresora de tickets de Windows por su cola de impresión, con la API de Windows (`winspool`, desde PowerShell, sin dependencias). Funciona con el controlador de la POS-80C instalado, que tiene ocupado el USB y hacía fallar la conexión directa («USBDevice: Access denied»). También al cobrar en efectivo, según el tipo de cajón del panel.
- **Ofertas de operadores**: pestañas **Simyo, O2 y Jazztel** sobre el recuadro web del TPV (simyo.es «Tarifas Móvil», o2online.es «Móvil», jazztel.com «Tarifas móvil»). Cada una solo navega por su dominio; las direcciones son fijas en la aplicación.
