// Rebuilds an uploaded image from its picture data only.
//
// A real photo can carry more than the picture: the phone's GPS position and
// serial number (EXIF, XMP), comments, or a whole second file glued on the end
// (a PHP script, a zip). Checking the first bytes doesn't catch any of that.
// So the file is never stored as sent. It is taken apart, and a new one is
// written with only the parts a browser needs to draw it.
//
// The pixels are copied, not recompressed: Workers have no canvas. Pages
// already redraw most photos in the browser first (src/utils/), but a request
// can skip the page, so this runs for every image whatever sent it.
//
// Returns a Uint8Array, or null when the file isn't a valid image.

const MAX_PIXELS = 60_000_000; // 60 megapixels; stops tiny files that unpack huge

const ascii = (b, from, len) => String.fromCharCode(...b.subarray(from, from + len));
const u16 = (b, i) => (b[i] << 8) | b[i + 1];
const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u32le = (b, i) => ((b[i + 3] << 24) | (b[i + 2] << 16) | (b[i + 1] << 8) | b[i]) >>> 0;
const u24le = (b, i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const sizeOk = (w, h) => w > 0 && h > 0 && w * h <= MAX_PIXELS;

function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export function cleanImage(input, type) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (type === 'image/jpeg') return cleanJpeg(b);
  if (type === 'image/png') return cleanPng(b);
  if (type === 'image/webp') return cleanWebp(b);
  return null;
}

// ── JPEG ────────────────────────────────────────────────────────────────────

// Which way up the photo is (EXIF tag 0x0112), the one EXIF value kept.
function jpegOrientation(seg) {
  if (ascii(seg, 4, 4) !== 'Exif' || seg.length < 18) return 1;
  const t = seg.subarray(10);
  const le = ascii(t, 0, 2) === 'II';
  const r16 = (i) => (le ? t[i] | (t[i + 1] << 8) : u16(t, i));
  const r32 = (i) => (le ? u32le(t, i) : u32(t, i));
  const ifd = r32(4);
  if (ifd + 2 > t.length) return 1;
  const count = r16(ifd);
  for (let k = 0; k < count; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > t.length) return 1;
    if (r16(e) === 0x0112) {
      const v = r16(e + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}

const orientationSegment = (v) => new Uint8Array([
  0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0, 0, // APP1, "Exif"
  0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, // big-endian TIFF header
  0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, v, 0, 0, 0, 0, 0, 0, // one tag
]);

function cleanJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const parts = [];
  let orientation = 1;
  let frame = false;
  let scan = false;
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    while (b[i + 1] === 0xff) i++; // padding
    const marker = b[i + 1];
    if (marker === 0xd9) break; // end of image; anything after it is dropped
    if (marker === undefined || marker === 0 || marker === 0xd8) return null;
    const len = u16(b, i + 2);
    const end = i + 2 + len;
    if (!(len >= 2) || end > b.length) return null;
    const seg = b.subarray(i, end);

    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      if (!sizeOk(u16(b, i + 7), u16(b, i + 5))) return null;
      frame = true;
    }
    if (marker === 0xe1) orientation = orientation === 1 ? jpegOrientation(seg) : orientation;
    const keep = isFrame
      || [0xc4, 0xcc, 0xdb, 0xdd, 0xda].includes(marker) // tables, restart interval, scan
      || (marker === 0xe0 && ascii(seg, 4, 4) === 'JFIF' && len === 16) // no thumbnail
      || (marker === 0xe2 && ascii(seg, 4, 11) === 'ICC_PROFILE') // colors
      || (marker === 0xee && ascii(seg, 4, 5) === 'Adobe'); // color transform
    if (keep) parts.push(seg);
    i = end;

    if (marker === 0xda) {
      if (!frame) return null;
      scan = true;
      // Picture data runs until the next real marker.
      const from = i;
      for (;;) {
        i = b.indexOf(0xff, i);
        if (i === -1 || i + 1 >= b.length) { i = b.length; break; }
        const next = b[i + 1];
        if (next === 0 || (next >= 0xd0 && next <= 0xd7)) i += 2;
        else if (next === 0xff) i += 1;
        else break;
      }
      parts.push(b.subarray(from, i));
    }
  }
  if (!scan) return null;
  const head = [new Uint8Array([0xff, 0xd8])];
  if (orientation !== 1) {
    // JFIF, when present, must come first.
    if (parts[0][1] === 0xe0) head.push(parts.shift());
    head.push(orientationSegment(orientation));
  }
  return join([...head, ...parts, new Uint8Array([0xff, 0xd9])]);
}

// ── PNG ─────────────────────────────────────────────────────────────────────

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'gAMA', 'cHRM', 'sRGB', 'sBIT', 'iCCP', 'pHYs']);

function cleanPng(b) {
  if (!PNG_SIG.every((v, i) => b[i] === v)) return null;
  const parts = [b.subarray(0, 8)];
  let data = false;
  let i = 8;
  while (i + 12 <= b.length) {
    const len = u32(b, i);
    const name = ascii(b, i + 4, 4);
    const end = i + 12 + len;
    if (end > b.length) return null;
    if (i === 8 && (name !== 'IHDR' || len !== 13 || !sizeOk(u32(b, 16), u32(b, 20)))) return null;
    if (PNG_KEEP.has(name)) parts.push(b.subarray(i, end));
    if (name === 'IDAT') data = true;
    if (name === 'IEND') return data ? join(parts) : null;
    i = end;
  }
  return null;
}

// ── WebP ────────────────────────────────────────────────────────────────────

const WEBP_KEEP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);

function cleanWebp(b) {
  if (ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return null;
  const stop = Math.min(b.length, 8 + u32le(b, 4));
  const parts = [];
  let picture = false;
  let i = 12;
  while (i + 8 <= stop) {
    const name = ascii(b, i, 4);
    const len = u32le(b, i + 4);
    const end = i + 8 + len;
    if (end > b.length) return null;
    if (WEBP_KEEP.has(name)) {
      const chunk = new Uint8Array(8 + len + (len & 1)); // chunks are padded to even
      chunk.set(b.subarray(i, end));
      if (name === 'VP8X') {
        if (len < 10 || !sizeOk(u24le(b, i + 12) + 1, u24le(b, i + 15) + 1)) return null;
        chunk[8] &= ~0x0c; // says "has EXIF / XMP"; both are gone now
      }
      if (name === 'VP8 ' || name === 'VP8L' || name === 'ANMF') picture = true;
      parts.push(chunk);
    }
    i = end + (len & 1);
  }
  if (!picture) return null;
  const body = join(parts);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  new DataView(head.buffer).setUint32(4, body.length + 4, true);
  return join([head, body]);
}
