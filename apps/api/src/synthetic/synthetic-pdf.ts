import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { DocumentData } from '@paperflow/shared';
import { encodeDemoData } from './demo-data.js';
import { type FontFamily, layOut, type PageLayout, PLAIN_STYLE } from './layout.js';

/** Date fixe : le même contenu donne toujours le même fichier, donc la même empreinte. */
const CREATED_AT = new Date('2026-01-01T00:00:00Z');

const FONTS: Record<FontFamily, readonly [regular: StandardFonts, bold: StandardFonts]> = {
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold],
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold],
};

/**
 * Dessine une page en PDF.
 *
 * @param page page mise en forme
 * @returns le fichier
 */
export async function renderPdf(page: PageLayout): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setCreationDate(CREATED_AT);
  pdf.setModificationDate(CREATED_AT);
  const sheet = pdf.addPage([page.width, page.height]);
  const [regularName, boldName] = FONTS[page.font];
  const regular = await pdf.embedFont(regularName);
  const bold = await pdf.embedFont(boldName);

  for (const item of page.items) {
    const font = item.bold ? bold : regular;
    const width = font.widthOfTextAtSize(item.text, item.size);
    const shift = item.align === 'right' ? width : item.align === 'center' ? width / 2 : 0;
    // En PDF, l'origine est en bas de la page.
    const y = page.height - item.y;
    sheet.drawText(item.text, { x: item.x - shift, y, font, size: item.size });
  }
  for (const height of page.rules) {
    const y = page.height - height;
    sheet.drawLine({
      start: { x: page.margin, y },
      end: { x: page.width - page.margin, y },
      thickness: 0.7,
    });
  }
  return Buffer.from(await pdf.save());
}

/**
 * Crée un document de démonstration.
 *
 * Les données sont jointes au fichier pour que le faux client les retrouve. À ne jamais utiliser pour
 * le jeu d'évaluation : le modèle réel pourrait les lire.
 *
 * @param data données à imprimer, entièrement inventées
 * @returns le PDF
 */
export async function renderDemoPdf(data: DocumentData): Promise<Buffer> {
  return Buffer.concat([await renderPdf(layOut(data, PLAIN_STYLE)), encodeDemoData(data)]);
}
