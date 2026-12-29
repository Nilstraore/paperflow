import type { Infos } from '@paperflow/shared';
import { formatReadDate, INFO_GROUPS } from '../labels.js';
import { CopyButton } from './CopyButton.js';

/**
 * Coordonnées, paiement et période. Une information absente du document n'est pas affichée.
 *
 * Les courriels et les sites restent du texte : un document piégé pourrait contenir une fausse
 * adresse, et un lien inviterait à la suivre.
 */
export function InfoPanels({ infos }: { infos: Infos | undefined }) {
  if (!infos) {
    return (
      <p className="notice">
        Cette lecture ne contient ni coordonnées ni échéance. Relance la lecture pour les obtenir.
      </p>
    );
  }
  const groups = INFO_GROUPS.map(({ title, fields }) => ({
    title,
    rows: fields.flatMap(([field, label]) => {
      const value = infos[field];
      return value ? [{ field, label, value: formatReadDate(value) }] : [];
    }),
  })).filter(({ rows }) => rows.length > 0);

  return (
    <div className="panels">
      {groups.map(({ title, rows }) => (
        <section key={title} className="panel">
          <h2>{title}</h2>
          <dl>
            {rows.map(({ field, label, value }) => (
              <div key={field}>
                <dt>{label}</dt>
                <dd>
                  {value}
                  <CopyButton label={`${label}, ${title.toLowerCase()}`} value={value} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
