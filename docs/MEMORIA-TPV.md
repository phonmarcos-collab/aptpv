# TPVAP — Memoria del TPV

A 24 de diciembre de 2026. Versión editable en Claude: [TPVAP — Memoria del TPV](https://claude.ai/artifact/AVKbA1gheEhZatCYxbao2F).

## Resumen

TPVAP (antes APTPV) es el terminal punto de venta de ALEDEPOV: aplicación de escritorio para Windows (1.5.2, con
actualización automática) que abre el TPV del panel ALEDEPOV. ALEDEPOV es el programa; PHONMARCOS,
S.L. es la empresa que lo usa en tienda.

- **Repositorios:** este (`phonmarcos-collab/tpvap`, la aplicación de escritorio) y
  `phonmarcos-collab/aledepov-platform` (pantallas del TPV, API de ventas y caja, base de datos,
  servidor).
- **Estado:** TPVAP 1.5.2 (20 de diciembre de 2026); en el monorepo, `main` en `761dab6` (PR #222).
- **Servidor:** VPS `194.164.162.248`, `/srv/aledepov/aledepov-platform`, Docker Compose con Caddy.
- **Siguiente módulo** (orden de las imágenes): Comisiones mensuales (forma de pago aplazada). Talla y
  Color y Albarán ya están en el TPV (#187 y #196).

## Arquitectura

TPVAP no guarda datos: carga el panel del servidor por HTTPS; el panel solo habla con la API, la única
que toca PostgreSQL.

| Pieza | Dónde | Qué hace |
| --- | --- | --- |
| TPVAP (Electron) | este repositorio | Ventana, impresión directa, actualización automática, vista simyo, botones de ventana |
| Caddy | aledepov-platform `infra/caddy` | HTTPS del panel y `/descargas/tpvap/` (actualizaciones) |
| Panel Next.js | aledepov-platform `apps/admin` | Pantallas del TPV en `/tpv/tienda` |
| API NestJS | aledepov-platform `apps/api` | Ventas, caja, catálogo, reservas (`/v1`) |
| PostgreSQL 17 | aledepov-platform `packages/database` | Fuente de verdad, migraciones 001–103 |

## Flujo de inicio

1. **Pantalla de inicio**; desde la 1.4.0 busca e instala aquí las actualizaciones; desde la 1.5.1 se ve
   al menos 4 segundos.
2. **Acceso «AP»** (dependiente y contraseña): la única verificación. Equipo de confianza dado de alta
   una vez, en el primer arranque, por el encargado; la segunda pantalla muestra los dependientes (#176). No
   se bloquea por inactividad (#140): solo con «Bloquear» o al cerrar TPVAP.
3. **Apertura de terminal** sobre el TPV vacío: efectivo inicial escrito o con desglose; «Abrir e
   imprimir», «Abrir», «Salir».
4. **TPV principal**: al abrir, las subfamilias.

**Caja cerrada:** logo de ALEDEPOV de fondo, aviso en globo abajo a la derecha, «Abrir caja»; los
botones del menú lateral no abren nada. «Bloquear» y ✕ siguen funcionando.

## Pantalla principal

| Zona | Qué hay |
| --- | --- |
| Barra superior | Bloquear, «TPVAP - terminal - ALEDEPOV - año», minimizar, maximizar, ✕ |
| Menú lateral | Tickets, Vales, Ingresos, Retiradas, Cobros, Abrir cajón, Consultas, + Opciones |
| Documento | Factura simplificada, fecha, número, vendedor, cliente; líneas con talla, color, cantidad, precio, Dto. 1 % y total |
| Fichas | Subfamilias al abrir (franja azul); «←» familias con TODAS (franja blanca); artículos (franja verde); ★ habituales |
| Columna derecha | Total, botones del ticket, teclado numérico, recuadro simyo «Tarifas Móvil» |

- Familias y subfamilias = categorías del catálogo (`parentId`); el importador DELSOL convierte la
  sección en familia y la familia en subfamilia.
- Más opciones sigue abierto mientras se opera; se cierra con clic fuera, Volver o Esc.
- Configuración y usuarios solo en el panel web. Lo que no existe: «Próximamente» o desactivado con su
  motivo.

## Funciones implementadas (aledepov-platform)

| PR | Función | Migración |
| --- | --- | --- |
| #137 | 1.4.0: actualización automática; publicación por CI | — |
| #136 | Minimizar y maximizar en todas las pantallas | — |
| #135 | Recuadro simyo, botones de ventana (1.3.0), imprimir apertura y cierre | — |
| #134 | Caja cerrada: logo, aviso en globo, menú bloqueado | — |
| #133 | Inicio con una sola verificación; familias, subfamilias y artículos | — |
| #132 | Tarifas de precios | 050 |
| #131 | Botones activados; configuración solo en el panel web | — |
| #130 | Pantalla principal como el modelo | — |
| #129 | Reservas (web cerrada sin autorización) | 049 |
| #128 | Duplicar documento y avanzar rollo | — |
| #127 | Selección de almacén | — |
| #126 | Ticket regalo sin precios | — |
| #125 | Reutilizar documento | — |
| #124 | Crear devolución y ventanas centradas | — |
| #123 | Cliente no habitual y observaciones | 047, 048 |
| #122 | Más opciones como el modelo | — |
| #121 | Seis botones; sin zona de búsqueda | — |
| #120 | Aplicación de escritorio y equipo de confianza | 046 |

Antes ya existían venta, cobro (efectivo, tarjeta, fraccionado, a plazos), vales, IMEI, señales,
importación DELSOL, ofertas y descuentos.

Del 7 al 20 de diciembre de 2026, el TPV recibió estos PR:

| PR | Función | Migración |
| --- | --- | --- |
| #213 | Canje del saldo de fidelización como forma de pago; acumulado en el ticket | 095 |
| #207 | Perfil del dependiente y ticket del punto de venta | — |
| #205 | Configuración del TPV: perfiles de acceso, terminales, turnos y puntos de venta | 091 |
| #197, #199 | «Asignar cliente»: aviso claro y alta si no existe | — |
| #196 | Tipo de documento «Albarán» | — |
| #191 | Ofertas 3x2 | 083 |
| #189 | Lote al vender artículos con «No vender sin serie/lote» | 081 |
| #187 | Talla y color al vender, con su EAN y stock de características | 080 |
| #178 | Prioridad del lector, mensaje emergente y ventas bajo costo | — |
| #176 | Dependientes en la pantalla de acceso; alta del equipo una sola vez | — |
| #143 | Cierre de caja con el efectivo esperado actual | — |
| #142 | Ofertas Simyo / O2 / Jazztel y cajón por la cola de Windows | — |
| #141 | Impresora del TPV guardada en el servidor | 052 |
| #140 | Sesión abierta hasta cerrar la aplicación | — |

## Aplicación de escritorio

| Versión | Cambios |
| --- | --- |
| 1.5.3 | aptpv pasa a tpvap: actualizaciones en `/descargas/tpvap/`, datos en `%APPDATA%\TPVAP` (renombra `%APPDATA%\APTPV`), secretos `TPVAP_SSH_*` |
| 1.5.2 | semver 7.8.6 en la actualización automática (corrige un ReDoS) |
| 1.5.1 | La pantalla de inicio se ve al menos 4 segundos |
| 1.5.0 | Nombre TPVAP (antes APTPV) e instalador `TPVAP-Setup-<versión>.exe`; mismo appId y carpeta `%APPDATA%\APTPV` |
| 1.4.3 | Cajón por la cola de Windows (RAW) con los códigos del panel; pestañas Simyo / O2 / Jazztel |
| 1.4.2 | Imprime con la impresora configurada en el panel (migración 052) |
| 1.4.1 | Icono sin el fondo negro |
| 1.4.0 | Actualización automática (electron-updater 6.8.11) |
| 1.3.0 | Recuadro simyo (vista aislada), minimizar y maximizar |
| 1.2.0 | Nombre APTPV (antes «ALEDEPOV TPV»); datos en `%APPDATA%\ALEDEPOV TPV`, appId `es.aledepov.tpv` |

Actualización y publicación: ver [TPVAP-ACTUALIZACIONES.md](TPVAP-ACTUALIZACIONES.md).

## Reglas del titular

- Pantallas iguales a las imágenes, con colores y marca de ALEDEPOV (azul, verde y blanco); nunca los de
  TPVSOL/DELSOL. No quitar nada sin pedirlo.
- Fusionar solo con «fusiona» y CI en verde. El servidor lo actualiza el titular.
- Sin despliegues, datos reales ni servicios externos sin autorización. Datos de PHONMARCOS solo por
  `/importar` en el servidor.
- Fiscal: VERI*FACTU, ventas de solo inserción, dinero NUMERIC, fechas UTC (vista Europe/Madrid). IVA
  exento, intracomunitario, exportación y RE: pendiente de la asesoría.
- Seguridad: sin secretos en Git ni en el chat; recuento de caja a ciegas.

## Pendientes

- [ ] Actualizar el servidor; ejecutar `actualizaciones-tpvap.sh`; guardar los secretos `TPVAP_SSH_*`
      (en este repositorio); instalar la 1.4.0.
- [ ] Fase 2: llevar las pantallas del TPV a este repositorio como aplicación propia (decisión pendiente).
- [x] Talla y Color y Albarán (#187, #196).
- [ ] Comisiones mensuales.
- [ ] Restablecer el presupuesto de GitHub Actions o activar el ejecutor propio (ADR-010 del monorepo):
      desde el 24 de diciembre de 2026 la CI no arranca.
- [ ] Reservas web: qué web y autorización.
- [ ] Certificado de firma de código (recomendado).
