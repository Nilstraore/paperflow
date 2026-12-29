import type { Stats } from '@paperflow/shared';
import { formatCost, formatDay } from '../labels.js';

const HEIGHT = 140;
const SLOT = 20;
const GAP = 4;

/** Dépense par jour. Une seule série, donc une seule couleur et pas de légende. */
export function CostChart({ daily }: { daily: Stats['costs']['daily'] }) {
  const highest = Math.max(...daily.map(({ costUsd }) => costUsd));
  const spending = daily.filter(({ costUsd }) => costUsd > 0);
  if (highest === 0) {
    return <p className="empty">Aucune dépense sur les 30 derniers jours.</p>;
  }
  const width = daily.length * SLOT;
  const [first] = daily;
  const last = daily.at(-1);

  return (
    <figure className="chart">
      <p className="muted">Jour le plus cher : {formatCost(highest)}</p>
      <svg
        viewBox={`0 0 ${String(width)} ${String(HEIGHT)}`}
        role="img"
        aria-label="Dépense par jour sur 30 jours. Les valeurs sont dans le tableau ci-dessous."
      >
        {daily.map(({ day, costUsd }, index) => {
          const height = (costUsd / highest) * (HEIGHT - 2);
          const x = index * SLOT;
          return (
            <g key={day} className="day">
              <title>{`${formatDay(day)} : ${formatCost(costUsd)}`}</title>
              {/* Toute la hauteur réagit au survol, même quand la barre est minuscule. */}
              <rect x={x} width={SLOT} height={HEIGHT} className="target" />
              {costUsd > 0 && (
                <path d={barPath(x + GAP / 2, HEIGHT - height, SLOT - GAP, height)} />
              )}
            </g>
          );
        })}
        <line x1="0" x2={width} y1={HEIGHT} y2={HEIGHT} />
      </svg>
      <figcaption className="muted">
        <span>{first && formatDay(first.day)}</span>
        <span>{last && formatDay(last.day)}</span>
      </figcaption>
      <details>
        <summary>Voir les valeurs</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Jour</th>
              <th scope="col" className="number">
                Coût
              </th>
            </tr>
          </thead>
          <tbody>
            {spending.map(({ day, costUsd }) => (
              <tr key={day}>
                <td>{formatDay(day)}</td>
                <td className="number">{formatCost(costUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Barre posée sur l'axe, arrondie en haut seulement. */
function barPath(x: number, y: number, width: number, height: number): string {
  const radius = Math.min(4, height);
  return `M${x},${y + height}v${radius - height}q0,${-radius} ${radius},${-radius}h${width - 2 * radius}q${radius},0 ${radius},${radius}v${height - radius}z`;
}
