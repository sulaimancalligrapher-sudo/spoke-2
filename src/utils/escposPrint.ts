// Zero-dependency ESC/POS Raster Bitmap Printing Utility
// Supports Windows & Android Chrome/Edge via Bluetooth BLE (GATT), WebUSB, and Web Serial.

interface BleCharacteristicLike {
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface BleServiceLike {
  getCharacteristics: () => Promise<BleCharacteristicLike[]>;
}

interface BleGattServerLike {
  connected: boolean;
  connect: () => Promise<BleGattServerLike>;
  getPrimaryServices: () => Promise<BleServiceLike[]>;
}

interface BleDeviceLike {
  name?: string;
  gatt?: BleGattServerLike;
}

interface UsbEndpointLike {
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
  endpointNumber: number;
  packetSize?: number;
}

interface UsbAlternateLike {
  endpoints: UsbEndpointLike[];
}

interface UsbInterfaceLike {
  interfaceNumber: number;
  alternates: UsbAlternateLike[];
}

interface UsbDeviceLike {
  opened: boolean;
  productName?: string;
  configuration?: { interfaces: UsbInterfaceLike[] } | null;
  open: () => Promise<void>;
  close: () => Promise<void>;
  selectConfiguration: (num: number) => Promise<void>;
  claimInterface: (num: number) => Promise<void>;
  transferOut: (endpointNumber: number, data: BufferSource) => Promise<{ status: string }>;
}

interface SerialPortLike {
  readable: unknown;
  writable: WritableStream<Uint8Array> | null;
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
}

type ThermalNavigator = Navigator & {
  bluetooth?: {
    requestDevice: (opts: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<BleDeviceLike>;
  };
  usb?: {
    getDevices: () => Promise<UsbDeviceLike[]>;
    requestDevice: (opts: { filters: Array<Record<string, number>> }) => Promise<UsbDeviceLike>;
  };
  serial?: {
    getPorts: () => Promise<SerialPortLike[]>;
    requestPort: () => Promise<SerialPortLike>;
  };
};

const BLE_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
];

let cachedBleDevice: BleDeviceLike | null = null;
let cachedBleChar: BleCharacteristicLike | null = null;
let cachedSerialPort: SerialPortLike | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function getEscPosCapabilities(): {
  hasBluetoothBle: boolean;
  hasWebUsb: boolean;
  hasWebSerial: boolean;
} {
  if (typeof navigator === 'undefined') {
    return { hasBluetoothBle: false, hasWebUsb: false, hasWebSerial: false };
  }
  const nav = navigator as ThermalNavigator;
  return {
    hasBluetoothBle: Boolean(nav.bluetooth?.requestDevice),
    hasWebUsb: Boolean(nav.usb?.requestDevice),
    hasWebSerial: Boolean(nav.serial?.requestPort),
  };
}

/**
 * Converts a monochrome HTML Canvas into ESC/POS raster bitmap command chunks (GS v 0),
 * slicing vertically in 256-row strips so small-buffer thermal printers accept long receipts cleanly.
 */
export function canvasToEscPosRasterBytes(
  canvas: HTMLCanvasElement,
  options?: { feedLines?: number; cutPaper?: boolean }
): Uint8Array {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  const w = canvas.width;
  const h = canvas.height;
  const widthBytes = Math.ceil(w / 8);
  const imgData = ctx.getImageData(0, 0, w, h).data;

  const chunks: number[] = [];
  // ESC @ : Initialize printer
  chunks.push(0x1b, 0x40);

  const STRIP_MAX_ROWS = 256;
  for (let startY = 0; startY < h; startY += STRIP_MAX_ROWS) {
    const rows = Math.min(STRIP_MAX_ROWS, h - startY);
    const xL = widthBytes & 0xff;
    const xH = (widthBytes >> 8) & 0xff;
    const yL = rows & 0xff;
    const yH = (rows >> 8) & 0xff;

    // GS v 0 m xL xH yL yH (m=0 normal 203 DPI)
    chunks.push(0x1d, 0x76, 0x30, 0x00, xL, xH, yL, yH);

    for (let y = startY; y < startY + rows; y++) {
      for (let byteIdx = 0; byteIdx < widthBytes; byteIdx++) {
        let byteVal = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = byteIdx * 8 + bit;
          if (x < w) {
            const pIdx = (y * w + x) * 4;
            const lum =
              0.299 * imgData[pIdx] +
              0.587 * imgData[pIdx + 1] +
              0.114 * imgData[pIdx + 2];
            const alpha = imgData[pIdx + 3];
            if (alpha > 80 && lum < 165) {
              byteVal |= 1 << (7 - bit);
            }
          }
        }
        chunks.push(byteVal);
      }
    }
  }

  const feed = Math.max(2, Math.min(10, options?.feedLines ?? 4));
  // ESC d n : Print and feed n lines
  chunks.push(0x1b, 0x64, feed);

  if (options?.cutPaper !== false) {
    // GS V 66 0 : Partial cut (harmlessly ignored by tear-bar portable printers)
    chunks.push(0x1d, 0x56, 0x42, 0x00);
  }

  return new Uint8Array(chunks);
}

async function resolveWritableBleCharacteristic(device: BleDeviceLike): Promise<BleCharacteristicLike> {
  if (!device.gatt) throw new Error('الجهاز المختار لا يدعم GATT Bluetooth BLE.');
  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const services = await server.getPrimaryServices();
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    const writable = chars.find(
      (c) => c.properties?.writeWithoutResponse || c.properties?.write
    );
    if (writable) return writable;
  }
  throw new Error('لم يتم العثور على منفذ طباعة ESC/POS داخل الطابعة عبر BLE.');
}

async function writeBleBytes(char: BleCharacteristicLike, data: Uint8Array): Promise<void> {
  const CHUNK = 96;
  for (let offset = 0; offset < data.length; offset += CHUNK) {
    const slice = data.slice(offset, offset + CHUNK);
    if (char.properties?.writeWithoutResponse && char.writeValueWithoutResponse) {
      await char.writeValueWithoutResponse(slice);
    } else if (char.writeValueWithResponse) {
      await char.writeValueWithResponse(slice);
    } else if (char.writeValue) {
      await char.writeValue(slice);
    } else {
      throw new Error('خاصية الكتابة عبر Bluetooth غير مدعومة على هذا المتصفح.');
    }
    await sleep(12);
  }
}

export async function printCanvasViaBluetoothBle(
  canvas: HTMLCanvasElement,
  forceReconnect = false
): Promise<{ printerName: string }> {
  const nav = typeof navigator !== 'undefined' ? (navigator as ThermalNavigator) : null;
  if (!nav?.bluetooth?.requestDevice) {
    throw new Error(
      'متصفحك الحالي لا يدعم Bluetooth BLE المباشر. استخدم Chrome أو Edge عبر رابط HTTPS.'
    );
  }

  const escposBytes = canvasToEscPosRasterBytes(canvas, { feedLines: 4, cutPaper: true });

  if (!forceReconnect && cachedBleDevice && cachedBleChar && cachedBleDevice.gatt?.connected) {
    try {
      await writeBleBytes(cachedBleChar, escposBytes);
      return { printerName: cachedBleDevice.name || 'طابعة Bluetooth' };
    } catch {
      cachedBleChar = null;
    }
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_PRINTER_SERVICES,
  });
  const char = await resolveWritableBleCharacteristic(device);
  cachedBleDevice = device;
  cachedBleChar = char;

  await writeBleBytes(char, escposBytes);
  return { printerName: device.name || 'طابعة Bluetooth' };
}

export async function printCanvasViaUsbOrSerial(
  canvas: HTMLCanvasElement
): Promise<{ printerName: string }> {
  const nav = typeof navigator !== 'undefined' ? (navigator as ThermalNavigator) : null;
  if (!nav) throw new Error('البيئة لا تدعم الطباعة المباشرة.');

  const escposBytes = canvasToEscPosRasterBytes(canvas, { feedLines: 4, cutPaper: true });

  // Strategy A: WebUSB (works on Chrome Windows/Android OTG without spooler popup)
  if (nav.usb?.requestDevice) {
    try {
      const existing = await nav.usb.getDevices();
      const device = existing[0] || (await nav.usb.requestDevice({ filters: [] }));
      if (!device.opened) await device.open();
      if (!device.configuration) await device.selectConfiguration(1);
      const ifaces = device.configuration?.interfaces || [];
      let pickedIface: number | null = null;
      let pickedOutEp: number | null = null;

      for (const iface of ifaces) {
        for (const alt of iface.alternates || []) {
          const outEp = alt.endpoints?.find((ep) => ep.direction === 'out' && ep.type === 'bulk');
          if (outEp) {
            pickedIface = iface.interfaceNumber;
            pickedOutEp = outEp.endpointNumber;
            break;
          }
        }
        if (pickedIface !== null) break;
      }

      if (pickedIface !== null && pickedOutEp !== null) {
        await device.claimInterface(pickedIface);
        const USB_CHUNK = 4096;
        for (let offset = 0; offset < escposBytes.length; offset += USB_CHUNK) {
          await device.transferOut(pickedOutEp, escposBytes.slice(offset, offset + USB_CHUNK));
        }
        return { printerName: device.productName || 'طابعة USB حرارية' };
      }
    } catch (usbErr) {
      if (!nav.serial?.requestPort) {
        throw usbErr;
      }
    }
  }

  // Strategy B: Web Serial (works for COM-mapped USB & Bluetooth SPP thermal printers on Windows)
  if (nav.serial?.requestPort) {
    if (!cachedSerialPort) {
      const ports = await nav.serial.getPorts();
      cachedSerialPort = ports[0] || (await nav.serial.requestPort());
    }
    if (!cachedSerialPort.writable) {
      await cachedSerialPort.open({ baudRate: 9600 });
    }
    const writer = cachedSerialPort.writable!.getWriter();
    try {
      const CHUNK = 1024;
      for (let offset = 0; offset < escposBytes.length; offset += CHUNK) {
        await writer.write(escposBytes.slice(offset, offset + CHUNK));
        await sleep(8);
      }
    } finally {
      writer.releaseLock();
    }
    return { printerName: 'منفذ الطابعة الحرارية (Serial/USB)' };
  }

  throw new Error(
    'الطباعة المباشرة عبر WebUSB / Serial تتطلب Chrome أو Edge على رابط HTTPS — يمكنك استخدام زر «طباعة النظام (58mm/80mm)».'
  );
}
