import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { DocumentData, Infos } from '@paperflow/shared';
import { APP_CONFIG, type AppConfig } from './config/app-config.js';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { PrismaService } from './database/prisma.service.js';
import { DocumentsModule } from './documents/documents.module.js';
import { DocumentsService } from './documents/documents.service.js';
import { JobProcessor } from './jobs/job-processor.js';
import { ProcessingModule } from './jobs/processing.module.js';
import { createLogger } from './logging.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { ReviewsService } from './reviews/reviews.service.js';
import { renderDemoPdf } from './synthetic/synthetic-pdf.js';

/** Rassemble les services nécessaires au remplissage de la base. */
@Module({
  imports: [ConfigModule, DatabaseModule, DocumentsModule, ProcessingModule, ReviewsModule],
})
class SeedModule {}

/** Le client de toutes les factures de démonstration. */
const CLIENT: Infos = {
  clientNom: 'Entreprise Démonstration',
  clientAdresse: '12, avenue Fictive, Laval (Québec) H0H 0H0',
  clientCourriel: 'comptes@client.example',
};

/**
 * Coordonnées fictives d'un fournisseur. Le domaine `example` est réservé aux exemples et les numéros
 * 555-01xx ne sont attribués à personne.
 */
function supplier(rue: string, ville: string, phone: string, domain: string): Infos {
  return {
    fournisseurAdresse: `${rue}, ${ville} (Québec) H0H 0H0`,
    fournisseurTelephone: phone,
    fournisseurCourriel: `facturation@${domain}.example`,
    fournisseurSite: `${domain}.example`,
    fournisseurTaxes: 'TPS 000000000 RT0001, TVQ 0000000000 TQ0001',
  };
}

/** Facture fictive et cohérente. */
function invoice(
  fournisseur: string,
  numero: string,
  date: string,
  lignes: NonNullable<Extract<DocumentData, { type: 'facture' }>['champs']['lignes']>,
  infos: Infos,
): DocumentData {
  const sousTotal = lignes.reduce((sum, line) => sum + line.quantite * line.prixUnitaire, 0);
  const taxes = Math.round(sousTotal * 14.975) / 100;
  return {
    type: 'facture',
    champs: {
      fournisseur,
      numero,
      date,
      devise: 'CAD',
      lignes,
      sousTotal,
      taxes,
      total: Math.round((sousTotal + taxes) * 100) / 100,
    },
    infos: { ...CLIENT, ...infos },
  };
}

const DOCUMENTS: { filename: string; data: DocumentData; review?: 'VALIDATED' | 'REJECTED' }[] = [
  {
    filename: 'facture-papeterie.pdf',
    data: invoice(
      'Papeterie Exemple',
      'F-2026-0412',
      '2026-03-04',
      [
        { description: 'Ramette de papier', quantite: 10, prixUnitaire: 6.5 },
        { description: 'Classeur', quantite: 4, prixUnitaire: 5.25 },
      ],
      {
        ...supplier('45, rue des Modèles', 'Montréal', '514 555-0118', 'papeterie'),
        clientNumero: 'C-1042',
        commande: 'BC-318',
        echeance: '2026-04-03',
        modalites: 'Net 30 jours',
      },
    ),
  },
  {
    filename: 'recu-cafe.pdf',
    data: {
      type: 'recu',
      champs: {
        fournisseur: 'Café Modèle',
        date: '2026-05-19',
        devise: 'CAD',
        total: 14.35,
        moyenPaiement: 'carte',
      },
      infos: {
        fournisseurAdresse: '8, place Inventée, Québec (Québec) H0H 0H0',
        fournisseurTelephone: '418 555-0133',
      },
    },
  },
  {
    filename: 'facture-incoherente.pdf',
    data: invoice(
      'Atelier Fictif',
      'AF-1187',
      '2026-06-22',
      [{ description: 'Réparation', quantite: 3, prixUnitaire: 85 }],
      {
        ...supplier('310, chemin Fictif', 'Longueuil', '450 555-0171', 'atelier'),
        echeance: '2026-07-22',
        modalites: 'Net 30 jours',
      },
    ),
  },
  {
    filename: 'facture-floue.pdf',
    data: invoice(
      'Fournitures Boréales',
      'FB-20931',
      '2026-08-11',
      [{ description: 'Lampe de bureau', quantite: 2, prixUnitaire: 49.9 }],
      {
        ...supplier('77, rue Boréale', 'Saguenay', '418 555-0190', 'boreales'),
        echeance: '2026-09-10',
      },
    ),
  },
  {
    filename: 'facture-incertaine.pdf',
    data: invoice(
      'Quincaillerie Modèle',
      'QM-551',
      '2026-09-02',
      [{ description: 'Boîte de vis', quantite: 12, prixUnitaire: 3.75 }],
      {
        ...supplier('1020, rue du Gabarit', 'Sherbrooke', '819 555-0126', 'quincaillerie'),
        clientNumero: '77-204',
        echeance: '2026-10-02',
        modalites: '2 % si payé en 10 jours, net 30 jours',
      },
    ),
    review: 'VALIDATED',
  },
  {
    filename: 'photo-floue.pdf',
    data: invoice(
      'Imprimerie Imaginaire',
      'II-77',
      '2026-10-15',
      [{ description: 'Affiches', quantite: 50, prixUnitaire: 1.2 }],
      {
        ...supplier('5, impasse Imaginaire', 'Gatineau', '819 555-0154', 'imprimerie'),
        periodeDebut: '2026-10-01',
        periodeFin: '2026-10-31',
      },
    ),
    review: 'REJECTED',
  },
];

/**
 * Remplit une base vide avec des documents fictifs, en mode démo seulement.
 *
 * Les documents suivent le vrai parcours (téléversement, file, extraction, revue) : l'historique
 * affiché est donc identique à celui d'un document normal.
 */
const logger = createLogger();
const app = await NestFactory.createApplicationContext(SeedModule, { logger });
try {
  const isDemo = app.get<AppConfig>(APP_CONFIG).mode === 'demo';
  const isEmpty = (await app.get(PrismaService).document.count()) === 0;
  if (isDemo && isEmpty) {
    for (const { filename, data, review } of DOCUMENTS) {
      const file = await renderDemoPdf(data);
      const { id } = await app.get(DocumentsService).upload(filename, file);
      // Rien n'est traité si le plafond de coût est nul : le document reste alors en attente.
      const wasRead = await app.get(JobProcessor).runNext();
      if (review && wasRead) {
        const reviewer = 'Réviseur de démonstration';
        await app
          .get(ReviewsService)
          .decide(
            id,
            review === 'VALIDATED'
              ? { decision: review, reviewer, data, acceptWarnings: false }
              : { decision: review, reviewer, comment: 'Photo illisible, à reprendre.' },
          );
      }
    }
    logger.log(`${String(DOCUMENTS.length)} documents de démonstration créés.`);
  } else {
    logger.log('Aucun document de démonstration à créer.');
  }
} finally {
  await app.close();
}
