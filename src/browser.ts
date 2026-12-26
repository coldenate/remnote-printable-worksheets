import { probeFont } from './probe';
import { line, size, type Shaper } from './unicode';

// Four pixels per PDF point. Local faces are used for their raster output only;
// no system font files are read or copied into the document.
const scale = 4;
const stack = [
  'WorksheetLato', 'Arial', 'Noto Sans', 'Geeza Pro', 'Noto Sans Arabic', 'Noto Naskh Arabic',
  'Arial Hebrew', 'Noto Sans Hebrew', 'Devanagari Sangam MN', 'Noto Sans Devanagari', 'Nirmala UI',
  'Thonburi', 'Noto Sans Thai', 'Leelawadee UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC',
  'Noto Sans SC', 'Hiragino Sans', 'Yu Gothic', 'Meiryo', 'Noto Sans CJK JP', 'Noto Sans JP',
  'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans CJK KR', 'Noto Sans KR', 'DejaVu Sans',
].map(name => `"${name}"`).join(', ');

export async function browserShaper(lato: Uint8Array<ArrayBuffer>): Promise<Shaper | undefined> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx || !window.FontFace) return;
  const fonts = [new FontFace('WorksheetLato', lato), new FontFace('WorksheetProbe', probeFont())];
  try {
    await Promise.all(fonts.map(font => font.load()));
  } catch (error) {
    if (error instanceof DOMException) return;
    throw error;
  }
  for (const font of fonts) document.fonts.add(font);
  const px = size * scale;
  ctx.font = `${px}px WorksheetProbe`;
  if (ctx.measureText('\ue000').width < 2 * px) return;
  const font = `${px}px ${stack}, sans-serif, WorksheetProbe`;
  const metrics = (text: string, direction: 'rtl' | 'ltr') => {
    ctx.font = font;
    ctx.direction = direction;
    ctx.textAlign = 'left';
    const m = ctx.measureText(text);
    const left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)) + 2;
    const top = Math.ceil(Math.max(0, m.actualBoundingBoxAscent)) + 2;
    const width = left + Math.ceil(Math.max(m.width, m.actualBoundingBoxRight)) + 2;
    const height = top + Math.ceil(Math.max(0, m.actualBoundingBoxDescent)) + 2;
    return { left, top, width, height };
  };
  return {
    supports(character) {
      ctx.font = font;
      const m = ctx.measureText(character);
      const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      return ink > 0 && ink < px * 2 && m.actualBoundingBoxAscent < px * 1.9;
    },
    measure: (text, direction) => metrics(text, direction).width / scale,
    async render(text, direction) {
      const { left, top, width, height } = metrics(text, direction);
      if (top >= px * 1.9 || height > px * 2.5) {
        throw new Error('Cannot safely shape this line with local fonts. Try a smaller selection or another font installation.');
      }
      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      ctx.font = font;
      ctx.direction = direction;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1a2636';
      ctx.fillText(text, left, top);
      const { promise, resolve } = Promise.withResolvers<Blob | null>();
      canvas.toBlob(resolve, 'image/jpeg', .98);
      const blob = await promise;
      if (!blob || blob.type !== 'image/jpeg') throw new Error('This browser cannot encode worksheet text images.');
      const ratio = Math.min(1 / scale, (line - 1) / height);
      return { bytes: await blob.arrayBuffer(), width: width * ratio, height: height * ratio };
    },
  };
}
