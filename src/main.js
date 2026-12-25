"use strict";

/**
 * TPVAP (antes APTPV y ALEDEPOV TPV) para Windows (Electron). Abre TPV → Tienda del panel de ALEDEPOV a pantalla completa.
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
const fs = require("node:fs");
const path = require("node:path");
const {
  app,
  BrowserWindow,
  Menu,
  WebContentsView,
  dialog,
  ipcMain,
  screen: displays,
  session,
  shell,
} = require("electron");
const config = require("./config");

// Datos de este equipo (configuración, impresora emparejada, credencial del equipo de confianza):
// %APPDATA%\TPVAP desde la 1.5.3 (decisión del titular, 2026-12-24: aptpv pasa a tpvap). Hasta la
// 1.5.2 estaban en %APPDATA%\APTPV: la primera vez se renombra la carpeta, antes de que Electron
// abra nada en ella, y no se pierde nada. Si no se puede renombrar (abierta por otro proceso,
// permisos…), se sigue usando la antigua y se reintenta en el próximo arranque.
function dataDir() {
  const base = app.getPath("appData");
  const dir = path.join(base, "TPVAP");
  const old = path.join(base, "APTPV");
  if (!fs.existsSync(dir) && fs.existsSync(old)) {
    try {
      fs.renameSync(old, dir);
    } catch {
      return old;
    }
  }
  return dir;
}
app.setPath("userData", dataDir());

const ICON = path.join(__dirname, "..", "build", "icon.png");
const PRELOAD = path.join(__dirname, "preload.js");
const updater = require("./updater");
const rawPrint = require("./raw-print");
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

/** Segunda pantalla, si existe y está activado «2º monitor en la segunda pantalla». */
function secondDisplay() {
  if (!config.get().monitorOnSecondScreen) return null;
  const primary = displays.getPrimaryDisplay();
  return displays.getAllDisplays().find((d) => d.id !== primary.id) ?? null;
}

/** Solo el panel: cualquier otra dirección se abre fuera (o se bloquea). */
function guard(wc) {
  // Las páginas locales (sin conexión, configuración) se cargan desde aquí con loadFile, no
  // navegando: el panel nunca puede ir a file:// ni a otro sitio, tampoco por redirección.
  const keepInPanel = (event, url) => {
    if (sameOrigin(url)) return;
    event.preventDefault();
    openExternal(url);
  };
  wc.on("will-navigate", keepInPanel);
  wc.on("will-redirect", keepInPanel);
  wc.setWindowOpenHandler(({ url }) => {
    if (!sameOrigin(url)) {
      openExternal(url);
      return { action: "deny" };
    }
    const monitor = new URL(url).pathname.startsWith("/tpv/monitor") && secondDisplay() !== null;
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
    // 2º monitor: a la segunda pantalla, a pantalla completa. Con una sola pantalla (o la
    // opción desactivada) queda como ventana normal, para no tapar el TPV.
    const second = secondDisplay();
    if (!second) return;
    child.setBounds(second.bounds);
    child.setFullScreen(true);
  });
}

// Recuadro web del TPV (decisión del titular, 2026-12-05): la página «Tarifas Móvil» de simyo bajo el
// teclado numérico. simyo prohíbe mostrarse dentro de otra página (X-Frame-Options: SAMEORIGIN), así
// que no es un iframe del panel: es una vista propia de la aplicación, encima del recuadro que el panel
// reserva. Va aislada: sesión separada (sin cookies del panel), sin preload ni Node, sin permisos ni
// descargas, y solo navega por https://*.simyo.es (lo demás se abre en el navegador). La dirección es
// fija aquí: el panel solo indica dónde va el recuadro, nunca qué se carga.
// Ofertas de operadores (decisión del titular, 2026-12-07): pestañas Simyo, O2 y Jazztel. Las
// direcciones y los dominios son fijos aquí: el panel solo elige cuál de los tres.
const WEB_SITES = Object.freeze({
  simyo: { url: "https://www.simyo.es/tarifas-movil.html", domain: "simyo.es" },
  o2: { url: "https://o2online.es/movil/", domain: "o2online.es" },
  jazztel: { url: "https://www.jazztel.com/tarifas-movil.html", domain: "jazztel.com" },
});
let webPanel = null;
let webSite = "simyo";

function webPanelAllowed(url) {
  try {
    const u = new URL(url);
    const { domain } = WEB_SITES[webSite];
    return u.protocol === "https:" && (u.hostname === domain || u.hostname.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

function ensureWebPanel() {
  if (webPanel || !main) return webPanel;
  const ses = session.fromPartition("persist:web-simyo");
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on("will-download", (event) => event.preventDefault());
  webPanel = new WebContentsView({
    webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  const wc = webPanel.webContents;
  const keepInSimyo = (event, url) => {
    if (webPanelAllowed(url)) return;
    event.preventDefault();
    openExternal(url);
  };
  wc.on("will-navigate", keepInSimyo);
  wc.on("will-redirect", keepInSimyo);
  wc.setWindowOpenHandler(({ url }) => {
    if (webPanelAllowed(url)) void wc.loadURL(url);
    else openExternal(url);
    return { action: "deny" };
  });
  webPanel.setVisible(false);
  main.contentView.addChildView(webPanel);
  void wc.loadURL(WEB_SITES[webSite].url);
  return webPanel;
}

function hideWebPanel() {
  webPanel?.setVisible(false);
}

ipcMain.on("aledepov:webpanel", (event, rect, site) => {
  if (!main || event.sender !== main.webContents || !sameOrigin(event.senderFrame?.url ?? "")) return;
  // Pestaña elegida en el panel (Simyo, O2, Jazztel): solo una de las tres conocidas.
  if (typeof site === "string" && Object.hasOwn(WEB_SITES, site) && site !== webSite) {
    webSite = site;
    if (webPanel) void webPanel.webContents.loadURL(WEB_SITES[site].url);
  }
  if (rect === null || typeof rect !== "object") return hideWebPanel();
  const nums = [rect.x, rect.y, rect.width, rect.height];
  if (!nums.every((n) => typeof n === "number" && Number.isFinite(n))) return hideWebPanel();
  // Coordenadas CSS del panel → píxeles de la ventana (zoom), dentro del área de la ventana.
  const zoom = main.webContents.getZoomFactor();
  const [cw, ch] = main.getContentSize();
  const x = Math.max(0, Math.min(cw, Math.round(rect.x * zoom)));
  const y = Math.max(0, Math.min(ch, Math.round(rect.y * zoom)));
  const width = Math.max(0, Math.min(cw - x, Math.round(rect.width * zoom)));
  const height = Math.max(0, Math.min(ch - y, Math.round(rect.height * zoom)));
  if (width < 40 || height < 40) return hideWebPanel();
  const view = ensureWebPanel();
  if (!view) return;
  view.setBounds({ x, y, width, height });
  view.setVisible(true);
});

// Minimizar y maximizar desde la barra del TPV (decisión del titular, 2026-12-05): TPVAP suele ir a
// pantalla completa, sin los botones de Windows. «Maximizar» alterna entre ventana y maximizada (o
// pantalla completa → ventana).
ipcMain.on("aledepov:window", (event, action) => {
  if (!main || event.sender !== main.webContents || !sameOrigin(event.senderFrame?.url ?? "")) return;
  if (action === "minimize") main.minimize();
  else if (action === "maximize") {
    if (main.isFullScreen()) main.setFullScreen(false);
    else if (main.isMaximized()) main.unmaximize();
    else main.maximize();
  }
});

// «Comprobar actualizaciones» (menú de la pantalla de acceso): busca y descarga en segundo plano;
// «Reiniciar y actualizar» instala ya la versión descargada.
ipcMain.handle("aledepov:update:check", (event) => {
  if (!main || event.sender !== main.webContents || !sameOrigin(event.senderFrame?.url ?? "")) return null;
  return updater.checkInBackground(config.get().url);
});
ipcMain.handle("aledepov:update:install", (event) => {
  if (!main || event.sender !== main.webContents || !sameOrigin(event.senderFrame?.url ?? "")) return false;
  return updater.installNow();
});

function showOffline(reason) {
  void main?.loadFile(path.join(__dirname, "offline.html"), {
    query: { url: config.get().url, error: String(reason ?? "") },
  });
}

/* ------------------------------------------------------------- pantalla de inicio */

// Pantalla de inicio (src/splash.html) mientras se conecta con el panel, como la de un programa de
// escritorio. Se ve al menos SPLASH_MIN_MS (4 s, decisión del titular 2026-12-16: antes pasaba demasiado rápido) y como mucho SPLASH_MAX_MS (si el panel tarda, se muestra
// la ventana principal igualmente, con su propio estado de carga o la página «Sin conexión»).
const SPLASH_MIN_MS = 4000;
const SPLASH_MAX_MS = 15000;
let splash = null;
let splashSince = 0;

function createSplash() {
  splashSince = Date.now();
  splash = new BrowserWindow({
    width: 840,
    height: 600,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    skipTaskbar: false,
    alwaysOnTop: true,
    backgroundColor: "#061326",
    title: "TPVAP",
    icon: ICON,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, javascript: true },
  });
  guard(splash.webContents);
  splash.once("ready-to-show", () => splash?.show());
  splash.on("closed", () => {
    splash = null;
  });
  void splash.loadFile(path.join(__dirname, "splash.html"), { query: { v: app.getVersion() } });
  setTimeout(() => revealMain(true), SPLASH_MAX_MS);
}

function splashStatus(text) {
  if (!splash || splash.isDestroyed()) return;
  void splash.webContents
    .executeJavaScript(`document.getElementById("estado").textContent = ${JSON.stringify(text)};`)
    .catch(() => {});
}

function revealMain(force = false) {
  if (!main || main.isDestroyed()) return;
  const wait = force ? 0 : Math.max(0, SPLASH_MIN_MS - (Date.now() - splashSince));
  setTimeout(() => {
    if (!main || main.isDestroyed()) return;
    if (!main.isVisible()) main.show();
    if (splash && !splash.isDestroyed()) splash.close();
  }, wait);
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
    title: "TPVAP",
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
  main.once("ready-to-show", () => revealMain());
  main.webContents.once("did-start-loading", () => splashStatus("Conectando con el panel"));
  main.webContents.once("dom-ready", () => splashStatus("Abriendo el TPV"));
  main.webContents.on("did-fail-load", (_e, code, description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) showOffline(description);
  });
  // «Pedir confirmación de cierre» (Opciones → Apariencia): el panel bloquea la descarga y Electron,
  // sin este manejador, cancelaría el cierre en silencio. Se pregunta con un diálogo nativo.
  main.webContents.on("will-prevent-unload", (event) => {
    const choice = dialog.showMessageBoxSync(main, {
      type: "question",
      buttons: ["Cerrar", "Cancelar"],
      defaultId: 1,
      cancelId: 1,
      title: "TPVAP",
      message: "¿Quieres cerrar TPVAP?",
    });
    if (choice === 0) event.preventDefault();
  });
  // El recuadro web se oculta al cambiar de página o si el panel se cae; el TPV lo vuelve a pedir.
  main.webContents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) hideWebPanel();
  });
  main.webContents.on("render-process-gone", hideWebPanel);
  main.on("closed", () => {
    main = null;
    webPanel = null;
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
  // Solo los dispositivos que el dependiente eligió en la lista (no todos los del equipo): así
  // la impresora, el visor y la balanza no se confunden entre sí.
  ses.setDevicePermissionHandler(
    (details) =>
      sameOrigin(details.origin) &&
      (details.deviceType === "serial" || details.deviceType === "usb") &&
      config.isAllowedDevice(details.deviceType, details.device),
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
      .then(({ response }) => {
        const port = response < ports.length ? ports[response] : null;
        if (port) config.allowDevice("serial", port, labels[response]);
        callback(port ? port.portId : "");
      });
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
      .then(({ response }) => {
        const device = response < devices.length ? devices[response] : null;
        if (device) config.allowDevice("usb", device, labels[response]);
        callback(device ? device.deviceId : undefined);
      });
  });
}

/* ------------------------------------------------------------------------- impresión */

// Impresora de tickets configurada en el panel (panel → Configuración → Impresora; decisión del
// titular, 2026-12-07). Prevalece sobre la de este equipo; vacía = la de este equipo (Ctrl+Mayús+S).
let panelPrinter = null;
ipcMain.on("aledepov:printer", (event, p) => {
  if (!main || event.sender !== main.webContents || !sameOrigin(event.senderFrame?.url ?? "")) return;
  if (!p || typeof p !== "object") return;
  const name = typeof p.name === "string" ? p.name.trim().slice(0, 200) : "";
  panelPrinter = { name, silent: p.silent !== false };
});

// Envío en crudo (ESC/POS) a la impresora de tickets de Windows por su cola (modo RAW): abre el cajón
// con los códigos configurados en el panel aunque el controlador tenga ocupado el USB (raw-print.js).
ipcMain.handle("aledepov:raw", async (event, req) => {
  if (!main || event.sender !== main.webContents || !sameOrigin(event.senderFrame?.url ?? "")) {
    return { ok: false, reason: "origen no permitido" };
  }
  const bytes = req && Array.isArray(req.bytes) ? req.bytes : null;
  if (!rawPrint.validBytes(bytes)) return { ok: false, reason: "Códigos no válidos" };
  const asked = req && typeof req.printerName === "string" ? req.printerName.trim().slice(0, 200) : "";
  const name = asked || panelPrinter?.name || config.get().printer;
  return rawPrint.sendRaw(name, bytes);
});

ipcMain.handle("aledepov:print", async (event, kind) => {
  if (!sameOrigin(event.sender.getURL())) return { ok: false, reason: "origen no permitido" };
  const c = config.get();
  const ticket = kind === "ticket";
  const printerName = panelPrinter?.name || c.printer;
  const silent = ticket && (panelPrinter ? panelPrinter.silent : c.silentPrint);
  const print = (opts) =>
    new Promise((resolve) => event.sender.print(opts, (ok, reason) => resolve({ ok, reason: ok ? null : reason })));
  const result = await print({
    silent,
    printBackground: true,
    ...(ticket && printerName ? { deviceName: printerName } : {}),
    ...(ticket ? { margins: { marginType: "none" } } : {}),
  });
  // La impresión sin diálogo falló (impresora apagada, renombrada o sin papel): se avisa y se
  // ofrece imprimir eligiendo la impresora, para que el ticket no se pierda sin que nadie lo sepa.
  if (!result.ok && silent && result.reason !== "cancelled") {
    const owner = BrowserWindow.fromWebContents(event.sender) ?? main;
    const { response } = await dialog.showMessageBox(owner, {
      type: "error",
      title: "No se pudo imprimir",
      message: "No se pudo imprimir el ticket en la impresora de tickets.",
      detail: `${result.reason ?? "Error desconocido"}. Revisa que esté encendida y con papel, y que el nombre coincida con el de Windows (panel → Configuración → Impresora, o Configuración de este equipo: Ctrl+Mayús+S).`,
      buttons: ["Imprimir eligiendo la impresora", "Cancelar"],
      cancelId: 1,
      noLink: true,
    });
    if (response === 0) return print({ silent: false, printBackground: true });
  }
  return result;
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
          { label: "Ir al TPV", accelerator: "Ctrl+Home", click: () => void main?.loadURL(startUrl()) },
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

// El panel reconoce la aplicación (y no el navegador) por este sufijo del agente de usuario: el TPV
// solo se abre aquí (decisión del titular, 2026-12-04). No es una credencial: la API autoriza por permisos.
app.userAgentFallback = `${app.userAgentFallback} ALEDEPOV-TPV/${app.getVersion()}`;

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
    createSplash();
    // Actualización automática al abrir (ver updater.js): si hay versión nueva se instala y TPVAP se
    // vuelve a abrir; si no (o sin conexión), sigue como siempre.
    void updater.updateAtStartup(config.get().url, splashStatus).then((installing) => {
      if (installing) return;
      createMain();
      updater.startBackgroundChecks(() => config.get().url);
    });
  });
  app.on("window-all-closed", () => app.quit());
}
