import type { DocumentData } from '@paperflow/shared';
import { PDFDocument, type PDFFont, StandardFonts } from 'pdf-lib';
import { encodeDemoData } from './demo-data.js';

const PAGE = { width: 595, height: 842 };
const MARGIN = 56;
/** Date fixe : le même contenu donne toujours le même fichier, donc la même empreinte. */
const CREATED_AT = new Date('2026-01-01T00:00:00Z');

/**
 * Dessine une facture ou un reçu fictif.
 *
 * @param data données à imprimer, entièrement inventées
 * @param options.embedData ajoute les données au fichier pour que le faux client du mode démo les
 *   retrouve. À ne jamais activer pour le jeu d'évaluation : le modèle réel pourrait les lire.
 * @returns le PDF
 */
export async function renderSyntheticPdf(
  data: DocumentData,
  { embedData = false } = {},
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setCreationDate(CREATED_AT);
  pdf.setModificationDate(CREATED_AT);
  const page = pdf.addPage([PAGE.width, PAGE.height]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let y = PAGE.height - MARGIN;

  const text = (value: string, x: number, font: PDFFont = regular, size = 11) => {
    page.drawText(value, { x, y, font, size });
  };
  const right = (value: string, x: number, font: PDFFont = regular) => {
    text(value, x - font.widthOfTextAtSize(value, 11), font);
  };
  const { champs } = data;
  const edge = PAGE.width - MARGIN;
  const amount = (value: number) => `${value.toFixed(2)} ${champs.devise}`;

  text(champs.fournisseur, MARGIN, bold, 18);
  y -= 34;
  text(data.type === 'facture' ? `Facture ${data.champs.numero}` : 'Reçu', MARGIN, bold, 13);
  y -= 18;
  text(`Date : ${champs.date}`, MARGIN);
  y -= 36;

  if (data.type === 'facture') {
    text('Description', MARGIN, bold);
    right('Quantité', 350, bold);
    right('Prix unitaire', 450, bold);
    right('Montant', edge, bold);
    for (const line of data.champs.lignes) {
      y -= 20;
      text(line.description, MARGIN);
      right(String(line.quantite), 350);
      right(line.prixUnitaire.toFixed(2), 450);
      right((line.quantite * line.prixUnitaire).toFixed(2), edge);
    }
    y -= 34;
    right('Sous-total', 450);
    right(amount(data.champs.sousTotal), edge);
    y -= 18;
    right('Taxes', 450);
    right(amount(data.champs.taxes), edge);
    y -= 18;
  }
  right('Total', 450, bold);
  right(amount(champs.total), edge, bold);
  if (data.type === 'recu' && data.champs.moyenPaiement) {
    y -= 24;
    text(`Payé par ${data.champs.moyenPaiement}`, MARGIN);
  }
  y = MARGIN;
  text('Document fictif, sans valeur.', MARGIN, regular, 9);

  const bytes = Buffer.from(await pdf.save());
  return embedData ? Buffer.concat([bytes, Buffer.from(encodeDemoData(data))]) : bytes;
}
