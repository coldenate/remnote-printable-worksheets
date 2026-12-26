// A last-resort TrueType face for canvas coverage tests, not a PDF font.
// Every BMP code point maps to one conspicuous 2.5 × 2.1 em rectangle. Unlike
// comparing against U+FFFF, this does not depend on the OS's missing-glyph art.
export function probeFont(): ArrayBuffer {
  const tables = new Map<string, DataView>();
  function table(tag: string, length: number, words: number[] = []) {
    const view = new DataView(new ArrayBuffer(length));
    words.forEach((value, i) => view.setUint16(i * 2, value));
    tables.set(tag, view);
    return view;
  }
  const os = table('OS/2', 78, [0, 2500, 400, 5]);
  os.setUint16(62, 64); // regular
  os.setUint16(64, 32);
  os.setUint16(66, 0xfffd);
  os.setInt16(68, 800);
  os.setInt16(70, -200);
  os.setUint16(74, 2100);
  os.setUint16(76, 200);

  // Format 12: one group per scalar (format 13 isn't portable across browsers).
  const count = 0xd800 - 32 + 0xfffe - 0xe000;
  const cmap = table('cmap', 28 + count * 12, [0, 1, 3, 10, 0, 12, 12, 0]);
  cmap.setUint32(16, cmap.byteLength - 12);
  cmap.setUint32(24, count);
  for (let i = 0; i < count; i++) {
    const point = i + 32 + (i + 32 >= 0xd800 ? 0x800 : 0);
    cmap.setUint32(28 + 12 * i, point);
    cmap.setUint32(32 + 12 * i, point);
    cmap.setUint32(36 + 12 * i, 1);
  }
  table('glyf', 34, [1, 0, 0, 2500, 2100, 3, 0, 0x101, 0x101, 0, 0, 2500, 0, 0, 2100, 0, -2100]);
  const head = table('head', 54, [1, 0, 1, 0, 0, 0, 0x5f0f, 0x3cf5, 3, 1000]);
  head.setInt16(40, 2500);
  head.setInt16(42, 2100);
  head.setUint16(46, 8);
  head.setInt16(48, 2);
  const hhea = table('hhea', 36, [1, 0, 800, -200, 0, 2500, 0, 0, 2500, 1]);
  hhea.setUint16(34, 2);
  table('hmtx', 8, [2500, 0, 2500, 0]);
  table('loca', 6, [0, 0, 17]);
  table('maxp', 32, [1, 0, 2, 4, 1, 0, 0, 1]);
  const names = ['WorksheetProbe', 'Regular', 'WorksheetProbe-1', 'WorksheetProbe', 'Version 1.0', 'WorksheetProbe'];
  const start = 6 + names.length * 12;
  const name = table('name', start + names.join('').length * 2, [0, names.length, start]);
  let offset = 0;
  names.forEach((value, i) => {
    [3, 1, 0x409, i + 1, value.length * 2, offset].forEach((n, j) => name.setUint16(6 + 12 * i + 2 * j, n));
    for (const c of value) {
      name.setUint16(start + offset, c.charCodeAt(0));
      offset += 2;
    }
  });
  table('post', 32, [3, 0]);

  let pos = 12 + tables.size * 16;
  const padded = (size: number) => (size + 3) & ~3;
  const buffer = new ArrayBuffer(pos + [...tables.values()].reduce((n, t) => n + padded(t.byteLength), 0));
  const file = new DataView(buffer);
  function checksum(from: number, to: number) {
    let sum = 0;
    for (let i = from; i < to; i += 4) sum += file.getUint32(i);
    return sum;
  }
  [1, 0, tables.size, 128, 3, 32].forEach((n, i) => file.setUint16(2 * i, n));
  let record = 12, adjustment = 0;
  for (const [tag, data] of tables) {
    if (tag === 'head') adjustment = pos + 8;
    new Uint8Array(buffer, pos, data.byteLength).set(new Uint8Array(data.buffer));
    for (let i = 0; i < 4; i++) file.setUint8(record + i, tag.charCodeAt(i));
    file.setUint32(record + 4, checksum(pos, pos + data.byteLength));
    file.setUint32(record + 8, pos);
    file.setUint32(record + 12, data.byteLength);
    pos += padded(data.byteLength);
    record += 16;
  }
  file.setUint32(adjustment, 0xb1b0afba - checksum(0, buffer.byteLength));
  return buffer;
}
