import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { layOut, PLAIN_STYLE } from '../synthetic/layout.js';
import { createRandom } from '../synthetic/random.js';
import { renderImage } from '../synthetic/synthetic-image.js';
import type { DatasetItem } from './dataset.js';
import { measureSkew, preprocess } from './preprocess.js';

const PAGE = layOut(
  {
    type: 'facture',
    champs: {
      fournisseur: 'Atelier Fictif',
      numero: 'F-1',
      date: '2026-04-02',
      devise: 'CAD',
      lignes: [
        { description: 'Pose', quantite: 2, prixUnitaire: 50 },
        { description: 'Dépose', quantite: 1, prixUnitaire: 30 },
      ],
      sousTotal: 130,
      taxes: 19.47,
      total: 149.47,
    },
  },
  PLAIN_STYLE,
);

/** Photo pâle et bruitée, penchée d'un angle connu. */
const photo = (rotation: number) =>
  renderImage(
    PAGE,
    { dpi: 80, rotation, blur: 1, noise: 20, contrast: 0.5, truncated: false },
    createRandom(1),
    'jpeg',
  );
const item = (content: Buffer, mimeType: DatasetItem['mimeType']) =>
  ({ name: 'x', content, mimeType }) as DatasetItem;

describe('Prétraitement', () => {
  it.each([-7, -2, 0, 3, 8])('mesure une inclinaison de %i degrés', async (angle) => {
    expect(Math.abs((await measureSkew(await photo(angle))) - angle)).toBeLessThanOrEqual(0.5);
  });

  it('rend une image droite et plus contrastée', async () => {
    const before = await photo(6);
    const { content, mimeType } = await preprocess(item(before, 'image/jpeg'));
    const contrast = async (image: Buffer) =>
      (await sharp(image).grayscale().stats()).channels[0]?.stdev ?? 0;

    expect(mimeType).toBe('image/png');
    expect(Math.abs(await measureSkew(content))).toBeLessThanOrEqual(0.5);
    expect(await contrast(content)).toBeGreaterThan(await contrast(before));
  });

  it('ne touche pas à un PDF', async () => {
    const pdf = item(Buffer.from('%PDF-1.4'), 'application/pdf');

    expect(await preprocess(pdf)).toBe(pdf);
  });
});
