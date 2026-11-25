"use strict";

/**
 * Configuración de este equipo (no secreta): dirección del servidor, impresora de tickets y
 * preferencias de pantalla. Se guarda en %APPDATA%\ALEDEPOV TPV\config.json. Nunca contiene
 * contraseñas: la sesión la gestiona el panel con sus cookies, como en el navegador.
 */
const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");

const DEFAULTS = Object.freeze({
  url: "https://panel.aledepov.es",
  printer: "",
  silentPrint: true,
  fullscreen: true,
  monitorOnSecondScreen: true,
});

const file = () => path.join(app.getPath("userData"), "config.json");

/** Solo HTTPS (o http://localhost para pruebas). Devuelve el origen normalizado o null. */
function validUrl(value) {
  try {
    const u = new URL(String(value).trim());
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return null;
    return u.origin;
  } catch {
    return null;
  }
}

function clean(raw) {
  const c = { ...DEFAULTS };
  if (raw && typeof raw === "object") {
    c.url = validUrl(raw.url) ?? DEFAULTS.url;
    c.printer = typeof raw.printer === "string" ? raw.printer.slice(0, 200) : "";
    c.silentPrint = raw.silentPrint !== false;
    c.fullscreen = raw.fullscreen !== false;
    c.monitorOnSecondScreen = raw.monitorOnSecondScreen !== false;
  }
  return c;
}

let cache = null;

function get() {
  if (cache) return cache;
  try {
    cache = clean(JSON.parse(fs.readFileSync(file(), "utf8")));
  } catch {
    cache = { ...DEFAULTS };
  }
  // --url=https://… (instalación de pruebas) tiene prioridad sobre el archivo.
  const arg = process.argv.find((a) => a.startsWith("--url="));
  const fromArg = arg ? validUrl(arg.slice(6)) : null;
  if (fromArg) cache = { ...cache, url: fromArg };
  return cache;
}

function save(next) {
  const c = clean({ ...get(), ...next });
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(c, null, 2));
  cache = c;
  return c;
}

module.exports = { DEFAULTS, get, save, validUrl };
