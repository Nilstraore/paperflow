import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import opentype, { type Font } from 'opentype.js';
import sharp from 'sharp';
import type { FontFamily, PageLayout } from './layout.js';
import type { Random } from './random.js';

/** Défauts ajoutés à une image, comme ceux d'une photo ou d'un vieux scanner. */
export interface Degradation {
  /** Résolution : 72 est à peine lisible, 150 correspond à un bon scan. */
  readonly dpi: number;
  /** Angle en degrés. */
  readonly rotation: number;
  /** Flou, en pixels. 0 pour aucun. */
  readonly blur: number;
  /** Bruit : écart type ajouté à chaque pixel, sur 255. */
  readonly noise: number;
  /** Contraste : 1 pour aucun changement, 0,4 pour une impression pâle. */
  readonly contrast: number;
  /** Coupe le bas de la page avant les totaux. */
  readonly truncated: boolean;
}

const require = createRequire(import.meta.url);
const FONT_FILES: Record<FontFamily, string> = {
  sans: '@fontsource/roboto/files/roboto-latin',
  serif: '@fontsource/lora/files/lora-latin',
  mono: '@fontsource/courier-prime/files/courier-prime-latin',
};
const fonts = new Map<string, Font>();

function loadFont(family: FontFamily, bold: boolean): Font {
  const path = `${FONT_FILES[family]}-${bold ? '700' : '400'}-normal.woff`;
  let font = fonts.get(path);
  if (!font) {
    font = opentype.parse(new Uint8Array(readFileSync(require.resolve(path))).buffer);
    fonts.set(path, font);
  }
  return font;
}

/**
 * Convertit la page en SVG, lettres comprises : le résultat ne dépend pas des polices installées.
 *
 * @param page page mise en forme
 */
function toSvg(page: PageLayout): string {
  const letters = page.items.map((item) => {
    const font = loadFont(page.font, item.bold);
    const width = font.getAdvanceWidth(item.text, item.size);
    const shift = item.align === 'right' ? width : item.align === 'center' ? width / 2 : 0;
    return `<path d="${font.getPath(item.text, item.x - shift, item.y, item.size).toPathData(2)}"/>`;
  });
  const lines = page.rules.map(
    (y) =>
      `<path d="M${String(page.margin)} ${String(y)}H${String(page.width - page.margin)}" stroke="#222" stroke-width=".7"/>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(page.width)}" height="${String(page.height)}"><rect width="100%" height="100%" fill="#fff"/><g fill="#222">${letters.join('')}</g>${lines.join('')}</svg>`;
}

/**
 * Dessine une page en image, avec ses défauts.
 *
 * @param page page mise en forme
 * @param degradation défauts à ajouter
 * @param random suite reproductible, pour le bruit
 * @param format PNG sans perte, ou JPEG comme une photo
 * @returns le fichier
 */
export async function renderImage(
  page: PageLayout,
  degradation: Degradation,
  random: Random,
  format: 'png' | 'jpeg',
): Promise<Buffer> {
  const { dpi, rotation, blur, noise, contrast, truncated } = degradation;
  const scale = dpi / 72;
  const height = truncated ? page.totalsTop : page.height;

  let image = sharp(Buffer.from(toSvg(page)), { density: dpi })
    .extract({
      left: 0,
      top: 0,
      width: Math.floor(page.width * scale),
      height: Math.floor(height * scale),
    })
    .removeAlpha();
  if (rotation !== 0) {
    // Une image tournée, puis encodée, doit passer par un tampon : sharp impose l'ordre des étapes.
    image = sharp(await image.rotate(rotation, { background: '#cfcfcf' }).png().toBuffer());
  }
  if (blur > 0) {
    image = image.blur(blur);
  }
  if (contrast !== 1) {
    image = image.linear(contrast, 235 * (1 - contrast));
  }
  const { data, info } = await image.grayscale().raw().toBuffer({ resolveWithObject: true });
  if (noise > 0) {
    for (let index = 0; index < data.length; index += 1) {
      const value = (data[index] ?? 0) + gaussian(random) * noise;
      data[index] = Math.min(255, Math.max(0, Math.round(value)));
    }
  }
  const { width, channels } = info;
  const result = sharp(data, { raw: { width, height: info.height, channels } });
  return format === 'png'
    ? result.png({ compressionLevel: 9 }).toBuffer()
    : result.jpeg({ quality: 78 }).toBuffer();
}

/** Nombre au hasard suivant une loi normale (méthode de Box-Muller). */
function gaussian(random: Random): number {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}
