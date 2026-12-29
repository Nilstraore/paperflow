import {
  ApiErrorSchema,
  type AuditEventView,
  AuditEventSchema,
  type DocumentPage,
  DocumentPageSchema,
  type DocumentStatus,
  type FullDocument,
  FullDocumentSchema,
  HealthResponseSchema,
  type HealthResponse,
  type ReviewQueue,
  ReviewQueueSchema,
  type ReviewRequestInput,
  type Stats,
  StatsSchema,
  type SupplierList,
  SupplierListSchema,
  type UploadResponse,
  UploadResponseSchema,
} from '@paperflow/shared';
import { z } from 'zod';
import { accessToken } from './token.js';

/** Erreur dont le message peut être montré tel quel à l'utilisateur. */
export class RequestError extends Error {
  override readonly name = 'RequestError';

  /**
   * @param message explication en français
   * @param code code de l'API, ou `NETWORK` si elle n'a pas répondu
   * @param details précisions, par exemple un champ par ligne
   */
  constructor(
    message: string,
    readonly code: string,
    readonly details: readonly string[] = [],
  ) {
    super(message);
  }
}

/**
 * Appelle l'API.
 *
 * @throws RequestError si l'API est injoignable ou refuse la demande
 */
async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    const token = accessToken.read();
    const headers = new Headers(init?.headers);
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
    response = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    throw new RequestError("L'API ne répond pas. Vérifie qu'elle est démarrée.", 'NETWORK');
  }
  if (response.ok) {
    return response;
  }
  const body = ApiErrorSchema.safeParse(await response.json().catch(() => null));
  if (body.success) {
    throw new RequestError(body.data.message, body.data.code, body.data.details);
  }
  // Un relais (Vite ou Nginx) répond à la place de l'API quand elle est arrêtée.
  throw new RequestError(`Réponse inattendue du serveur (${String(response.status)}).`, 'NETWORK');
}

async function getJson<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(await (await request(path)).json());
}

/**
 * Lit l'état de l'application.
 *
 * Le code 503 n'est pas traité comme un échec : l'API a répondu et décrit elle-même le problème.
 *
 * @returns l'état, validé par le schéma partagé
 * @throws Error si l'API est injoignable ou si sa réponse n'a pas la forme attendue
 */
export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch('/api/health');
  return HealthResponseSchema.parse(await response.json());
}

/** Ce que montre la liste des documents. */
export interface DocumentFilter {
  /** Numéro de page, à partir de 1. */
  readonly page: number;
  /** Ne garde que cet état. */
  readonly status: DocumentStatus | null;
  /** Texte cherché dans le fichier, le fournisseur et le client. */
  readonly text: string;
}

/** @param filter page, état et recherche */
export function fetchDocuments({ page, status, text }: DocumentFilter): Promise<DocumentPage> {
  const query = new URLSearchParams({
    page: String(page),
    ...(status && { status }),
    ...(text && { q: text }),
  });
  return getJson(`/documents?${query.toString()}`, DocumentPageSchema);
}

/** @param id identifiant du document */
export function fetchDocument(id: string): Promise<FullDocument> {
  return getJson(`/documents/${encodeURIComponent(id)}`, FullDocumentSchema);
}

/** @param id identifiant du document */
export function fetchAudit(id: string): Promise<AuditEventView[]> {
  return getJson(`/documents/${encodeURIComponent(id)}/audit`, z.array(AuditEventSchema));
}

/**
 * Le fichier passe par `fetch` et non par une adresse directe, pour que chaque lecture suive le même
 * chemin que le reste de l'API.
 *
 * @param id identifiant du document
 */
export async function fetchFile(id: string): Promise<Blob> {
  return (await request(`/documents/${encodeURIComponent(id)}/file`)).blob();
}

/** @param file fichier choisi par l'utilisateur */
export async function uploadDocument(file: File): Promise<UploadResponse> {
  const body = new FormData();
  body.append('file', file);
  const response = await request('/documents', { method: 'POST', body });
  return UploadResponseSchema.parse(await response.json());
}

/** @param id identifiant du document à traiter de nouveau */
export async function reprocessDocument(id: string): Promise<void> {
  await request(`/documents/${encodeURIComponent(id)}/reprocess`, { method: 'POST' });
}

/** Lit les chiffres du tableau de bord. */
export function fetchStats(): Promise<Stats> {
  return getJson('/stats', StatsSchema);
}

/** Lit les fournisseurs des documents validés. */
export function fetchSuppliers(): Promise<SupplierList> {
  return getJson('/suppliers', SupplierListSchema);
}

/** @param page numéro de page, à partir de 1 */
export function fetchReviewQueue(page: number): Promise<ReviewQueue> {
  return getJson(`/reviews/queue?page=${String(page)}`, ReviewQueueSchema);
}

/**
 * @param id identifiant du document
 * @param review décision du réviseur
 */
export async function submitReview(id: string, review: ReviewRequestInput): Promise<void> {
  await request(`/documents/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(review),
  });
}
