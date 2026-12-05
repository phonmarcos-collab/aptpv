# APTPV — Memoria del TPV

A 5 de diciembre de 2026. Versión editable en Claude: [APTPV — Memoria del TPV](https://claude.ai/artifact/AVKbA1gheEhZatCYxbao2F).

## Resumen

APTPV es el terminal punto de venta de ALEDEPOV: aplicación de escritorio para Windows (1.4.0, con
actualización automática) que abre el TPV del panel ALEDEPOV. ALEDEPOV es el programa; PHONMARCOS,
S.L. es la empresa que lo usa en tienda.

- **Repositorios:** este (`phonmarcos-collab/aptpv`, la aplicación de escritorio) y
  `phonmarcos-collab/aledepov-platform` (pantallas del TPV, API de ventas y caja, base de datos,
  servidor).
- **Estado:** TPV dado por concluido por el titular; últimos PR del monorepo #136 y #137.
- **Servidor:** VPS `194.164.162.248`, `/srv/aledepov/aledepov-platform`, Docker Compose con Caddy.
- **Siguientes módulos** (orden de las imágenes): Stock de características (Talla y Color), Albarán,
  Comisiones mensuales.

## Arquitectura

APTPV no guarda datos: carga el panel del servidor por HTTPS; el panel solo habla con la API, la única
que toca PostgreSQL.

| Pieza | Dónde | Qué hace |
| --- | --- | --- |
| APTPV (Electron) | este repositorio | Ventana, impresión directa, actualización automática, vista simyo, botones de ventana |
| Caddy | aledepov-platform `infra/caddy` | HTTPS del panel y `/descargas/aptpv/` (actualizaciones) |
| Panel Next.js | aledepov-platform `apps/admin` | Pantallas del TPV en `/tpv/tienda` |
| API NestJS | aledepov-platform `apps/api` | Ventas, caja, catálogo, reservas (`/v1`) |
| PostgreSQL 17 | aledepov-platform `packages/database` | Fuente de verdad, migraciones 001–050 |

## Flujo de inicio

1. **Pantalla de inicio**; desde la 1.4.0 busca e instala aquí las actualizaciones.
2. **Acceso «AP»** (dependiente y contraseña): la única verificación. Equipo de confianza dado de alta
   una vez, en el primer arranque, por el encargado. Se vuelve a pedir tras 5 minutos sin actividad.
3. **Apertura de terminal** sobre el TPV vacío: efectivo inicial escrito o con desglose; «Abrir e
   imprimir», «Abrir», «Salir».
4. **TPV principal**: al abrir, las subfamilias.

**Caja cerrada:** logo de ALEDEPOV de fondo, aviso en globo abajo a la derecha, «Abrir caja»; los
botones del menú lateral no abren nada. «Bloquear» y ✕ siguen funcionando.

## Pantalla principal

| Zona | Qué hay |
| --- | --- |
| Barra superior | Bloquear, «APTPV - terminal - ALEDEPOV - año», minimizar, maximizar, ✕ |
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
| #137 | APTPV 1.4.0: actualización automática; publicación por CI | — |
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
| #120 | Aplicación APTPV y equipo de confianza | 046 |

Antes ya existían venta, cobro (efectivo, tarjeta, fraccionado, a plazos), vales, IMEI, señales,
importación DELSOL, ofertas y descuentos.

## Aplicación de escritorio

| Versión | Cambios |
| --- | --- |
| 1.4.0 | Actualización automática (electron-updater 6.8.11) |
| 1.3.0 | Recuadro simyo (vista aislada), minimizar y maximizar |
| 1.2.0 | Nombre APTPV (antes «ALEDEPOV TPV»); datos en `%APPDATA%\ALEDEPOV TPV`, appId `es.aledepov.tpv` |

Actualización y publicación: ver [APTPV-ACTUALIZACIONES.md](APTPV-ACTUALIZACIONES.md).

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

- [ ] Actualizar el servidor; ejecutar `actualizaciones-aptpv.sh`; guardar los secretos `APTPV_SSH_*`
      (en este repositorio); instalar la 1.4.0.
- [ ] Fase 2: llevar las pantallas del TPV a este repositorio como aplicación propia (decisión pendiente).
- [ ] Talla y Color, Albarán, Comisiones mensuales.
- [ ] Reservas web: qué web y autorización.
- [ ] Certificado de firma de código (recomendado).
