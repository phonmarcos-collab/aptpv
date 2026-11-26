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

/** Dispositivos (serie o USB) que el dependiente eligió: solo esos ve el panel. */
function cleanDevices(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((d) => d && (d.type === "serial" || d.type === "usb") && typeof d.key === "string" && d.key.length <= 200)
    .slice(0, 20)
    .map((d) => ({ type: d.type, key: d.key, label: typeof d.label === "string" ? d.label.slice(0, 120) : "" }));
}

function clean(raw) {
  const c = { ...DEFAULTS, devices: [] };
  if (raw && typeof raw === "object") {
    c.url = validUrl(raw.url) ?? DEFAULTS.url;
    c.printer = typeof raw.printer === "string" ? raw.printer.slice(0, 200) : "";
    c.silentPrint = raw.silentPrint !== false;
    c.fullscreen = raw.fullscreen !== false;
    c.monitorOnSecondScreen = raw.monitorOnSecondScreen !== false;
    c.devices = cleanDevices(raw.devices);
  }
  return c;
}

/** Lo guardado en el archivo (sin la anulación de --url). */
let stored = null;

function readStored() {
  if (stored) return stored;
  try {
    stored = clean(JSON.parse(fs.readFileSync(file(), "utf8")));
  } catch {
    stored = clean({});
  }
  return stored;
}

/** --url=https://… (instalación de pruebas): solo para esta ejecución, nunca se guarda. */
function urlOverride() {
  const arg = process.argv.find((a) => a.startsWith("--url="));
  return arg ? validUrl(arg.slice(6)) : null;
}

function get() {
  const c = readStored();
  const override = urlOverride();
  return override ? { ...c, url: override } : c;
}

function save(next) {
  const patch = { ...next };
  // Si se ejecuta con --url y no se ha cambiado la dirección, no se guarda la de pruebas.
  const override = urlOverride();
  if (override && patch.url !== undefined && validUrl(patch.url) === override) delete patch.url;
  const c = clean({ ...readStored(), ...patch });
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(c, null, 2));
  stored = c;
  return get();
}

/** Clave estable de un dispositivo (fabricante, producto y número de serie o puerto). */
function deviceKey(type, d) {
  if (!d) return "";
  const id = d.serialNumber || (type === "serial" ? d.portName || d.portId : "") || "";
  return [type, d.vendorId ?? "", d.productId ?? "", id].join(":");
}

function allowDevice(type, d, label) {
  const key = deviceKey(type, d);
  if (!key) return;
  const devices = readStored().devices.filter((x) => x.key !== key);
  save({ devices: [...devices, { type, key, label }] });
}

function isAllowedDevice(type, d) {
  const key = deviceKey(type, d);
  return readStored().devices.some((x) => x.type === type && x.key === key);
}

module.exports = { DEFAULTS, allowDevice, get, isAllowedDevice, save, validUrl };
