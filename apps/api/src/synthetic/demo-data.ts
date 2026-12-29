import type { DocumentData } from '@paperflow/shared';

const MARKER = '\n%PAPERFLOW-DEMO ';

/**
 * Prépare des données à ajouter à la fin d'un PDF, sous forme de commentaire ignoré par les lecteurs.
 *
 * @param data données fictives
 */
export function encodeDemoData(data: DocumentData): string {
  return `${MARKER}${Buffer.from(JSON.stringify(data)).toString('base64')}\n`;
}

/**
 * Retrouve les données ajoutées par `renderSyntheticPdf`.
 *
 * @param content contenu d'un fichier quelconque
 * @returns les données, ou `null` si le fichier n'en contient pas
 */
export function readDemoData(content: Buffer): unknown {
  const start = content.lastIndexOf(MARKER);
  if (start === -1) {
    return null;
  }
  try {
    const encoded = content
      .subarray(start + MARKER.length)
      .toString('latin1')
      .trim();
    return JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}
