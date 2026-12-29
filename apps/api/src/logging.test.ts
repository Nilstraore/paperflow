import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from './logging.js';
import { runWithContext } from './request-context.js';

describe('Journal', () => {
  afterEach(() => vi.restoreAllMocks());

  it('ajoute l’identifiant en cours, même après une attente', async () => {
    const lines: Record<string, unknown>[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((line) => {
      lines.push(JSON.parse(String(line)) as Record<string, unknown>);
      return true;
    });
    const logger = createLogger();
    await Promise.all(
      ['a', 'b'].map((documentId) =>
        runWithContext({ documentId }, async () => {
          await Promise.resolve();
          logger.log(`fin ${documentId}`);
        }),
      ),
    );
    logger.log('sans contexte');
    vi.restoreAllMocks();

    expect(lines.map(({ message, documentId }) => [message, documentId])).toEqual([
      ['fin a', 'a'],
      ['fin b', 'b'],
      ['sans contexte', undefined],
    ]);
  });
});
