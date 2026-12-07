"use strict";

/**
 * Envío de bytes en crudo (ESC/POS) a una impresora de Windows por su cola de impresión (modo RAW),
 * sin necesitar el USB: el controlador de la impresora sigue siendo el dueño del puerto, que es lo
 * que impide la «conexión directa» del navegador («USBDevice: Access denied»).
 *
 * Se usa para abrir el cajón portamonedas con los códigos configurados en el panel (decisión del
 * titular, 2026-12-07). Usa la API de impresión de Windows (winspool.drv) desde PowerShell, que viene
 * con Windows: sin dependencias nuevas. El nombre de la impresora y los bytes viajan en variables de
 * entorno del proceso hijo, nunca dentro del script, para que no se puedan inyectar órdenes.
 */
const { execFile } = require("node:child_process");

const SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$ProgressPreference = 'SilentlyContinue'",
  "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
  "try {",
  "Add-Type -TypeDefinition @'",
  "using System;",
  "using System.Runtime.InteropServices;",
  "public static class AptpvRaw {",
  "  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]",
  "  public class DOCINFO { public string pDocName; public string pOutputFile; public string pDataType; }",
  '  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]',
  "  public static extern bool OpenPrinter(string name, out IntPtr h, IntPtr d);",
  '  [DllImport("winspool.drv", SetLastError = true)] public static extern bool ClosePrinter(IntPtr h);',
  '  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]',
  "  public static extern int StartDocPrinter(IntPtr h, int level, DOCINFO di);",
  '  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndDocPrinter(IntPtr h);',
  '  [DllImport("winspool.drv", SetLastError = true)] public static extern bool StartPagePrinter(IntPtr h);',
  '  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndPagePrinter(IntPtr h);',
  '  [DllImport("winspool.drv", SetLastError = true)]',
  "  public static extern bool WritePrinter(IntPtr h, byte[] b, int n, out int written);",
  "  public static void Send(string name, byte[] bytes) {",
  "    IntPtr h;",
  '    if (!OpenPrinter(name, out h, IntPtr.Zero)) throw new Exception("No existe la impresora «" + name + "» en este equipo");',
  "    try {",
  '      DOCINFO di = new DOCINFO(); di.pDocName = "APTPV"; di.pDataType = "RAW";',
  '      if (StartDocPrinter(h, 1, di) == 0) throw new Exception("La impresora no acepta el envío");',
  "      try {",
  "        StartPagePrinter(h);",
  "        int written;",
  '        if (!WritePrinter(h, bytes, bytes.Length, out written)) throw new Exception("No se pudo enviar a la impresora");',
  "        EndPagePrinter(h);",
  "      } finally { EndDocPrinter(h); }",
  "    } finally { ClosePrinter(h); }",
  "  }",
  "}",
  "'@",
  "$bytes = [byte[]]($env:APTPV_RAW_BYTES -split ',' | ForEach-Object { [byte]$_ })",
  "[AptpvRaw]::Send($env:APTPV_RAW_PRINTER, $bytes)",
  "} catch {",
  // Solo el mensaje, en texto por la salida normal (los errores de PowerShell salen en CLIXML).
  "  $e = $_.Exception; while ($e.InnerException) { $e = $e.InnerException }",
  "  [Console]::Out.Write('APTPV-ERROR:' + $e.Message); exit 1",
  "}",
].join("\r\n");

const ENCODED = Buffer.from(SCRIPT, "utf16le").toString("base64");

/** Bytes válidos: 1 a 4096 enteros de 0 a 255. */
function validBytes(bytes) {
  return (
    Array.isArray(bytes) &&
    bytes.length >= 1 &&
    bytes.length <= 4096 &&
    bytes.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
  );
}

/** Envía los bytes a la impresora; resuelve { ok, reason }. */
function sendRaw(printerName, bytes) {
  return new Promise((resolve) => {
    if (process.platform !== "win32") return resolve({ ok: false, reason: "Solo disponible en Windows" });
    if (!printerName) return resolve({ ok: false, reason: "Falta el nombre de la impresora de tickets" });
    if (!validBytes(bytes)) return resolve({ ok: false, reason: "Códigos no válidos" });
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", ENCODED],
      {
        timeout: 20_000,
        windowsHide: true,
        env: { ...process.env, APTPV_RAW_PRINTER: printerName, APTPV_RAW_BYTES: bytes.join(",") },
      },
      (err, stdout) => {
        if (!err) return resolve({ ok: true, reason: null });
        // El script escribe «APTPV-ERROR:<mensaje>»; si no llegó (tiempo agotado…), un aviso general.
        const m = /APTPV-ERROR:(.*)/s.exec(String(stdout ?? ""));
        const reason = m ? m[1].trim() : err.killed ? "La impresora no respondió a tiempo" : "No se pudo enviar a la impresora";
        resolve({ ok: false, reason: reason.slice(0, 300) });
      },
    );
  });
}

module.exports = { sendRaw, validBytes };
