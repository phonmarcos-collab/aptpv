# Actualización automática de TPVAP

> El script del servidor y la configuración de Caddy viven en `aledepov-platform` (`infra/`), porque son del servidor; los secretos `TPVAP_SSH_*` se guardan en **este** repositorio.

Decisión del titular (2026-12-05): **TPVAP se actualiza sola**, sin descargar ni instalar versiones
a mano.

## Qué se actualiza y cómo

| Cambio | Cómo llega a la tienda |
|---|---|
| Pantallas del TPV, botones, impresión, Gestión… (el panel) | Al **actualizar el servidor**. TPVAP carga el panel desde el servidor: no hay que reinstalar nada. |
| La aplicación de escritorio en sí (este repositorio: ventana, recuadro web, impresión directa…) | **Sola, al abrir TPVAP** (desde la 1.4.0). |

Al abrir TPVAP, la pantalla de inicio busca una versión nueva en
`https://<panel>/descargas/tpvap/latest.yml`. Si la hay:

1. muestra «Actualizando TPVAP a la versión X · NN %»;
2. la descarga, la instala en silencio;
3. y vuelve a abrir TPVAP.

Al arrancar no hay ninguna venta en curso. Sin conexión o sin servidor de actualizaciones, sigue con
la versión instalada.

Mientras TPVAP está abierta, comprueba cada 4 horas y deja la versión descargada. Se instala al
cerrar TPVAP, o antes desde el menú de la pantalla de acceso → «Comprobar actualizaciones» →
«Reiniciar y actualizar».

> **La 1.4.0 se instala una última vez a mano.** Las versiones anteriores no saben actualizarse
> solas.

## Puesta en marcha (una vez)

1. **Servidor**, como root:
   ```bash
   bash /srv/aledepov/aledepov-platform/infra/deploy/actualizaciones-tpvap.sh 194.164.162.248
   ```
   - Crea `/srv/aledepov/descargas/tpvap` y la cuenta `tpvap-pub` (si existen las antiguas `aptpv` y
     `aptpv-pub`, las renombra).
   - Esa cuenta solo puede subir archivos a esa carpeta: SFTP encerrado (chroot), sin shell ni reenvíos.
   - Muestra tres valores para el paso 2. La clave privada se borra del servidor.
2. **GitHub** → repositorio → *Settings → Secrets and variables → Actions → New repository secret*.
   Crea `TPVAP_SSH_HOST`, `TPVAP_SSH_KNOWN_HOSTS` y `TPVAP_SSH_KEY` con lo que mostró el script.
   - La clave privada va **solo** ahí: nunca en el chat, en el correo ni en Git.
   - En `TPVAP_SSH_KEY` copia la clave **entera**, desde `-----BEGIN OPENSSH PRIVATE KEY-----` hasta
     `-----END OPENSSH PRIVATE KEY-----`, ambas incluidas. Si al pegarla se juntan las líneas, no
     importa: la publicación la recompone. Si falta un trozo, falla con «no es una clave válida»: vuelve
     a ejecutar el script y guarda la clave nueva.
3. **Actualiza el servidor** con el comando de siempre: Caddy pasa a servir `/descargas/tpvap/`.
4. **Instala TPVAP 1.4.0** en cada equipo, por última vez a mano.

### Cambio de nombre aptpv → tpvap (decisión del titular, 2026-12-24)

Con la puesta en marcha antigua (carpeta `aptpv`, cuenta `aptpv-pub`, secretos `APTPV_SSH_*`), el
cambio se hace sin cortar las actualizaciones, en este orden (detalle en
`aledepov-platform/docs/TPVAP-ACTUALIZACIONES.md`):

1. **Servidor**, como root: `bash infra/deploy/actualizaciones-tpvap.sh 194.164.162.248`. Renombra
   carpeta y cuenta y genera una clave nueva: los `APTPV_SSH_*` dejan de valer.
2. **GitHub** → este repositorio → *Settings → Secrets and variables → Actions*: crea los tres
   `TPVAP_SSH_*` y borra los tres `APTPV_SSH_*`.
3. **Actualiza el servidor** con `bash infra/deploy/actualizar.sh`: sirve `/descargas/tpvap/` y, por
   compatibilidad, `/descargas/aptpv/`.
4. **Fusiona la 1.5.3**: se publica sola; los equipos con la 1.5.2 la instalan al abrir y desde ella
   usan `/descargas/tpvap/` y `%APPDATA%\TPVAP`.

Sin los `TPVAP_SSH_*`, la publicación se salta con un aviso: fusionar antes no rompe nada, solo
retrasa la 1.5.3.

Desde entonces, cada cambio de este repositorio que entra en `main` sigue este camino:

1. Se compila en GitHub Actions («TPV de escritorio (Windows)»).
2. Se publica en el servidor.
3. Los equipos se actualizan al abrir TPVAP.

Para publicar, sube la versión en `package.json`: los equipos solo instalan
versiones más altas que la suya.

## Seguridad

- **Origen.** Siempre el panel configurado en el equipo, por HTTPS (obligatorio en `config.js`).
- **Integridad.** El manifiesto lleva la huella SHA-512 del instalador; `electron-updater` la
  comprueba antes de instalar.
- **Firma de código.** El instalador **no está firmado** con certificado de código. Hasta que lo esté,
  la confianza recae en el servidor HTTPS y en la cuenta `tpvap-pub`. Quien pudiera escribir en
  `/srv/aledepov/descargas/tpvap` podría repartir un instalador a los equipos.
  - **Recomendado:** certificado de firma de código (OV/EV). Con él se configura `publisherName` y
    `electron-updater` exige la firma.
- **Mínimo privilegio.** La cuenta de publicación no tiene shell, no sale de su carpeta y no puede leer
  nada más del servidor. Caddy monta la carpeta en solo lectura.
- **Contenido público.** La carpeta es pública, igual que el instalador. No contiene datos: la
  aplicación solo carga el panel, que pide sesión.
- **Publicación limitada.** Solo se publica desde `main`, con CI en verde y si existen los secretos.
  Sin ellos, el paso se salta con un aviso.

## Dependencia

`electron-updater` 6.8.11 (MIT), del mismo proyecto que `electron-builder`, que ya genera el
instalador. Es la librería estándar de actualización de Electron: comprueba la huella y permite la
descarga diferencial (blockmap) y la instalación NSIS silenciosa.
