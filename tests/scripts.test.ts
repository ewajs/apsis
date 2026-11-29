import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// A script file that .gitignore hides runs here and is missing everywhere else (as
// `coverage/` once hid scripts/coverage/): every `node <file>` must be committed.
describe('package.json scripts', () => {
  it('run only files that git tracks', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as {
      scripts: Record<string, string>;
    };
    const files = Object.values(scripts).flatMap((command) =>
      [...command.matchAll(/\bnode\s+(\S+\.ts)\b/g)].map((match) => match[1]!),
    );
    expect(files.length).toBeGreaterThan(0);
    const tracked = new Set(
      execFileSync('git', ['ls-files', ...files], { encoding: 'utf8' }).split('\n'),
    );
    expect(files.filter((file) => !tracked.has(file))).toEqual([]);
  });
});
