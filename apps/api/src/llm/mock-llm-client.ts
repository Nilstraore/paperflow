import { type DocumentData, DocumentDataSchema, type Extraction } from '@paperflow/shared';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { readDemoData } from '../synthetic/demo-data.js';
import { LlmClient, LlmError, type LlmRequest, type LlmResponse } from './llm-client.js';

const SUPPLIERS = [
  'Papeterie Exemple',
  'Fournitures Boréales',
  'Atelier Fictif',
  'Quincaillerie Modèle',
];
const PRODUCTS = ['Ramette de papier', 'Lampe de bureau', 'Câble réseau', 'Classeur'];

/**
 * Faux client du mode démo : gratuit, sans clé et sans réseau.
 *
 * Il ne lit pas le document. Il rend les données jointes aux documents de démonstration ou, pour tout
 * autre fichier, invente des données stables à partir de son contenu. Un mot dans le nom du fichier
 * choisit le cas à montrer (liste dans le README).
 */
export class MockLlmClient extends LlmClient {
  readonly model = 'demo-simule';

  /** @param delayMs attente simulée, pour que les états intermédiaires soient visibles */
  constructor(private readonly delayMs = 0) {
    super();
  }

  /** @inheritdoc */
  async extract({ content, filename, previousErrors }: LlmRequest): Promise<LlmResponse> {
    await sleep(this.delayMs);
    const name = filename.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const has = (word: string) => name.includes(word);
    const digest = createHash('sha256').update(content).digest();

    if (has('panne')) {
      throw new LlmError("Panne simulée de l'API.", true);
    }

    const embedded = DocumentDataSchema.safeParse(readDemoData(content));
    let output: unknown = embedded.success
      ? withConfidence(embedded.data)
      : has('recu')
        ? receiptFrom(digest)
        : invoiceFrom(digest);
    if (has('incoheren')) output = edit(output, { total: 1 });
    if (has('futur')) output = edit(output, { date: '2099-01-01' });
    if (has('illisible')) output = edit(output, { fournisseur: null }, { fournisseur: 'faible' });
    if (has('incertain')) output = edit(output, {}, { total: 'faible' });
    if (has('flou') || (has('essai') && previousErrors.length === 0)) {
      output = edit(output, { date: 'illisible', total: '12O,5' });
    }

    return {
      model: this.model,
      output,
      stopReason: 'tool_use',
      inputTokens: 1500 + byte(digest, 10) * 4,
      outputTokens: 300 + byte(digest, 11),
      latencyMs: this.delayMs,
    };
  }
}

const byte = (digest: Buffer, index: number): number => digest[index] ?? 0;
const round = (amount: number): number => Math.round(amount * 100) / 100;

/** Une confiance haute pour chaque champ imprimé. */
function withConfidence(data: DocumentData): unknown {
  const confiance = Object.fromEntries(
    Object.entries(data.champs).map(([champ, value]) => [
      champ,
      value === null ? 'absente' : 'haute',
    ]),
  );
  return { ...data, confiance };
}

function invoiceFrom(digest: Buffer): Extraction {
  const lignes = [0, 1].map((line) => ({
    description: PRODUCTS[byte(digest, line) % PRODUCTS.length] ?? 'Article',
    quantite: 1 + (byte(digest, 2 + line) % 9),
    prixUnitaire: 5 + byte(digest, 4 + line) / 4,
  }));
  const sousTotal = round(lignes.reduce((sum, line) => sum + line.quantite * line.prixUnitaire, 0));
  const taxes = round(sousTotal * 0.15);
  return {
    type: 'facture',
    champs: {
      fournisseur: SUPPLIERS[byte(digest, 6) % SUPPLIERS.length] ?? 'Fournisseur',
      numero: `F-2026-${String(1000 + byte(digest, 7) * 7)}`,
      date: dateFrom(digest),
      devise: 'CAD',
      lignes,
      sousTotal,
      taxes,
      total: round(sousTotal + taxes),
    },
    confiance: {
      fournisseur: 'haute',
      numero: 'haute',
      date: 'haute',
      devise: 'haute',
      lignes: 'haute',
      sousTotal: 'haute',
      taxes: 'haute',
      total: 'haute',
    },
  };
}

function receiptFrom(digest: Buffer): Extraction {
  return {
    type: 'recu',
    champs: {
      fournisseur: SUPPLIERS[byte(digest, 6) % SUPPLIERS.length] ?? 'Fournisseur',
      date: dateFrom(digest),
      devise: 'CAD',
      total: 4 + byte(digest, 4) / 4,
      moyenPaiement: byte(digest, 5) % 2 ? 'carte' : null,
    },
    confiance: {
      fournisseur: 'haute',
      date: 'haute',
      devise: 'haute',
      total: 'haute',
      moyenPaiement: 'moyenne',
    },
  };
}

function dateFrom(digest: Buffer): string {
  const month = String(1 + (byte(digest, 8) % 11)).padStart(2, '0');
  const day = String(1 + (byte(digest, 9) % 28)).padStart(2, '0');
  return `2026-${month}-${day}`;
}

/** Remplace des champs, y compris par des valeurs invalides que le schéma devra refuser. */
function edit(output: unknown, champs: object, confiance: object = {}): unknown {
  const extraction = output as Extraction;
  return {
    ...extraction,
    champs: { ...extraction.champs, ...champs },
    confiance: { ...extraction.confiance, ...confiance },
  };
}
