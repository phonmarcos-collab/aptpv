"use strict";

/**
 * ALEDEPOV TPV para Windows (Electron). Abre TPV → Tienda del panel de ALEDEPOV a pantalla completa.
 * No guarda datos de negocio en el equipo: todo sigue en el servidor (una sola base de datos).
 *
 * Lo que añade frente al navegador:
 * - Tickets y justificante del cajón sin diálogo por la impresora de tickets elegida (el cajón
 *   conectado a la impresora se abre con el controlador al imprimir).
 * - Puerto serie y USB (impresora, visor, balanza) sin el selector del navegador: se elige en una
 *   lista y el permiso queda concedido solo para el panel.
 * - El 2º monitor se abre en la segunda pantalla, a pantalla completa.
 * - Solo navega por el panel; los enlaces externos se abren en el navegador del sistema.
 *
 * Atajos: F5 recarga, F11 pantalla completa, Ctrl+Mayús+S configuración de este equipo.
 */
const path = require("node:path");
const { app, BrowserWindow, Menu, dialog, ipcMain, screen: displays, session, shell } = require("electron");
const config = require("./config");

const ICON = path.join(__dirname, "..", "build", "icon.png");
const PRELOAD = path.join(__dirname, "preload.js");
let main = null;
let settings = null;

const sameOrigin = (url) => {
  try {
    return new URL(url).origin === config.get().url;
  } catch {
    return false;
  }
};

const startUrl = () => new URL("/tpv/tienda", config.get().url).toString();

function openExternal(url) {
  try {
    if (new URL(url).protocol === "https:") void shell.openExternal(url);
  } catch {
    // Dirección no válida: se ignora.
  }
}

/** Solo el panel: cualquier otra dirección se abre fuera (o se bloquea). */
function guard(wc) {
  wc.on("will-navigate", (event, url) => {
    if (sameOrigin(url) || url.startsWith("file://")) return;
    event.preventDefault();
    openExternal(url);
  });
  wc.setWindowOpenHandler(({ url }) => {
    if (!sameOrigin(url)) {
      openExternal(url);
      return { action: "deny" };
    }
    const monitor = new URL(url).pathname.startsWith("/tpv/monitor");
    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        autoHideMenuBar: true,
        backgroundColor: "#ffffff",
        icon: ICON,
        frame: !monitor,
        webPreferences: { preload: PRELOAD, contextIsolation: true, sandbox: true, nodeIntegration: false },
      },
    };
  });
  wc.on("did-create-window", (child, { url }) => {
    guard(child.webContents);
    if (!new URL(url).pathname.startsWith("/tpv/monitor")) return;
    // 2º monitor: a la segunda pantalla, a pantalla completa.
    const primary = displays.getPrimaryDisplay();
    const second = displays.getAllDisplays().find((d) => d.id !== primary.id);
    if (second && config.get().monitorOnSecondScreen) child.setBounds(second.bounds);
    child.setFullScreen(true);
  });
}

function showOffline(reason) {
  void main?.loadFile(path.join(__dirname, "offline.html"), {
    query: { url: config.get().url, error: String(reason ?? "") },
  });
}

function createMain() {
  const c = config.get();
  main = new BrowserWindow({
    width: 1366,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
    fullscreen: c.fullscreen,
    autoHideMenuBar: true,
    backgroundColor: "#061326",
    title: "ALEDEPOV TPV",
    icon: ICON,
    show: false,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  guard(main.webContents);
  main.once("ready-to-show", () => main.show());
  main.webContents.on("did-fail-load", (_e, code, description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) showOffline(description);
  });
  main.on("closed", () => {
    main = null;
  });
  void main.loadURL(startUrl());
}

/* ------------------------------------------------------------ permisos y dispositivos */

function setupSession() {
  const ses = session.defaultSession;
  const allowedPermissions = new Set([
    "serial",
    "usb",
    "hid",
    "clipboard-sanitized-write",
    "fullscreen",
    "window-management",
  ]);
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    callback(sameOrigin(details.requestingUrl ?? wc.getURL()) && allowedPermissions.has(permission));
  });
  ses.setPermissionCheckHandler((_wc, permission, origin) => sameOrigin(origin) && allowedPermissions.has(permission));
  // Impresora, visor y balanza ya emparejados: el permiso se mantiene para el panel.
  ses.setDevicePermissionHandler(
    (details) => sameOrigin(details.origin) && ["serial", "usb"].includes(details.deviceType),
  );

  // Selector de puerto serie (Electron no trae el del navegador): lista para elegir.
  ses.on("select-serial-port", (event, ports, wc, callback) => {
    event.preventDefault();
    if (!sameOrigin(wc.getURL()) || ports.length === 0) {
      callback("");
      return;
    }
    const labels = ports.map((p) => `${p.displayName || "Puerto serie"} (${p.portName || p.portId})`);
    void dialog
      .showMessageBox(BrowserWindow.fromWebContents(wc) ?? main, {
        type: "question",
        title: "Elegir puerto",
        message: "Elige el puerto del dispositivo (impresora, visor o balanza):",
        buttons: [...labels, "Cancelar"],
        cancelId: labels.length,
        noLink: true,
      })
      .then(({ response }) => callback(response < ports.length ? ports[response].portId : ""));
  });
  ses.on("select-usb-device", (event, details, callback) => {
    event.preventDefault();
    const devices = details.deviceList ?? [];
    if (!sameOrigin(details.frame?.url ?? "") || devices.length === 0) {
      callback();
      return;
    }
    const labels = devices.map((d) => d.productName || `USB ${d.vendorId}:${d.productId}`);
    void dialog
      .showMessageBox(main, {
        type: "question",
        title: "Elegir dispositivo USB",
        message: "Elige la impresora USB:",
        buttons: [...labels, "Cancelar"],
        cancelId: labels.length,
        noLink: true,
      })
      .then(({ response }) => callback(response < devices.length ? devices[response].deviceId : undefined));
  });
}

/* ------------------------------------------------------------------------- impresión */

ipcMain.handle("aledepov:print", (event, kind) => {
  if (!sameOrigin(event.sender.getURL())) return { ok: false, reason: "origen no permitido" };
  const c = config.get();
  const ticket = kind === "ticket";
  return new Promise((resolve) => {
    event.sender.print(
      {
        silent: ticket && c.silentPrint,
        printBackground: true,
        ...(ticket && c.printer ? { deviceName: c.printer } : {}),
        ...(ticket ? { margins: { marginType: "none" } } : {}),
      },
      (ok, reason) => resolve({ ok, reason: ok ? null : reason }),
    );
  });
});

/* ------------------------------------------------------------------- configuración */

function openSettings() {
  if (settings) {
    settings.focus();
    return;
  }
  settings = new BrowserWindow({
    width: 560,
    height: 560,
    parent: main ?? undefined,
    modal: !!main,
    resizable: false,
    minimizable: false,
    autoHideMenuBar: true,
    title: "Configuración de este equipo",
    backgroundColor: "#0b1d38",
    icon: ICON,
    webPreferences: {
      preload: path.join(__dirname, "settings-preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  void settings.loadFile(path.join(__dirname, "settings.html"));
  settings.on("closed", () => {
    settings = null;
  });
}

ipcMain.handle("aledepov:settings:get", async (event) => {
  const printers = await event.sender.getPrintersAsync();
  return {
    config: config.get(),
    printers: printers.map((p) => ({ name: p.name, label: p.displayName || p.name, isDefault: p.isDefault })),
    version: app.getVersion(),
  };
});

ipcMain.handle("aledepov:settings:save", (_event, next) => {
  if (next && typeof next === "object" && next.url !== undefined && !config.validUrl(next.url)) {
    return { ok: false, error: "La dirección debe empezar por https:// (por ejemplo https://panel.aledepov.es)." };
  }
  const before = config.get().url;
  const saved = config.save(next ?? {});
  if (main) {
    main.setFullScreen(saved.fullscreen);
    if (saved.url !== before) void main.loadURL(startUrl());
  }
  return { ok: true, config: saved };
});

ipcMain.on("aledepov:settings", openSettings);
ipcMain.on("aledepov:retry", () => void main?.loadURL(startUrl()));
ipcMain.on("aledepov:settings:close", () => settings?.close());

/* -------------------------------------------------------------------------- menú */

function setupMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "TPV",
        submenu: [
          { label: "Ir a la Tienda", accelerator: "Ctrl+Home", click: () => void main?.loadURL(startUrl()) },
          { label: "Recargar", accelerator: "F5", click: () => main?.webContents.reload() },
          { label: "Pantalla completa", accelerator: "F11", click: () => main?.setFullScreen(!main.isFullScreen()) },
          { type: "separator" },
          { label: "Configuración de este equipo…", accelerator: "Ctrl+Shift+S", click: openSettings },
          { type: "separator" },
          { label: "Salir", accelerator: "Alt+F4", role: "quit" },
        ],
      },
      {
        label: "Edición",
        submenu: [
          { role: "undo" },
          { role: "redo" },
          { type: "separator" },
          { role: "cut" },
          { role: "copy" },
          { role: "paste" },
          { role: "selectAll" },
        ],
      },
    ]),
  );
}

/* ------------------------------------------------------------------------- arranque */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!main) return;
    if (main.isMinimized()) main.restore();
    main.focus();
  });
  app.on("web-contents-created", (_e, wc) => {
    // Nada de <webview> ni de ventanas ajenas al panel.
    wc.on("will-attach-webview", (event) => event.preventDefault());
  });
  app.whenReady().then(() => {
    app.setAppUserModelId("es.aledepov.tpv");
    setupSession();
    setupMenu();
    createMain();
  });
  app.on("window-all-closed", () => app.quit());
}
