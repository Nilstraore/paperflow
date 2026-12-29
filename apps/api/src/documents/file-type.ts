/** Types de fichiers acceptés. */
export type AcceptedMimeType = 'application/pdf' | 'image/png' | 'image/jpeg';

const SIGNATURES: ReadonlyArray<readonly [AcceptedMimeType, Buffer]> = [
  ['application/pdf', Buffer.from('%PDF-')],
  ['image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff])],
];

/**
 * Détermine le type réel d'un fichier d'après ses premiers octets.
 *
 * L'extension et le type annoncé par le navigateur sont ignorés : l'expéditeur les choisit.
 *
 * @param content contenu du fichier
 * @returns le type, ou `null` s'il n'est pas accepté
 */
export function detectMimeType(content: Buffer): AcceptedMimeType | null {
  const match = SIGNATURES.find(([, signature]) =>
    content.subarray(0, signature.length).equals(signature),
  );
  return match?.[0] ?? null;
}
