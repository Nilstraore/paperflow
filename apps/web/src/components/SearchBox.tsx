import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.js';

/** Attente après la dernière frappe, pour ne pas interroger l'API à chaque lettre. */
const DELAY_MS = 300;

interface SearchBoxProps {
  /** Recherche en cours, lue dans l'adresse de la page. */
  readonly value: string;
  readonly onSearch: (text: string) => void;
}

/** Champ de recherche qui se déclenche tout seul après une courte pause. */
export function SearchBox({ value, onSearch }: SearchBoxProps) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSent = useRef(value);

  useEffect(() => {
    // L'adresse a changé sans nous, par exemple avec « Précédent ».
    if (value !== lastSent.current) {
      lastSent.current = value;
      setText(value);
    }
  }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onChange = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      lastSent.current = next.trim();
      onSearch(lastSent.current);
    }, DELAY_MS);
  };

  return (
    <search className="search">
      <Icon name="search" />
      <input
        type="search"
        aria-label="Chercher un document"
        placeholder="Fichier, fournisseur ou client"
        maxLength={100}
        value={text}
        onChange={(event) => onChange(event.target.value)}
      />
    </search>
  );
}
