// The purity gate of src/dsp/ (tsconfig.pure.json: no host types) is shown to fire: a module that reaches for the DOM
// fails it, one that doesn't passes. A gate that never fires is worse than none (Jambot's law of meaningful tests).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');

function errorsUnderPure(source: string): string[] {
  const config = ts.readConfigFile(join(ROOT, 'tsconfig.pure.json'), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, ROOT);
  const dir = mkdtempSync(join(tmpdir(), 'purity-'));
  try {
    const file = join(dir, 'probe.ts');
    writeFileSync(file, source);
    const program = ts.createProgram([file], options);
    return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('the purity gate', () => {
  it('fails a module that uses the DOM', () => {
    expect(errorsUnderPure('export const width = document.body.clientWidth;\n').join('\n')).toMatch(/document/);
  });

  it('fails a module that uses a timer', () => {
    expect(errorsUnderPure('export const t = setTimeout(() => 0, 1);\n').join('\n')).toMatch(/setTimeout/);
  });

  it('passes pure maths', () => {
    expect(errorsUnderPure('export const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);\n')).toEqual([]);
  });
});
