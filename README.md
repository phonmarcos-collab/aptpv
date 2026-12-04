# ALEDEPOV TPV (Windows)

Aplicación de escritorio que abre **TPV → Tienda** del panel de ALEDEPOV a pantalla completa. Los datos siguen en el servidor: la aplicación no guarda ventas, caja ni clientes en el PC. Decisión técnica en [ADR-007](../../docs/adr/ADR-007-tpv-escritorio-electron.md).

**Desde la 1.1.0 el TPV solo se usa aquí** (decisión del titular, 2026-12-04): en el navegador, el panel queda para Gestión, Contabilidad y Laboral. La aplicación siempre está conectada al panel; los datos se mantienen en Gestión.

Al abrirla: **pantalla de inicio** mientras conecta y después **Acceso al TPV** (dependiente y contraseña, dados de alta en Laboral → Dependientes del TPV). La primera vez en el PC se inicia sesión en el panel con un usuario. El ✕ cierra la aplicación. Las **tres rayas** abren «Información» (versión, panel al que conecta, sesión del equipo) y «Servicios» (Configuración de este equipo, Recargar y Comprobar actualizaciones, esta última próximamente).

## Qué añade frente al navegador

- **Tickets sin diálogo** por la impresora de tickets elegida. Si el controlador de la POS-80C tiene activado el cajón, «Abrir cajón» lo abre al momento.
- **Facturas A4 y listados** con el diálogo de impresión, para elegir impresora.
- **Puerto serie y USB** (impresora en conexión directa, visor, balanza): se elige el puerto en una lista y el permiso queda guardado solo para el panel.
- **2º monitor**: se abre solo en la segunda pantalla, a pantalla completa.
- **Sin conexión**: muestra «No se puede conectar con el panel», con Reintentar y Configuración.

## Instalar en el PC de la tienda

1. Descarga `ALEDEPOV-TPV-Setup-<versión>.exe` en GitHub, en Actions → «TPV de escritorio (Windows)» → última ejecución → Artifacts. Otra opción es la versión portátil `.zip`: se descomprime y se abre `ALEDEPOV TPV.exe`.
2. Ejecuta el instalador. Si aparece «Windows protegió su PC», pulsa **Más información → Ejecutar de todas formas** (la aplicación aún no está firmada).
3. Abre **ALEDEPOV TPV** desde el escritorio. La primera vez inicia sesión en el panel, como en el navegador.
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
