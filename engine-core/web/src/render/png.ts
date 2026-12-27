/** PNG nei tre formati degli snapshot. Senza filtri: contano la semplicità e la ripetibilità. */
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Tipo di colore PNG: grigi, colori pieni, indici in una tavolozza. */
const TYPES = { gray16: [0, 16, 1, 2], rgb8: [2, 8, 3, 1], indexed8: [3, 8, 1, 1] } as const;

function chunk(name: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
  const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  check.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, check]);
}

/** `data` contiene i campioni riga per riga dall'alto. I grigi a 16 bit sono in ordine big-endian. */
export function encodePng(format: keyof typeof TYPES, width: number, height: number, data: Uint8Array, palette?: Uint8Array): Buffer {
  const [colorType, bitDepth, channels, bytes] = TYPES[format];
  const stride = width * channels * bytes;
  if (data.length !== stride * height) throw new Error(`dati di ${data.length} byte, attesi ${stride * height}`);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([bitDepth, colorType, 0, 0, 0], 8);
  const rows = Buffer.alloc((stride + 1) * height);
  for (let row = 0; row < height; row++) rows.set(data.subarray(row * stride, (row + 1) * stride), row * (stride + 1) + 1);
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), ...(palette ? [chunk('PLTE', palette)] : []), chunk('IDAT', deflateSync(rows, { level: 6 })), chunk('IEND', new Uint8Array())]);
}

export interface DecodedPng { width: number; height: number; colorType: number; bitDepth: number; channels: number; data: Uint8Array | Uint16Array }

/** Legge i PNG scritti da `encodePng`. Non è un lettore generico. */
export function decodePng(file: Buffer): DecodedPng {
  const parts: Buffer[] = [];
  let header: Buffer | null = null;
  for (let at = SIGNATURE.length; at < file.length;) {
    const length = file.readUInt32BE(at);
    const [name, body] = [file.toString('latin1', at + 4, at + 8), file.subarray(at + 8, at + 8 + length)];
    if (name === 'IHDR') header = body;
    if (name === 'IDAT') parts.push(body);
    at += length + 12;
  }
  if (!header) throw new Error('PNG senza intestazione');
  const [width, height, bitDepth, colorType] = [header.readUInt32BE(0), header.readUInt32BE(4), header[8]!, header[9]!];
  const channels = colorType === 2 ? 3 : 1;
  const stride = (width * channels * bitDepth) / 8;
  const rows = inflateSync(Buffer.concat(parts));
  const raw = Buffer.alloc(stride * height);
  for (let row = 0; row < height; row++) {
    if (rows[row * (stride + 1)] !== 0) throw new Error('PNG con filtri: non è uno snapshot');
    raw.set(rows.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1)), row * stride);
  }
  const data = bitDepth === 16 ? Uint16Array.from({ length: raw.length / 2 }, (_, index) => raw.readUInt16BE(index * 2)) : new Uint8Array(raw);
  return { width, height, colorType, bitDepth, channels, data };
}

/** Colori ben distinti, uno per indice. Lo zero è lo sfondo, nero. */
export function idPalette(): Uint8Array {
  const palette = new Uint8Array(256 * 3);
  for (let index = 1; index < 256; index++) {
    // Tinte distanziate con il rapporto aureo, a tre livelli di luce.
    const hue = (index * 0.618034) % 1;
    const light = [1, 0.7, 0.45][index % 3]!;
    for (let channel = 0; channel < 3; channel++) {
      const ramp = Math.abs(((hue + [0, 2 / 3, 1 / 3][channel]!) % 1) * 6 - 3) - 1;
      palette[index * 3 + channel] = Math.round(255 * light * (0.25 + 0.75 * Math.max(0, Math.min(1, ramp))));
    }
  }
  return palette;
}
