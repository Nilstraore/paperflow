import { describe, expect, it } from 'vitest';
import { detectMimeType } from './file-type.js';

describe('detectMimeType', () => {
  it.each([
    ['application/pdf', Buffer.from('%PDF-1.7\n')],
    ['image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])],
    ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
  ])('reconnaît %s à ses premiers octets', (mimeType, content) => {
    expect(detectMimeType(content)).toBe(mimeType);
  });

  it.each([
    ['un exécutable Windows', Buffer.from('MZ\x90\x00')],
    ['un exécutable Linux', Buffer.from('\x7fELF')],
    ['du HTML', Buffer.from('<html><script>')],
    ['un fichier vide', Buffer.alloc(0)],
    ['une signature PNG incomplète', Buffer.from([0x89, 0x50, 0x4e])],
  ])('refuse %s', (_name, content) => {
    expect(detectMimeType(content)).toBeNull();
  });
});
