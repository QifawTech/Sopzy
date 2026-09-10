declare global {
  interface Navigator {
    serial: {
      requestPort(options?: { filters?: SerialPortFilter[] }): Promise<SerialPort>;
      getPorts(): Promise<SerialPort[]>;
    };
    bluetooth: {
      requestDevice(options: BluetoothRequestDeviceOptions): Promise<BluetoothDevice>;
    };
  }
  interface BluetoothRequestDeviceOptions {
    filters?: { services?: string[]; name?: string; namePrefix?: string }[];
    optionalServices?: string[];
    acceptAllDevices?: boolean;
  }
  interface BluetoothDevice {
    name: string | null;
    gatt?: BluetoothRemoteGATTServer;
    addEventListener(type: string, listener: () => void): void;
  }
  interface BluetoothRemoteGATTServer {
    connected: boolean;
    connect(): Promise<BluetoothRemoteGATTServer>;
    disconnect(): void;
    getPrimaryService(service: string): Promise<BluetoothRemoteGATTService>;
  }
  interface BluetoothRemoteGATTService {
    getCharacteristic(characteristic: string): Promise<BluetoothRemoteGATTCharacteristic>;
  }
  interface BluetoothRemoteGATTCharacteristic {
    writeValueWithoutResponse(value: BufferSource): Promise<void>;
    writeValue(value: BufferSource): Promise<void>;
  }
  interface SerialPortFilter {
    usbVendorId?: number;
    usbProductId?: number;
  }
  interface SerialPort {
    open(options: SerialOptions): Promise<void>;
    close(): Promise<void>;
    writable: WritableStream<Uint8Array> | null;
    readable: ReadableStream<Uint8Array> | null;
    getInfo(): { usbVendorId?: number; usbProductId?: number };
  }
  interface SerialOptions {
    baudRate: number;
    dataBits?: number;
    stopBits?: number;
    parity?: "none" | "even" | "odd";
    flowControl?: "none" | "hardware";
  }
}

export type PrinterWidth = "80mm" | "58mm";
export type ConnectionMode = "serial" | "bluetooth" | "browser";

interface PrinterConfig {
  width: PrinterWidth;
  connectionMode: ConnectionMode;
}

const PRINTER_CHAR_WIDTHS: Record<PrinterWidth, number> = {
  "80mm": 48,
  "58mm": 32,
};

const STORAGE_KEY = "printer_config";

// --- Shared config ---

let port: SerialPort | null = null;

function getStoredConfig(): PrinterConfig {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored);
  } catch { /* ignore */ }
  return { width: "80mm", connectionMode: "browser" };
}

function saveConfig(config: Partial<PrinterConfig>): void {
  const current = getStoredConfig();
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, ...config }));
}

export function getPrinterWidth(): PrinterWidth {
  return getStoredConfig().width;
}

export function setPrinterWidth(width: PrinterWidth): void {
  saveConfig({ width });
}

export function getConnectionMode(): ConnectionMode {
  return getStoredConfig().connectionMode;
}

export function setConnectionMode(mode: ConnectionMode): void {
  saveConfig({ connectionMode: mode });
}

export function getCharsPerLine(): number {
  return PRINTER_CHAR_WIDTHS[getPrinterWidth()];
}

// --- Web Serial (COM port) ---

export function isWebSerialSupported(): boolean {
  return !!navigator.serial;
}

export function isSerialConnected(): boolean {
  return port !== null && port.writable !== null;
}

export async function connectSerial(): Promise<boolean> {
  if (!isWebSerialSupported()) {
    throw new Error("Web Serial is not supported in this browser. Please use Chrome or Edge.");
  }

  try {
    port = await navigator.serial.requestPort();
    await port.open({ baudRate: 9600 });
    return true;
  } catch (err) {
    port = null;
    if ((err as Error).name === "NotFoundError") {
      throw new Error("No printer selected. Please try again.");
    }
    throw err;
  }
}

export async function disconnectSerial(): Promise<void> {
  if (port) {
    try {
      await port.close();
    } catch { /* ignore */ }
    port = null;
  }
}

export async function sendToSerial(data: Uint8Array): Promise<void> {
  if (!port || !port.writable) {
    throw new Error("Printer not connected");
  }

  const writer = port.writable.getWriter();
  try {
    await writer.write(data);
  } catch {
    port = null;
    throw new Error("Failed to print. Printer may have been disconnected.");
  } finally {
    writer.releaseLock();
  }
}

export async function reconnectSerial(): Promise<boolean> {
  if (!isWebSerialSupported()) return false;

  try {
    const ports = await navigator.serial.getPorts();
    if (ports.length === 0) return false;

    port = ports[0];
    await port.open({ baudRate: 9600 });
    return true;
  } catch {
    port = null;
    return false;
  }
}

// --- Web Bluetooth ---

const BT_PRINTER_SERVICE = "000018f0-0000-1000-8000-00805f9b34fb";
const BT_PRINTER_CHARACTERISTIC = "00002af1-0000-1000-8000-00805f9b34fb";

let btDevice: BluetoothDevice | null = null;
let btCharacteristic: BluetoothRemoteGATTCharacteristic | null = null;

export function isWebBluetoothSupported(): boolean {
  return !!navigator.bluetooth;
}

export function isBluetoothConnected(): boolean {
  return btDevice !== null && btCharacteristic !== null && btDevice.gatt?.connected === true;
}

export async function connectBluetooth(): Promise<boolean> {
  if (!isWebBluetoothSupported()) {
    throw new Error("Web Bluetooth is not supported in this browser. Please use Chrome or Edge.");
  }

  try {
    btDevice = await navigator.bluetooth.requestDevice({
      filters: [{ services: [BT_PRINTER_SERVICE] }],
      optionalServices: [BT_PRINTER_SERVICE],
    });

    const server = await btDevice.gatt!.connect();
    const service = await server.getPrimaryService(BT_PRINTER_SERVICE);
    btCharacteristic = await service.getCharacteristic(BT_PRINTER_CHARACTERISTIC);

    btDevice.addEventListener("gattserverdisconnected", () => {
      btCharacteristic = null;
    });

    return true;
  } catch (err) {
    btDevice = null;
    btCharacteristic = null;
    if ((err as Error).name === "NotFoundError") {
      throw new Error("No Bluetooth printer found. Make sure the printer is powered on and Bluetooth is enabled.");
    }
    throw err;
  }
}

export async function disconnectBluetooth(): Promise<void> {
  if (btDevice && btDevice.gatt?.connected) {
    btDevice.gatt.disconnect();
  }
  btDevice = null;
  btCharacteristic = null;
}

export async function sendToBluetooth(data: Uint8Array): Promise<void> {
  if (!btCharacteristic) {
    throw new Error("Bluetooth printer not connected");
  }

  const CHUNK_SIZE = 100;
  for (let i = 0; i < data.length; i += CHUNK_SIZE) {
    const chunk = data.slice(i, i + CHUNK_SIZE);
    await btCharacteristic.writeValueWithoutResponse(chunk);
  }
}

export async function reconnectBluetooth(): Promise<boolean> {
  if (!btDevice || !btDevice.gatt) return false;

  try {
    const server = await btDevice.gatt.connect();
    const service = await server.getPrimaryService(BT_PRINTER_SERVICE);
    btCharacteristic = await service.getCharacteristic(BT_PRINTER_CHARACTERISTIC);
    return true;
  } catch {
    btCharacteristic = null;
    return false;
  }
}

// --- Browser Print (fallback) ---

export function printViaBrowser(html: string): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "-9999px";
  iframe.style.width = "0";
  iframe.style.height = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    throw new Error("Failed to create print frame");
  }

  doc.open();
  doc.write(html);
  doc.close();

  iframe.onload = () => {
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1000);
    }, 200);
  };
}

// --- Pre-created print frame (Safari-safe) ---
// Safari only allows print dialogs tied to the user's click gesture. Creating
// the iframe synchronously inside the click handler (before any awaited API
// calls) keeps that association, so the later print() is not blocked.

export function preparePrintFrame(): HTMLIFrameElement {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "-9999px";
  iframe.style.width = "0";
  iframe.style.height = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    throw new Error("Failed to create print frame");
  }
  return iframe;
}

export function printHtmlIntoFrame(frame: HTMLIFrameElement, html: string): void {
  const doc = frame.contentDocument || frame.contentWindow?.document;
  if (!doc) {
    discardPrintFrame(frame);
    throw new Error("Failed to create print frame");
  }

  doc.open();
  doc.write(html);
  doc.close();

  frame.onload = () => {
    setTimeout(() => {
      try {
        frame.contentWindow?.print();
      } finally {
        setTimeout(() => discardPrintFrame(frame), 1000);
      }
    }, 200);
  };
}

export function discardPrintFrame(frame: HTMLIFrameElement | null): void {
  if (frame && frame.parentNode) {
    frame.parentNode.removeChild(frame);
  }
}

// --- Unified print function ---

export async function printReceipt(escPosData: Uint8Array, htmlData: string): Promise<void> {
  const mode = getConnectionMode();

  if (mode === "bluetooth" && isBluetoothConnected()) {
    await sendToBluetooth(escPosData);
    return;
  }

  if (mode === "serial" && isSerialConnected()) {
    await sendToSerial(escPosData);
    return;
  }

  printViaBrowser(htmlData);
}
