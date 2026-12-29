import type { Extraction } from '@paperflow/shared';
import { describe, expect, it } from 'vitest';
import { emptyLine, fromDraft, type ReviewDraft, toDraft } from './review-draft.js';

const EXTRACTION = {
  type: 'facture',
  champs: {
    fournisseur: 'Atelier Fictif',
    numero: null,
    date: '2026-04-02',
    devise: 'CAD',
    lignes: [{ description: 'Pose', quantite: 2, prixUnitaire: 50 }],
    sousTotal: 100,
    taxes: 0,
    total: 100,
  },
} as unknown as Extraction;

/** Formulaire prérempli, dont on change quelques champs. */
function draft(fields: Partial<ReviewDraft['fields']> = {}): ReviewDraft {
  const initial = toDraft(EXTRACTION);
  return { ...initial, fields: { ...initial.fields, numero: 'F-1', ...fields } };
}

describe('Formulaire de revue', () => {
  it('garde les valeurs lues, zéro compris, et laisse vide ce qui manque', () => {
    const { fields, lines } = toDraft(EXTRACTION);

    expect(fields).toMatchObject({ fournisseur: 'Atelier Fictif', numero: '', taxes: '0' });
    expect(lines[0]).toMatchObject({ description: 'Pose', quantite: '2', prixUnitaire: '50' });
  });

  it('propose une facture vide si rien n’a été lu', () => {
    expect(toDraft(null)).toMatchObject({ type: 'facture', lines: [{ quantite: '1' }] });
  });

  it('comprend la virgule et les espaces dans les montants', () => {
    const { data } = fromDraft(draft({ total: '1\u202f234,50' }));

    expect(data?.champs.total).toBe(1234.5);
  });

  it.each([
    ['fournisseur', ''],
    ['date', '02/04/2026'],
    ['devise', 'dollars'],
    ['total', ''],
    ['total', 'douze'],
    ['taxes', '-3'],
  ])('refuse %s = « %s » avec un message', (field, value) => {
    const { data, errors } = fromDraft(draft({ [field]: value }));

    expect(data).toBeNull();
    expect(Object.keys(errors ?? {})).toEqual([field]);
  });

  it('accepte un contrat sans numéro, sous-total, taxes ni lignes', () => {
    const { data } = fromDraft({
      ...draft({ numero: '', sousTotal: ' ', taxes: '' }),
      lines: [emptyLine()],
    });

    expect(data?.champs).toMatchObject({
      numero: null,
      sousTotal: null,
      taxes: null,
      lignes: null,
    });
  });

  it('désigne la ligne incomplète', () => {
    const initial = draft();
    const { errors } = fromDraft({
      ...initial,
      lines: [...initial.lines, { key: 'x', description: 'Vis', quantite: '0', prixUnitaire: '1' }],
    });

    expect(Object.keys(errors ?? {})).toEqual(['lignes.1']);
  });

  it('change de type sans garder les champs de l’autre', () => {
    const { data } = fromDraft({ ...draft(), type: 'recu' });

    expect(data).toEqual({
      type: 'recu',
      champs: {
        fournisseur: 'Atelier Fictif',
        date: '2026-04-02',
        devise: 'CAD',
        total: 100,
        moyenPaiement: null,
      },
      infos: {},
    });
  });

  it('garde les informations remplies et oublie les autres', () => {
    const infos = { clientNom: ' Client Fictif ', echeance: '' };
    const initial = toDraft({ ...EXTRACTION, infos });

    expect(initial.infos).toMatchObject({ ...infos, commande: '' });
    expect(fromDraft({ ...draft(), infos: initial.infos }).data?.infos).toEqual({
      clientNom: 'Client Fictif',
    });
  });
});
