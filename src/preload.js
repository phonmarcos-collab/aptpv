"use strict";

/**
 * Puente mínimo entre el panel y la aplicación de escritorio (contextIsolation + sandbox):
 * - window.print() del panel se sustituye por la impresión de la aplicación: los tickets (80 mm)
 *   y el justificante del cajón salen sin diálogo por la impresora de tickets; el resto de
 *   documentos (A4) abre el diálogo de impresión para elegir impresora.
 * - Al terminar se emite «afterprint», como hace el navegador.
 * No se expone nada más al panel.
 */
const { contextBridge, ipcRenderer, webFrame } = require("electron");

contextBridge.exposeInMainWorld("aledepovDesktop", {
  print: (kind) => ipcRenderer.invoke("aledepov:print", kind === "ticket" ? "ticket" : "document"),
  openSettings: () => ipcRenderer.send("aledepov:settings"),
  retry: () => ipcRenderer.send("aledepov:retry"),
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
