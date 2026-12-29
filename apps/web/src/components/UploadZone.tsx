import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type DragEvent, useRef, useState } from 'react';
import { Link } from 'react-router';
import { RequestError, uploadDocument } from '../api.js';

interface UploadOutcome {
  readonly name: string;
  /** Absent si le fichier a été refusé. */
  readonly id?: string;
  readonly message: string;
}

/** Zone de dépôt, utilisable aussi au clavier par le bouton de choix de fichiers. */
export function UploadZone() {
  const input = useRef<HTMLInputElement>(null);
  const [isOver, setIsOver] = useState(false);
  const queryClient = useQueryClient();
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const outcomes: UploadOutcome[] = [];
      // Un par un : le refus d'un fichier n'empêche pas l'envoi des autres.
      for (const file of files) {
        outcomes.push(await sendOne(file));
      }
      return outcomes;
    },
    onSettled: () => queryClient.invalidateQueries(),
  });
  const send = (files: FileList | null) => {
    if (files && files.length > 0 && !upload.isPending) {
      upload.mutate([...files]);
    }
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsOver(false);
    send(event.dataTransfer.files);
  };

  return (
    <section aria-label="Ajouter des documents">
      <div
        className={isOver ? 'dropzone dropzone-over' : 'dropzone'}
        onDragOver={(event) => {
          event.preventDefault();
          setIsOver(true);
        }}
        onDragLeave={() => setIsOver(false)}
        onDrop={onDrop}
      >
        <p>Dépose ici des factures ou des reçus, en PDF, PNG ou JPEG.</p>
        <button
          type="button"
          className="primary"
          disabled={upload.isPending}
          onClick={() => input.current?.click()}
        >
          {upload.isPending ? 'Envoi en cours…' : 'Choisir des fichiers'}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept="application/pdf,image/png,image/jpeg"
          aria-label="Fichiers à envoyer"
          onChange={(event) => {
            send(event.target.files);
            // Sans cela, choisir deux fois le même fichier ne déclencherait rien.
            event.target.value = '';
          }}
        />
      </div>
      <ul className="outcomes" aria-live="polite">
        {upload.data?.map(({ name, id, message }, index) => (
          <li key={`${String(index)}-${name}`} className={id ? undefined : 'bad'}>
            {id ? <Link to={`/documents/${id}`}>{name}</Link> : name} : {message}
          </li>
        ))}
      </ul>
    </section>
  );
}

async function sendOne(file: File): Promise<UploadOutcome> {
  try {
    const { id, duplicate } = await uploadDocument(file);
    const message = duplicate ? 'déjà reçu, il n’est pas traité une seconde fois.' : 'reçu.';
    return { name: file.name, id, message };
  } catch (error) {
    const message = error instanceof RequestError ? error.message : 'envoi impossible.';
    return { name: file.name, message };
  }
}
