"use strict";

/**
 * Puente mínimo entre el panel y la aplicación de escritorio (contextIsolation + sandbox):
 * - window.print() del panel se sustituye por la impresión de la aplicación: los tickets (80 mm)
 *   y el justificante del cajón salen sin diálogo por la impresora de tickets; el resto de
 *   documentos (A4) abre el diálogo de impresión para elegir impresora.
 * - Al terminar se emite «afterprint», como hace el navegador.
 * - windowControl("minimize"|"maximize"): botones de la barra del TPV.
 * - setPrinter({ name, silent }): impresora de tickets configurada en el panel.
 * - rawPrint(bytes, printerName?): bytes ESC/POS a la impresora de tickets (cajón).
 * - checkUpdates() / installUpdate(): actualización automática (ver updater.js).
 * - webPanel(rect|null): coloca u oculta el recuadro web del TPV (simyo, «Tarifas Móvil»).
 * No se expone nada más al panel.
 */
const { contextBridge, ipcRenderer, webFrame } = require("electron");

contextBridge.exposeInMainWorld("aledepovDesktop", {
  print: (kind) => ipcRenderer.invoke("aledepov:print", kind === "ticket" ? "ticket" : "document"),
  openSettings: () => ipcRenderer.send("aledepov:settings"),
  retry: () => ipcRenderer.send("aledepov:retry"),
  // Botones de la barra del TPV: minimizar y maximizar/restaurar la ventana.
  windowControl: (action) => ipcRenderer.send("aledepov:window", action === "minimize" ? "minimize" : "maximize"),
  // Impresora de tickets configurada en el panel (Configuración → Impresora): nombre en Windows y
  // si se imprime sin diálogo. Prevalece sobre la configuración de este equipo (Ctrl+Mayús+S).
  setPrinter: (p) =>
    ipcRenderer.send("aledepov:printer", {
      name: p && typeof p.name === "string" ? p.name.slice(0, 200) : "",
      silent: !(p && p.silent === false),
    }),
  // Envío en crudo (ESC/POS) a la impresora de tickets de Windows: apertura del cajón.
  rawPrint: (bytes, printerName) =>
    ipcRenderer.invoke("aledepov:raw", {
      bytes: Array.from(bytes ?? [], (b) => Number(b)).slice(0, 4096),
      printerName: typeof printerName === "string" ? printerName.slice(0, 200) : "",
    }),
  // Actualizaciones: comprobar (y descargar en segundo plano) e instalar ya la descargada.
  checkUpdates: () => ipcRenderer.invoke("aledepov:update:check"),
  installUpdate: () => ipcRenderer.invoke("aledepov:update:install"),
  // Recuadro web del TPV: solo la posición (o null para ocultarlo); la dirección la fija la aplicación.
  webPanel: (rect, site) =>
    ipcRenderer.send(
      "aledepov:webpanel",
      rect && typeof rect === "object"
        ? { x: Number(rect.x), y: Number(rect.y), width: Number(rect.width), height: Number(rect.height) }
        : null,
      typeof site === "string" ? site : undefined,
    ),
});

void webFrame.executeJavaScript(`(() => {
  const desktop = window.aledepovDesktop;
  if (!desktop || window.__aledepovPrint) return;
  window.__aledepovPrint = true;
  window.print = () => {
    const kind = document.querySelector("#ticket, #drawer-slip") ? "ticket" : "document";
    desktop.print(kind).finally(() => window.dispatchEvent(new Event("afterprint")));
  };
})();`);
