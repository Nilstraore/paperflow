import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchFile } from '../api.js';
import { ErrorMessage, Loading } from './Feedback.js';

interface FilePreviewProps {
  readonly id: string;
  readonly filename: string;
  readonly mimeType: string;
}

/** Aperçu du document original. */
export function FilePreview({ id, filename, mimeType }: FilePreviewProps) {
  const file = useQuery({
    queryKey: ['file', id],
    queryFn: () => fetchFile(id),
    // Un fichier ne change jamais.
    staleTime: Infinity,
  });
  const url = useObjectUrl(file.data);

  if (file.isError) {
    return <ErrorMessage error={file.error} onRetry={() => void file.refetch()} />;
  }
  if (!url) {
    return <Loading>Chargement du document…</Loading>;
  }
  return (
    <figure className="preview">
      {mimeType === 'application/pdf' ? (
        <iframe src={`${url}#navpanes=0&view=FitH`} title={`Aperçu de ${filename}`} />
      ) : (
        <img src={url} alt={`Aperçu de ${filename}`} />
      )}
      <figcaption>
        <a href={url} target="_blank" rel="noreferrer">
          Ouvrir dans un nouvel onglet
        </a>
      </figcaption>
    </figure>
  );
}

/** Adresse locale d'un fichier en mémoire, libérée quand elle ne sert plus. */
function useObjectUrl(blob: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      return undefined;
    }
    const created = URL.createObjectURL(blob);
    setUrl(created);
    return () => {
      URL.revokeObjectURL(created);
      setUrl(null);
    };
  }, [blob]);
  return url;
}
