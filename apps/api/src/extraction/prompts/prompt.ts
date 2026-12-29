/** Consignes versionnées. Une version publiée ne change plus : on en crée une nouvelle. */
export interface Prompt {
  readonly version: string;
  readonly system: string;
  readonly user: string;
}
