import { describe, expect, it } from 'vitest';
import { localDate } from './clock.js';

describe('localDate', () => {
  it('donne la date du fuseau, pas celle du temps universel', () => {
    const instant = new Date('2026-12-29T01:00:00Z');

    expect(localDate(instant, 'America/Toronto')).toBe('2026-12-28');
    expect(localDate(instant, 'UTC')).toBe('2026-12-29');
  });
});
