import { deflateSync } from 'node:zlib';

export interface TrayWindowController {
  isVisible: () => boolean;
  isMinimized: () => boolean;
  restore: () => void;
  show: () => void;
  focus: () => void;
  hide: () => void;
}

export interface TrayMenuEntry {
  id?: string;
  label?: string;
  type?: 'normal' | 'separator';
  enabled?: boolean;
  click?: () => void;
}

/**
 * Generates a crisp 32x32 RGBA PNG buffer for the VSmart AI system tray icon
 * so Electron never fails due to missing external icon files on disk.
 */
export function createTrayIconPngBuffer(size = 32): Buffer {
  const width = size;
  const height = size;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const outerR = width * 0.44;
  const innerR = width * 0.22;

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // PNG filter type 0 (None)

    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const px = rowStart + 1 + x * 4;

      if (dist <= innerR) {
        // Bright sky-cyan core (#38BDF8)
        raw[px] = 56;
        raw[px + 1] = 189;
        raw[px + 2] = 248;
        raw[px + 3] = 255;
      } else if (dist <= outerR && dist >= outerR - 2.6) {
        // Outer precision ring (#0EA5E9)
        raw[px] = 14;
        raw[px + 1] = 165;
        raw[px + 2] = 233;
        raw[px + 3] = 255;
      } else if (dist < outerR) {
        // Dark obsidian backdrop (#0B101B)
        raw[px] = 11;
        raw[px + 1] = 16;
        raw[px + 2] = 27;
        raw[px + 3] = 240;
      } else {
        // Transparent outer corners
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = crc32(Buffer.concat([typeBuf, data]));
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return c ^ 0xffffffff;
}

export function shouldHideToTrayOnClose(params: {
  isQuitting: boolean;
  minimizeToTray: boolean;
}): boolean {
  return !params.isQuitting && params.minimizeToTray;
}

export function buildTrayMenuTemplate(handlers: {
  onShow: () => void;
  onMinimizeToTray: () => void;
  onQuit: () => void;
}): TrayMenuEntry[] {
  return [
    {
      id: 'status',
      label: 'VSmart AI — Active in Background',
      type: 'normal',
      enabled: false,
    },
    { type: 'separator' },
    {
      id: 'show',
      label: 'Show',
      type: 'normal',
      click: handlers.onShow,
    },
    {
      id: 'minimize',
      label: 'Minimize to Tray',
      type: 'normal',
      click: handlers.onMinimizeToTray,
    },
    { type: 'separator' },
    {
      id: 'quit',
      label: 'Quit',
      type: 'normal',
      click: handlers.onQuit,
    },
  ];
}
