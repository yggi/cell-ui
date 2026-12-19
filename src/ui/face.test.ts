// The hub's face contract, version 1, run over its vectors (copied with their `lifted` header).
import { describe, expect, it } from 'vitest';
import file from './face.vectors.json';
import lifted from './face.lifted.json';
import { faceProblems, layoutFace, layoutPanel, partColumns, type Face } from './face';

const faces = { ...(lifted.faces as unknown as Record<string, Face>), ...(file.faces as unknown as Record<string, Face>) };
const faceOf = (f: unknown) => (typeof f === 'string' ? faces[f]! : (f as Face));

describe('the face contract v1', () => {
  it('is the version the vectors are', () => expect([file.contract, file.version]).toEqual(['face', 1]));

  it('says what is wrong with each face as the vectors do', () => {
    const all = file.vectors.filter((v) => v.kind === 'problems');
    expect(all.length).toBe(12);
    for (const v of all) expect(faceProblems(faceOf(v.face)), String(v.name ?? v.face)).toEqual(v.problems);
  });

  it('lays out the areas as the vectors do', () => {
    const all = file.vectors.filter((v) => v.kind === 'layout');
    expect(all.length).toBe(8);
    for (const v of all) expect(layoutFace(faceOf(v.face), v.box!, v.gap!, v.auto as Record<string, number>)).toEqual(v.areas);
  });

  it("lays out each part's controls as the vectors do", () => {
    const all = file.vectors.filter((v) => v.kind === 'panel');
    expect(all.length).toBe(16);
    for (const v of all) {
      const panel = faceOf(v.face).parts[v.part!]!;
      expect(partColumns(panel), v.part).toBe(v.columns);
      expect(layoutPanel(panel, v.box!, v.gap!), v.part).toEqual(v.controls);
    }
  });
});
