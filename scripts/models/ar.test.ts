import { readFileSync, readdirSync } from 'node:fs';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { ROOM_LENGTH_M, arFile, parseBodyArIndex } from '../../src/core/ar.ts';
import { parseModelIndex } from '../../src/core/models.ts';
import { readObjects } from '../data/objects.ts';

/** What the phones' AR viewers are sure to read: plain glTF, no compression extensions. */
const PLAIN = new Set(['KHR_materials_emissive_strength', 'KHR_texture_transform']);
const AR = 'public/models/ar';

describe('the AR copies (public/models/ar)', async () => {
  const io = new NodeIO();
  const files = readdirSync(AR).filter((file) => file.endsWith('.glb'));
  const { models } = parseModelIndex(JSON.parse(readFileSync('public/models/index.json', 'utf8')));
  const bodies = readObjects().filter((object) => object.kind !== 'spacecraft');
  const measured = parseBodyArIndex(JSON.parse(readFileSync(`${AR}/bodies.json`, 'utf8'))).bodies;

  it('exist for every model in both sizes, and every natural body at 1 m, in both formats', () => {
    const formats = ['glb', 'usdz'] as const;
    const wanted = [
      ...models.flatMap((model) =>
        (['real', 'room'] as const).flatMap((size) =>
          formats.map((format) => arFile(model.id, size, format)),
        ),
      ),
      ...bodies.flatMap((body) => formats.map((format) => arFile(body.id, 'room', format))),
      'bodies.json',
    ];
    expect(readdirSync(AR).sort()).toEqual(wanted.sort());
  });

  it('measures every natural body, at its real size', () => {
    expect(measured.map((entry) => entry.id).sort()).toEqual(bodies.map((b) => b.id).sort());
    const jupiter = measured.find((entry) => entry.id === 'jupiter')!;
    expect(jupiter.lengthM).toBeCloseTo(2 * 69_911_000, -4);
  });

  for (const body of bodies) {
    it(`${body.id}: 1 m along its longest side`, async () => {
      const document = await io.read(`${AR}/${arFile(body.id, 'room', 'glb')}`);
      const { min, max } = getBounds(document.getRoot().listScenes()[0]!);
      const size = [0, 1, 2].map((axis) => max[axis]! - min[axis]!);
      expect(Math.max(...size)).toBeCloseTo(ROOM_LENGTH_M, 3);
    });
  }

  for (const file of files) {
    it(`${file}: plain glTF, standing on the floor, centred`, async () => {
      const document = await io.read(`${AR}/${file}`);
      const used = document
        .getRoot()
        .listExtensionsUsed()
        .map((extension) => extension.extensionName);
      expect(used.filter((name) => !PLAIN.has(name))).toEqual([]);
      const { min, max } = getBounds(document.getRoot().listScenes()[0]!);
      expect(min[1]).toBeCloseTo(0, 3);
      expect((min[0] + max[0]) / 2).toBeCloseTo(0, 3);
      expect((min[2] + max[2]) / 2).toBeCloseTo(0, 3);
    });
  }

  for (const model of models) {
    it(`${model.id}: 1 m long in its room size, and measured in the index`, async () => {
      const bounds = async (file: string) => {
        const { min, max } = getBounds((await io.read(`${AR}/${file}`)).getRoot().listScenes()[0]!);
        return [0, 1, 2].map((axis) => max[axis]! - min[axis]!);
      };
      const real = await bounds(arFile(model.id, 'real', 'glb'));
      model.dimensionsM.forEach((m, axis) => expect(m).toBeCloseTo(real[axis]!, 2));
      const room = await bounds(arFile(model.id, 'room', 'glb'));
      expect(Math.max(...room)).toBeCloseTo(ROOM_LENGTH_M, 3);
    });

    it(`${model.id}: USDZ packages for Quick Look, binary, uncompressed`, () => {
      for (const size of ['real', 'room'] as const) {
        const bytes = readFileSync(`${AR}/${arFile(model.id, size, 'usdz')}`);
        // A zip whose first entry is stored (method 0) and is the binary root layer.
        expect(bytes.subarray(0, 4).toString('latin1')).toBe('PK\x03\x04');
        expect(bytes.readUInt16LE(8)).toBe(0);
        const nameLength = bytes.readUInt16LE(26);
        expect(bytes.subarray(30, 30 + nameLength).toString()).toBe('model.usdc');
      }
    });
  }
});
