/** Tracés dans une grille de 24 sur 24. */
const PATHS = {
  documents: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h4',
  review: 'M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3M13 20h7',
  suppliers:
    'M4 10l1.5-6h13L20 10M4 10a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 10M6 13v7h12v-7M10 20v-4h4v4',
  dashboard: 'M4 20V4M4 20h16M8.5 16v-4M13 16V7M17.5 16v-6',
  health: 'M3 12h4l2.5-6 4 12 2.5-6h5',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5L20 20',
  upload: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M4 15v5h16v-5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  back: 'M11 5l-7 7 7 7M4 12h16',
} as const;

/** Icône décorative : le texte voisin, ou `aria-label`, dit la même chose. */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
