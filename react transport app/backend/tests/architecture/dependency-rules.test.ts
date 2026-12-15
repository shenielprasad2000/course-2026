import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..', 'src');
type Layer = 'domain' | 'application' | 'adapters' | 'infrastructure';

/** Which layers a layer may import from: dependencies point inward only. */
const ALLOWED: Record<Layer, Layer[]> = {
  domain: ['domain'],
  application: ['domain', 'application'],
  adapters: ['domain', 'application', 'adapters'],
  infrastructure: ['domain', 'application', 'adapters', 'infrastructure'],
};
const FRAMEWORKS = ['express', 'cors', 'zod', 'jsonwebtoken', 'node:'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full) : full.endsWith('.ts') ? [full] : [];
  });
}

function importsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((m) => m[1] as string);
}

function layerOf(path: string): Layer {
  return relative(SRC, path).split(sep)[0] as Layer;
}

describe('hexagonal dependency rules', () => {
  const all = files(SRC);

  it('has files in every layer', () => {
    for (const layer of Object.keys(ALLOWED)) expect(all.some((f) => layerOf(f) === layer), layer).toBe(true);
  });

  it('only imports inward (relative imports)', () => {
    const violations: string[] = [];
    for (const file of all) {
      for (const spec of importsOf(file).filter((s) => s.startsWith('.'))) {
        const target = layerOf(join(file, '..', spec));
        if (!ALLOWED[layerOf(file)].includes(target)) {
          violations.push(`${relative(SRC, file)} (${layerOf(file)}) imports ${spec} (${target})`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps frameworks, Node APIs and drivers out of the domain and application layers', () => {
    const violations: string[] = [];
    for (const file of all.filter((f) => ['domain', 'application'].includes(layerOf(f)))) {
      for (const spec of importsOf(file).filter((s) => !s.startsWith('.'))) {
        if (FRAMEWORKS.some((f) => spec === f || spec.startsWith(f))) violations.push(`${relative(SRC, file)} imports ${spec}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps inbound adapters independent of outbound adapters and vice versa', () => {
    const violations: string[] = [];
    for (const file of all.filter((f) => layerOf(f) === 'adapters')) {
      const side = relative(SRC, file).split(sep)[2];
      const other = side === 'inbound' ? 'outbound' : 'inbound';
      for (const spec of importsOf(file).filter((s) => s.startsWith('.'))) {
        const target = relative(SRC, join(file, '..', spec)).split(sep);
        if (target[0] === 'adapters' && target[2] === other) violations.push(`${relative(SRC, file)} imports ${spec}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
