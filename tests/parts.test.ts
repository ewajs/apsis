// Every labelled part of every built model (public/models/index.json) has words in src/ui/parts.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseModelIndex } from '../src/core/models.ts';
import { partTexts } from '../src/ui/parts.ts';

const index = parseModelIndex(
  JSON.parse(readFileSync(new URL('../public/models/index.json', import.meta.url), 'utf8')),
);

describe('partTexts', () => {
  it('names every labelled part of every model, with a note on what it does there', () => {
    for (const { id, labels = [] } of index.models) {
      const texts = partTexts(id, labels);
      expect(texts.map(({ part }) => `${id}:${part}`)).toEqual(
        labels.map(({ part }) => `${id}:${part}`),
      );
      for (const { name, note } of texts) {
        expect(name.trim()).not.toBe('');
        expect(note.trim()).not.toBe('');
      }
    }
  });

  it('starts with five spacecraft, and Voyager 2 shares Voyager 1’s parts', () => {
    const labelled = index.models.filter(({ labels }) => labels?.length).map(({ id }) => id);
    expect(labelled).toEqual(
      expect.arrayContaining(['juno', 'cassini', 'voyager-1', 'voyager-2', 'jwst', 'iss']),
    );
    const parts = (id: string) => index.models.find((model) => model.id === id)?.labels;
    expect(parts('voyager-2')).toEqual(parts('voyager-1'));
  });

  it('leaves out a part it has no words for', () => {
    expect(partTexts('juno', [{ part: 'gravity-wave-detector' }])).toEqual([]);
  });
});
