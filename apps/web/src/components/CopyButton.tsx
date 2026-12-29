import { useEffect, useState } from 'react';
import { Icon } from './Icon.js';

/** Copie une valeur. Absent si le navigateur l'interdit, comme sur une page sans HTTPS. */
export function CopyButton({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) {
      return undefined;
    }
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  // Le type l'annonce toujours présent, mais il manque hors HTTPS et localhost.
  const clipboard = navigator.clipboard as Clipboard | undefined;
  if (!clipboard) {
    return null;
  }
  return (
    <button
      type="button"
      className={copied ? 'copy copied' : 'copy'}
      aria-label={copied ? `${label} : copié` : `Copier : ${label}`}
      onClick={() => {
        clipboard.writeText(value).then(
          () => setCopied(true),
          () => setCopied(false),
        );
      }}
    >
      <Icon name={copied ? 'check' : 'copy'} />
    </button>
  );
}
