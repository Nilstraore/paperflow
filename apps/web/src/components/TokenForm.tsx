import { useQueryClient } from '@tanstack/react-query';
import { type SyntheticEvent, useState } from 'react';
import { accessToken } from '../token.js';

/** Demande le jeton quand l'API est protégée. */
export function TokenForm() {
  // Un jeton déjà enregistré et pourtant refusé est donc faux.
  const wasRefused = accessToken.read() !== null;
  const [token, setToken] = useState('');
  const queryClient = useQueryClient();
  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    accessToken.save(token.trim());
    void queryClient.resetQueries();
  };

  return (
    <form className="token sheet" onSubmit={onSubmit}>
      <h1>Accès protégé</h1>
      <p>Entre le jeton défini par API_TOKEN dans le fichier .env du serveur.</p>
      <div className="field">
        <label htmlFor="jeton">Jeton d’accès</label>
        <input
          id="jeton"
          type="password"
          autoComplete="current-password"
          required
          aria-describedby="jeton-aide"
          value={token}
          onChange={(event) => setToken(event.target.value)}
        />
        <span id="jeton-aide" className="bad">
          {wasRefused && 'Ce jeton a été refusé.'}
        </span>
      </div>
      <div className="actions">
        <button type="submit" className="primary">
          Entrer
        </button>
      </div>
    </form>
  );
}
