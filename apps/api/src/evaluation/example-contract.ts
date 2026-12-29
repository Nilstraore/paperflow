import type { DocumentData } from '@paperflow/shared';
import { layOut, PLAIN_STYLE } from '../synthetic/layout.js';
import { renderPdf } from '../synthetic/synthetic-pdf.js';

/** Contrat fictif, sans sous-total imprimé et avec plusieurs dates et numéros. */
export const CONTRACT: DocumentData = {
  type: 'facture',
  champs: {
    fournisseur: 'Gymnase Imaginaire',
    numero: 'K-20417',
    date: '2026-02-02',
    devise: 'CAD',
    lignes: [
      { description: 'Abonnement annuel', quantite: 1, prixUnitaire: 312 },
      { description: "Frais d'inscription", quantite: 1, prixUnitaire: 40 },
    ],
    sousTotal: null,
    taxes: 52.71,
    total: 404.71,
  },
  infos: {
    fournisseurAdresse: '200, boulevard Inventé, Montréal (Québec) H0H 0H0',
    fournisseurTelephone: '514 555-0142',
    fournisseurCourriel: 'bonjour@gymnase.example',
    fournisseurTaxes: 'TPS 000000000 RT0001, TVQ 0000000000 TQ0001',
    clientNom: 'Camille Exemple',
    clientAdresse: '12, avenue Fictive, Laval (Québec) H0H 0H0',
    clientNumero: '5582013',
    echeance: '2026-02-15',
    modalites: '12 versements de 33,73 $',
    periodeDebut: '2026-02-02',
    periodeFin: '2027-02-01',
  },
};

/**
 * Dessine le contrat à déposer pour essayer la lecture d'un document qui n'est pas une facture.
 *
 * Il est hors du jeu de référence, dont l'empreinte ne doit pas changer.
 *
 * @returns le PDF
 */
export function renderContract(): Promise<Buffer> {
  return renderPdf(
    layOut(CONTRACT, {
      ...PLAIN_STYLE,
      amounts: 'fr',
      title: "Contrat d'abonnement no",
      dateLabel: 'Date de début',
      taxLines: [
        { label: 'TPS (5 %)', amount: 17.6 },
        { label: 'TVQ (9,975 %)', amount: 35.11 },
      ],
    }),
  );
}
