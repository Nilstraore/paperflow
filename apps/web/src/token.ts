const KEY = 'paperflow-jeton';

/** Jeton d'accès de l'onglet. `sessionStorage` l'oublie à la fermeture. */
export const accessToken = {
  /** @returns le jeton, ou `null` */
  read: (): string | null => sessionStorage.getItem(KEY),
  /** @param token jeton saisi par l'utilisateur */
  save: (token: string): void => sessionStorage.setItem(KEY, token),
};
