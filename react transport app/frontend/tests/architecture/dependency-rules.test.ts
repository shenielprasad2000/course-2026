import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(__dirname, '../../src');

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesIn(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

function importsOf(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((m) => m[1] as string);
}

type Layer = 'domain' | 'application' | 'adapters/inbound' | 'adapters/outbound' | 'infrastructure';
const layerOf = (path: string): Layer | null => {
  const rel = relative(SRC, path).replace(/\\/g, '/');
  for (const layer of ['domain', 'application', 'adapters/inbound', 'adapters/outbound', 'infrastructure'] as const) {
    if (rel.startsWith(`${layer}/`)) return layer;
  }
  return null;
};

/** Which layers a file in `from` may import (besides itself and third-party packages it is allowed). */
const ALLOWED: Record<Layer, Layer[]> = {
  domain: ['domain'],
  application: ['domain', 'application'],
  'adapters/inbound': ['domain', 'application', 'adapters/inbound'],
  'adapters/outbound': ['domain', 'application', 'adapters/outbound'],
  infrastructure: ['domain', 'application', 'adapters/inbound', 'adapters/outbound', 'infrastructure'],
};

const FRAMEWORKS = /^(react|react-native|expo|@react-navigation|axios)/;

describe('hexagonal dependency rules', () => {
  const files = filesIn(SRC);

  it('finds source files in every layer', () => {
    for (const layer of Object.keys(ALLOWED) as Layer[]) expect(files.some((f) => layerOf(f) === layer), layer).toBe(true);
  });

  it('only imports inward: domain <- application <- adapters <- infrastructure', () => {
    const violations: string[] = [];
    for (const file of files) {
      const from = layerOf(file);
      if (!from) continue;
      for (const spec of importsOf(file).filter((s) => s.startsWith('.'))) {
        const target = layerOf(resolve(dirname(file), spec) + '.ts') ?? layerOf(resolve(dirname(file), spec, 'index.ts'));
        if (target && !ALLOWED[from].includes(target)) violations.push(`${relative(SRC, file)} (${from}) imports ${spec} (${target})`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps UI frameworks and HTTP out of the domain and application layers', () => {
    const violations: string[] = [];
    for (const file of files.filter((f) => ['domain', 'application'].includes(layerOf(f) ?? ''))) {
      for (const spec of importsOf(file)) if (FRAMEWORKS.test(spec)) violations.push(`${relative(SRC, file)} imports ${spec}`);
      if (/\bfetch\s*\(|XMLHttpRequest/.test(readFileSync(file, 'utf8'))) violations.push(`${relative(SRC, file)} calls the network`);
    }
    expect(violations).toEqual([]);
  });

  it('never lets components fetch data: no fetch/axios and no outbound-adapter imports in the UI', () => {
    const violations: string[] = [];
    for (const file of files.filter((f) => layerOf(f) === 'adapters/inbound')) {
      const source = readFileSync(file, 'utf8');
      if (/\bfetch\s*\(|axios|XMLHttpRequest/.test(source)) violations.push(`${relative(SRC, file)} talks to the network directly`);
      for (const spec of importsOf(file)) if (/adapters\/outbound|infrastructure/.test(spec)) violations.push(`${relative(SRC, file)} imports ${spec}`);
    }
    expect(violations).toEqual([]);
  });
});
