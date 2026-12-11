import { afterEach, describe, expect, it, vi } from 'vitest';
import afterCoverage from '../../tests/fixtures/horizons/error-after-coverage.json';
import noSuchRecord from '../../tests/fixtures/horizons/error-no-such-record.json';
import juno from '../../tests/fixtures/horizons/juno.json';
import type { Body } from './bodies.ts';
import { fetchSamples } from './horizons-client.ts';

// Recorded answers (tests/fixtures/horizons) in place of the network.
function answering(...answers: unknown[]) {
  const urls: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      urls.push(new URL(url));
      return Promise.resolve(Response.json(answers.shift()));
    }),
  );
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  return urls;
}
const stopOf = (url: URL) => url.searchParams.get('STOP_TIME');

const mro = (): Body => ({
  id: 'mro',
  horizonsId: '-74',
  kind: 'spacecraft',
  coverage: { from: '2005-08-13', to: '2027-01-17' },
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('fetchSamples', () => {
  it('follows a coverage Horizons has narrowed: once more, to its last whole day', async () => {
    const urls = answering(afterCoverage, juno);
    const body = mro();
    const samples = await fetchSamples(body, '2026-01-01', '2036-12-10', '1d');
    expect(samples).toHaveLength(4);
    expect(urls.map(stopOf)).toEqual(["'2027-01-17'", "'2027-01-03'"]);
    expect(body.coverage).toEqual({ from: '2005-08-13', to: '2027-01-03' });
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/^::warning::mro: /));
  });

  it('leaves the catalogue record it was built from as it was', async () => {
    answering(afterCoverage, juno);
    const catalogue = { from: '2005-08-13', to: '2027-01-17' };
    await fetchSamples({ ...mro(), coverage: catalogue }, '2026-01-01', '2036-12-10', '1d');
    expect(catalogue.to).toBe('2027-01-17');
  });

  it('stops on any other refusal, and on a second one', async () => {
    answering(noSuchRecord);
    await expect(fetchSamples(mro(), '2026-01-01', '2036-12-10', '1d')).rejects.toThrow(
      /No such record/,
    );
    answering(afterCoverage, afterCoverage);
    await expect(fetchSamples(mro(), '2026-01-01', '2036-12-10', '1d')).rejects.toThrow(
      /No ephemeris/,
    );
  });
});
