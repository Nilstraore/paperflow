import type { DocumentData } from '@paperflow/shared';
import { describe, expect, it } from 'vitest';
import { detectMimeType } from '../documents/file-type.js';
import { readDemoData } from './demo-data.js';
import { layOut, PLAIN_STYLE } from './layout.js';
import { renderDemoPdf, renderPdf } from './synthetic-pdf.js';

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

describe('PDF fictifs', () => {
  it('produit toujours le même PDF pour les mêmes données', async () => {
    const pdf = await renderDemoPdf(RECEIPT);

    expect(detectMimeType(pdf)).toBe('application/pdf');
    expect(await renderDemoPdf(RECEIPT)).toEqual(pdf);
  });

  it('ne joint les données qu’aux documents de démonstration', async () => {
    expect(readDemoData(await renderPdf(layOut(RECEIPT, PLAIN_STYLE)))).toBeNull();
    expect(readDemoData(await renderDemoPdf(RECEIPT))).toEqual(RECEIPT);
  });
});
