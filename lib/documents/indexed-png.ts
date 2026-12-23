/**
 * Reads a palette PNG so its compressed pixels can go into a PDF as they are (PDF images accept the PNG
 * row format): a 6KB picture stays 6KB. Only what scripts/info-summary-art/pack.py writes is supported.
 */
export interface IndexedPng { width: number; height: number; bits: number; palette: Uint8Array; data: Uint8Array }

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export function parseIndexedPng(file: Uint8Array): IndexedPng {
  if (SIGNATURE.some((b, i) => file[i] !== b)) throw new Error('not a PNG file');
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let width = 0, height = 0, bits = 0;
  let palette = new Uint8Array();
  const parts: Uint8Array[] = [];
  for (let at = 8; at + 12 <= file.length;) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...file.subarray(at + 4, at + 8));
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = view.getUint32(at + 8); height = view.getUint32(at + 12); bits = body[8];
      if (body[9] !== 3 || body[12] !== 0) throw new Error('only a palette PNG without interlacing is supported');
    }
    if (type === 'PLTE') palette = new Uint8Array(body);
    if (type === 'IDAT') parts.push(body);
    at += 12 + length;
  }
  if (!width || !palette.length || !parts.length) throw new Error('incomplete PNG file');
  const data = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { data.set(p, at); at += p.length; }
  return { width, height, bits, palette, data };
}
