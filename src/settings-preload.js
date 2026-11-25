"use strict";

const { contextBridge, ipcRenderer } = require("electron");

/** Solo para la ventana local de configuración (settings.html). */
contextBridge.exposeInMainWorld("tpvSettings", {
  load: () => ipcRenderer.invoke("aledepov:settings:get"),
  save: (next) => ipcRenderer.invoke("aledepov:settings:save", next),
  close: () => ipcRenderer.send("aledepov:settings:close"),
});
