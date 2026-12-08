import { describe, it, expect } from 'vitest';
import { auditSource, innerTarget } from './concentric-radius.mjs';

describe('concentric radius', () => {
  it('computes inner radius with a 6px floor', () => {
    expect(innerTarget(16, 1, 4)).toBe(11);
    expect(innerTarget(16, 1, 24)).toBe(6);
  });
  it('flags a button rounder than its padded card', () => {
    const src = `const A = () => <div className="rounded-3xl border p-6"><div className="flex"><button className="rounded-xl px-3">x</button></div></div>;`;
    const [e] = auditSource(src);
    expect(e.from).toBe('rounded-xl');
    expect(e.to).toBe('rounded-md');
  });
  it('leaves pills and tight boxes alone', () => {
    const src = `const A = () => <div className="rounded-3xl p-1"><span className="rounded-full">x</span><b className="rounded-2xl">y</b></div>;`;
    expect(auditSource(src)).toEqual([]);
  });
});
