/** Consignes versionnées. Une version publiée ne change plus : on en crée une nouvelle. */
export interface Prompt {
  readonly version: string;
  readonly system: string;
  readonly user: string;
  /** Vrai si le prompt demande aussi les coordonnées, l'échéance et la période. */
  readonly readsInfos?: boolean;
}
