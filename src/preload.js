"use strict";

/**
 * Puente mínimo entre el panel y la aplicación de escritorio (contextIsolation + sandbox):
 * - window.print() del panel se sustituye por la impresión de la aplicación: los tickets (80 mm)
 *   y el justificante del cajón salen sin diálogo por la impresora de tickets; el resto de
 *   documentos (A4) abre el diálogo de impresión para elegir impresora.
 * - Al terminar se emite «afterprint», como hace el navegador.
 * - windowControl("minimize"|"maximize"): botones de la barra del TPV.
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
  // Actualizaciones: comprobar (y descargar en segundo plano) e instalar ya la descargada.
  checkUpdates: () => ipcRenderer.invoke("aledepov:update:check"),
  installUpdate: () => ipcRenderer.invoke("aledepov:update:install"),
  // Recuadro web del TPV: solo la posición (o null para ocultarlo); la dirección la fija la aplicación.
  webPanel: (rect) =>
    ipcRenderer.send(
      "aledepov:webpanel",
      rect && typeof rect === "object"
        ? { x: Number(rect.x), y: Number(rect.y), width: Number(rect.width), height: Number(rect.height) }
        : null,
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
