import type { Extraction, InfoField, Reason, ReviewRequestInput } from '@paperflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SyntheticEvent, useState } from 'react';
import { RequestError, submitReview } from '../api.js';
import { describeReason, fieldLabel, INFO_GROUPS, TYPE_LABELS } from '../labels.js';
import {
  emptyLine,
  fromDraft,
  type LineDraft,
  type ReviewDraft,
  SIMPLE_FIELDS,
  type SimpleField,
  toDraft,
} from '../review-draft.js';
import { ErrorMessage } from './Feedback.js';

interface ReviewFormProps {
  readonly documentId: string;
  readonly extraction: Extraction | null;
  readonly reasons: readonly Reason[];
  readonly onDone: () => void;
}

const HINTS: Partial<Record<SimpleField, string>> = {
  date: 'AAAA-MM-JJ',
  devise: 'Trois lettres, comme CAD',
  numero: 'facultatif',
  sousTotal: 'facultatif',
  taxes: 'facultatif',
  moyenPaiement: 'facultatif',
};

/** Formulaire de vérification : corriger et valider, ou rejeter. */
export function ReviewForm({ documentId, extraction, reasons, onDone }: ReviewFormProps) {
  const [draft, setDraft] = useState<ReviewDraft>(() => toDraft(extraction));
  const [reviewer, setReviewer] = useState('');
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [acceptWarnings, setAcceptWarnings] = useState(false);
  // Ouvert dès le départ si le modèle a lu quelque chose à relire ; ensuite, à la main.
  const [hasInfos] = useState(() => Object.values(draft.infos).some((value) => value !== ''));
  const queryClient = useQueryClient();
  const review = useMutation({
    mutationFn: (request: ReviewRequestInput) => submitReview(documentId, request),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      onDone();
    },
  });
  const isIncoherent =
    review.error instanceof RequestError && review.error.code === 'RULES_NOT_MET';

  const setField = (field: SimpleField, value: string) =>
    setDraft((current) => ({ ...current, fields: { ...current.fields, [field]: value } }));
  const setInfo = (field: InfoField, value: string) =>
    setDraft((current) => ({ ...current, infos: { ...current.infos, [field]: value } }));
  const setLine = (key: string, change: Partial<LineDraft>) =>
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.key === key ? { ...line, ...change } : line)),
    }));

  const decide = (decision: 'VALIDATED' | 'REJECTED') => {
    const { data, errors: fieldErrors } = fromDraft(draft);
    const problems: Record<string, string> = decision === 'VALIDATED' ? { ...fieldErrors } : {};
    if (!reviewer.trim()) {
      problems.reviewer = 'Écris ton nom : il est gardé dans l’historique.';
    }
    setErrors(problems);
    const [firstProblem] = Object.keys(problems);
    if (firstProblem) {
      // Le champ existe déjà : seul son message d'erreur va apparaître.
      document.getElementById(inputId(firstProblem))?.focus();
      return;
    }
    const common = { reviewer: reviewer.trim(), ...(comment.trim() && { comment }) };
    if (decision === 'REJECTED') {
      review.mutate({ decision, ...common });
    } else if (data) {
      review.mutate({ decision, ...common, data, acceptWarnings });
    }
  };
  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    decide('VALIDATED');
  };
  const fieldProps = (name: string) => ({
    id: inputId(name),
    'aria-invalid': name in errors,
    'aria-describedby': `${inputId(name)}-aide`,
  });
  const notes = (name: string) => (
    <span id={`${inputId(name)}-aide`} className="field-notes">
      {reasons
        .filter((reason) => reason.champ === name)
        .map(({ code }) => (
          <span key={code} className="mark">
            {describeReason(code)}
          </span>
        ))}
      {errors[name] && <span className="bad">{errors[name]}</span>}
    </span>
  );

  return (
    <form className="sheet" onSubmit={onSubmit} noValidate>
      {reasons
        .filter((reason) => reason.champ === '*')
        .map(({ code }) => (
          <p key={code} className="mark">
            {describeReason(code)} Remplis les champs à partir du document.
          </p>
        ))}
      <fieldset className="choice">
        <legend>Type de document</legend>
        {(['facture', 'recu'] as const).map((type) => (
          <label key={type}>
            <input
              type="radio"
              name="type"
              checked={draft.type === type}
              onChange={() => setDraft((current) => ({ ...current, type }))}
            />
            {TYPE_LABELS[type]}
          </label>
        ))}
      </fieldset>

      <div className="fields">
        {SIMPLE_FIELDS[draft.type].map((field) => (
          <div key={field} className="field">
            <label htmlFor={inputId(field)}>
              {fieldLabel(field)}
              {HINTS[field] && <span className="muted"> ({HINTS[field]})</span>}
            </label>
            <input
              {...fieldProps(field)}
              value={draft.fields[field]}
              inputMode={['sousTotal', 'taxes', 'total'].includes(field) ? 'decimal' : 'text'}
              onChange={(event) => setField(field, event.target.value)}
            />
            {notes(field)}
          </div>
        ))}
      </div>

      {draft.type === 'facture' && (
        <fieldset className="lines">
          <legend>
            Lignes <span className="muted">(facultatif)</span>
          </legend>
          {notes('lignes')}
          {draft.lines.map((line, index) => (
            <div
              key={line.key}
              className="line"
              role="group"
              aria-label={`Ligne ${String(index + 1)}`}
            >
              <label>
                Description
                <input
                  value={line.description}
                  onChange={(event) => setLine(line.key, { description: event.target.value })}
                />
              </label>
              <label>
                Quantité
                <input
                  {...fieldProps(`lignes.${String(index)}`)}
                  inputMode="decimal"
                  value={line.quantite}
                  onChange={(event) => setLine(line.key, { quantite: event.target.value })}
                />
              </label>
              <label>
                Prix unitaire
                <input
                  inputMode="decimal"
                  value={line.prixUnitaire}
                  onChange={(event) => setLine(line.key, { prixUnitaire: event.target.value })}
                />
              </label>
              <button
                type="button"
                disabled={draft.lines.length === 1}
                aria-label={`Retirer la ligne ${String(index + 1)}`}
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    lines: current.lines.filter(({ key }) => key !== line.key),
                  }))
                }
              >
                Retirer
              </button>
              {notes(`lignes.${String(index)}`)}
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              setDraft((current) => ({ ...current, lines: [...current.lines, emptyLine()] }))
            }
          >
            Ajouter une ligne
          </button>
        </fieldset>
      )}

      <details className="infos" open={hasInfos}>
        <summary>
          Coordonnées, paiement et période <span className="muted">(facultatif)</span>
        </summary>
        {INFO_GROUPS.map(({ title, fields }) => (
          <fieldset key={title}>
            <legend>{title}</legend>
            <div className="fields">
              {fields.map(([field, label]) => (
                <label key={field} className="field">
                  {label}
                  <input
                    value={draft.infos[field]}
                    maxLength={1000}
                    onChange={(event) => setInfo(field, event.target.value)}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </details>

      <div className="fields">
        <div className="field">
          <label htmlFor={inputId('reviewer')}>Ton nom</label>
          <input
            {...fieldProps('reviewer')}
            value={reviewer}
            maxLength={100}
            autoComplete="name"
            onChange={(event) => setReviewer(event.target.value)}
          />
          {notes('reviewer')}
        </div>
        <div className="field">
          <label htmlFor={inputId('comment')}>
            Commentaire <span className="muted">(facultatif)</span>
          </label>
          <input
            id={inputId('comment')}
            value={comment}
            maxLength={1000}
            onChange={(event) => setComment(event.target.value)}
          />
        </div>
      </div>

      {review.isError && <ErrorMessage error={review.error} />}
      {(isIncoherent || acceptWarnings) && (
        <label className="confirm">
          <input
            type="checkbox"
            checked={acceptWarnings}
            onChange={(event) => setAcceptWarnings(event.target.checked)}
          />
          J’ai relu : le document est bien écrit ainsi.
        </label>
      )}
      <div className="actions">
        <button type="submit" className="primary" disabled={review.isPending}>
          Valider
        </button>
        <button
          type="button"
          className="danger"
          disabled={review.isPending}
          onClick={() => decide('REJECTED')}
        >
          Rejeter
        </button>
      </div>
    </form>
  );
}

function inputId(name: string): string {
  return `champ-${name}`;
}
