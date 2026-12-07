# Actualización automática de APTPV

> El script del servidor y la configuración de Caddy viven en `aledepov-platform` (`infra/`), porque son del servidor; los secretos `APTPV_SSH_*` se guardan en **este** repositorio.

Decisión del titular (2026-12-05): **APTPV se actualiza sola**, sin descargar ni instalar versiones
a mano.

## Qué se actualiza y cómo

| Cambio | Cómo llega a la tienda |
|---|---|
| Pantallas del TPV, botones, impresión, Gestión… (el panel) | Al **actualizar el servidor**. APTPV carga el panel desde el servidor: no hay que reinstalar nada. |
| La aplicación de escritorio en sí (este repositorio: ventana, recuadro web, impresión directa…) | **Sola, al abrir APTPV** (desde la 1.4.0). |

Al abrir APTPV, la pantalla de inicio busca una versión nueva en
`https://<panel>/descargas/aptpv/latest.yml`. Si la hay:

1. muestra «Actualizando APTPV a la versión X · NN %»;
2. la descarga, la instala en silencio;
3. y vuelve a abrir APTPV.

Al arrancar no hay ninguna venta en curso. Sin conexión o sin servidor de actualizaciones, sigue con
la versión instalada.

Mientras APTPV está abierta, comprueba cada 4 horas y deja la versión descargada. Se instala al
cerrar APTPV, o antes desde el menú de la pantalla de acceso → «Comprobar actualizaciones» →
«Reiniciar y actualizar».

> **La 1.4.0 se instala una última vez a mano.** Las versiones anteriores no saben actualizarse
> solas.

## Puesta en marcha (una vez)

1. **Servidor**, como root:
   ```bash
   bash /srv/aledepov/aledepov-platform/infra/deploy/actualizaciones-aptpv.sh 194.164.162.248
   ```
   - Crea `/srv/aledepov/descargas/aptpv` y la cuenta `aptpv-pub`.
   - Esa cuenta solo puede subir archivos a esa carpeta: SFTP encerrado (chroot), sin shell ni reenvíos.
   - Muestra tres valores para el paso 2. La clave privada se borra del servidor.
2. **GitHub** → repositorio → *Settings → Secrets and variables → Actions → New repository secret*.
   Crea `APTPV_SSH_HOST`, `APTPV_SSH_KNOWN_HOSTS` y `APTPV_SSH_KEY` con lo que mostró el script.
   - La clave privada va **solo** ahí: nunca en el chat, en el correo ni en Git.
   - En `APTPV_SSH_KEY` copia la clave **entera**, desde `-----BEGIN OPENSSH PRIVATE KEY-----` hasta
     `-----END OPENSSH PRIVATE KEY-----`, ambas incluidas. Si al pegarla se juntan las líneas, no
     importa: la publicación la recompone. Si falta un trozo, falla con «no es una clave válida»: vuelve
     a ejecutar el script y guarda la clave nueva.
3. **Actualiza el servidor** con el comando de siempre: Caddy pasa a servir `/descargas/aptpv/`.
4. **Instala APTPV 1.4.0** en cada equipo, por última vez a mano.

Desde entonces, cada cambio de este repositorio que entra en `main` sigue este camino:

1. Se compila en GitHub Actions («TPV de escritorio (Windows)»).
2. Se publica en el servidor.
3. Los equipos se actualizan al abrir APTPV.

Para publicar, sube la versión en `package.json`: los equipos solo instalan
versiones más altas que la suya.

## Seguridad

- **Origen.** Siempre el panel configurado en el equipo, por HTTPS (obligatorio en `config.js`).
- **Integridad.** El manifiesto lleva la huella SHA-512 del instalador; `electron-updater` la
  comprueba antes de instalar.
- **Firma de código.** El instalador **no está firmado** con certificado de código. Hasta que lo esté,
  la confianza recae en el servidor HTTPS y en la cuenta `aptpv-pub`. Quien pudiera escribir en
  `/srv/aledepov/descargas/aptpv` podría repartir un instalador a los equipos.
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
