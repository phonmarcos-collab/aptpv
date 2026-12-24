"use strict";

/**
 * Actualización automática de TPVAP (decisión del titular, 2026-12-05): sin descargar ni instalar
 * versiones a mano.
 *
 * - Al abrir la aplicación, la pantalla de inicio busca una versión nueva en el servidor del panel
 *   (`https://<panel>/descargas/tpvap/latest.yml`; hasta la 1.5.2, /descargas/aptpv/). Si la hay, la descarga, la instala en silencio y
 *   vuelve a abrir TPVAP. Al arrancar no hay ninguna venta en curso.
 * - Mientras está abierta, comprueba cada 4 horas y la deja descargada: se instala al cerrar TPVAP.
 * - Sin conexión, sin servidor de actualizaciones o ante cualquier error: sigue con la versión actual.
 *
 * El origen es siempre el panel configurado en este equipo (https obligatorio, ver config.js); el
 * manifiesto lleva la huella SHA-512 del instalador, que electron-updater comprueba antes de instalar.
 * Mientras el instalador no esté firmado con certificado de código, la confianza recae en ese servidor
 * HTTPS (ver docs/TPVAP-ACTUALIZACIONES.md).
 */
const { app } = require("electron");

const STARTUP_CHECK_MS = 15_000;
const STARTUP_DOWNLOAD_MS = 10 * 60_000;
const BACKGROUND_EVERY_MS = 4 * 60 * 60_000;

let updater = null;
let state = { status: "idle", version: null, error: null };

function feedUrl(panelUrl) {
  return new URL("/descargas/tpvap/", panelUrl).toString();
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Tiempo de espera agotado")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** El actualizador solo existe en la aplicación instalada (no en desarrollo). */
function getUpdater(panelUrl) {
  if (!app.isPackaged) return null;
  if (!updater) {
    ({ autoUpdater: updater } = require("electron-updater"));
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = true;
    updater.allowDowngrade = false;
    updater.allowPrerelease = false;
    updater.logger = null;
    updater.on("update-downloaded", (info) => {
      state = { status: "ready", version: info.version, error: null };
    });
    updater.on("error", (err) => {
      state = { status: "error", version: state.version, error: String(err?.message ?? err) };
    });
  }
  updater.setFeedURL({ provider: "generic", url: feedUrl(panelUrl) });
  return updater;
}

/**
 * Al abrir: si hay versión nueva, la descarga (con el avance en la pantalla de inicio), la instala y
 * reinicia. Devuelve true si se está instalando (la aplicación va a cerrarse); false para seguir.
 */
async function updateAtStartup(panelUrl, onStatus) {
  const u = getUpdater(panelUrl);
  if (!u) return false;
  try {
    onStatus("Buscando actualizaciones");
    const result = await withTimeout(u.checkForUpdates(), STARTUP_CHECK_MS);
    if (!result?.isUpdateAvailable) return false;
    const version = result.updateInfo.version;
    onStatus(`Actualizando TPVAP a la versión ${version}`);
    const progress = (p) => onStatus(`Actualizando TPVAP a la versión ${version} · ${Math.floor(p.percent)} %`);
    u.on("download-progress", progress);
    try {
      await withTimeout(u.downloadUpdate(), STARTUP_DOWNLOAD_MS);
    } finally {
      u.off("download-progress", progress);
    }
    onStatus(`Instalando la versión ${version}`);
    // En silencio y volviendo a abrir TPVAP al terminar.
    setImmediate(() => u.quitAndInstall(true, true));
    return true;
  } catch {
    // Sin conexión o sin servidor de actualizaciones: sigue con la versión instalada.
    return false;
  }
}

/** Mientras está abierta: descarga en segundo plano; se instala al cerrar TPVAP. */
async function checkInBackground(panelUrl) {
  const u = getUpdater(panelUrl);
  if (!u) return { status: "dev", version: app.getVersion(), error: null };
  if (state.status === "ready" || state.status === "downloading") return state;
  try {
    state = { status: "checking", version: null, error: null };
    const result = await withTimeout(u.checkForUpdates(), STARTUP_CHECK_MS);
    if (!result?.isUpdateAvailable) {
      state = { status: "current", version: app.getVersion(), error: null };
      return state;
    }
    state = { status: "downloading", version: result.updateInfo.version, error: null };
    void u.downloadUpdate().catch((err) => {
      state = { status: "error", version: state.version, error: String(err?.message ?? err) };
    });
    return state;
  } catch (err) {
    state = { status: "error", version: null, error: String(err?.message ?? err) };
    return state;
  }
}

function startBackgroundChecks(getPanelUrl) {
  if (!app.isPackaged) return;
  setInterval(() => void checkInBackground(getPanelUrl()), BACKGROUND_EVERY_MS).unref?.();
}

/** Instalar ya la versión descargada (lo pide el dependiente desde el menú de acceso). */
function installNow() {
  if (updater && state.status === "ready") {
    setImmediate(() => updater.quitAndInstall(true, true));
    return true;
  }
  return false;
}

module.exports = { feedUrl, updateAtStartup, checkInBackground, startBackgroundChecks, installNow };
