import type { DocumentData } from '@paperflow/shared';
import { describe, expect, it } from 'vitest';
import { detectMimeType } from '../documents/file-type.js';
import { readDemoData } from './demo-data.js';
import { renderSyntheticPdf } from './synthetic-pdf.js';

const RECEIPT: DocumentData = {
  type: 'recu',
  champs: {
    fournisseur: 'Café Modèle',
    date: '2026-05-19',
    devise: 'CAD',
    total: 14.35,
    moyenPaiement: 'carte',
  },
};

describe('renderSyntheticPdf', () => {
  it('produit toujours le même PDF pour les mêmes données', async () => {
    const pdf = await renderSyntheticPdf(RECEIPT);

    expect(detectMimeType(pdf)).toBe('application/pdf');
    expect(await renderSyntheticPdf(RECEIPT)).toEqual(pdf);
  });

  it("n'ajoute les données que sur demande", async () => {
    expect(readDemoData(await renderSyntheticPdf(RECEIPT))).toBeNull();
    expect(readDemoData(await renderSyntheticPdf(RECEIPT, { embedData: true }))).toEqual(RECEIPT);
  });
});
