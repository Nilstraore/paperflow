import sharp from 'sharp';
import type { DatasetItem } from './dataset.js';

/** Largeur de travail : assez pour voir les lignes de texte, et rapide à parcourir. */
const WORK_WIDTH = 700;
const MAX_ANGLE = 10;
const STEP = 0.25;
/** En dessous, tourner l'image la rendrait plus floue sans rien apporter. */
const MIN_ANGLE = 0.3;

/**
 * Redresse et contraste une image. Un PDF est rendu tel quel.
 *
 * Cette étape reste réservée à l'évaluation : elle n'entrera dans l'application que si les mesures
 * montrent qu'elle aide le modèle.
 *
 * @param item document du jeu
 * @returns le même document, avec une image modifiée
 */
export async function preprocess(item: DatasetItem): Promise<DatasetItem> {
  if (item.mimeType === 'application/pdf') {
    return item;
  }
  const angle = await measureSkew(item.content);
  const image = sharp(item.content).grayscale();
  // Les coins ajoutés prennent la couleur moyenne : des coins blancs dessineraient un faux bord.
  const [channel] = (await sharp(item.content).grayscale().stats()).channels;
  const grey = Math.round(channel?.mean ?? 255);
  const straight =
    Math.abs(angle) < MIN_ANGLE
      ? image
      : image.rotate(-angle, { background: { r: grey, g: grey, b: grey } });
  // Étire les gris vers le noir et le blanc, en ignorant les 1 % de pixels extrêmes.
  const content = await sharp(await straight.png().toBuffer())
    .normalise({ lower: 1, upper: 99 })
    .png()
    .toBuffer();
  return { ...item, content, mimeType: 'image/png' };
}

/**
 * Mesure l'inclinaison du texte.
 *
 * Principe : on additionne l'encre le long de droites inclinées. Quand l'angle est le bon, les droites
 * passent soit dans une ligne de texte, soit entre deux lignes : les sommes voisines sont alors très
 * différentes.
 *
 * @param content image
 * @returns l'angle en degrés, positif dans le sens des aiguilles d'une montre
 */
export async function measureSkew(content: Buffer): Promise<number> {
  const { data, info } = await sharp(content)
    .grayscale()
    .resize({ width: WORK_WIDTH })
    .blur(1)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;

  let best = { angle: 0, score: -1 };
  for (let angle = -MAX_ANGLE; angle <= MAX_ANGLE; angle += STEP) {
    const slope = Math.tan((angle * Math.PI) / 180);
    const margin = Math.ceil(Math.abs(slope) * width);
    const sums = new Float64Array(height + 2 * margin);
    const counts = new Uint32Array(sums.length);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 2) {
        const row = Math.round(y - x * slope) + margin;
        sums[row] = (sums[row] ?? 0) + (data[y * width + x] ?? 0);
        counts[row] = (counts[row] ?? 0) + 1;
      }
    }
    let score = 0;
    let previous: number | null = null;
    // Les droites trop courtes, dans les coins, donnent des moyennes instables.
    for (const [row, count] of counts.entries()) {
      const mean = count >= width / 4 ? (sums[row] ?? 0) / count : null;
      if (mean !== null && previous !== null) {
        score += (mean - previous) ** 2;
      }
      previous = mean;
    }
    if (score > best.score) {
      best = { angle, score };
    }
  }
  return best.angle;
}
