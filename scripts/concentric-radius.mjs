// scripts/concentric-radius.mjs
//
// Audits (and with --write, fixes) nested corner radii in the portal's JSX so
// they stay concentric: an element inside a rounded, padded box must not be
// rounder than the box itself.
//
//   inner radius = outer radius - border - padding, never below 6px
//
// Only direct children of a padded, rounded element are checked (through
// `cond && <X/>`, ternaries and `.map(...)` callbacks). Pills and avatars
// (rounded-full) and one-sided corners (rounded-t-*) are left alone, and so
// are boxes whose own radius is 6px or less.
//
// Radii follow the theme in src/index.css (xl = 8px, 2xl = 12px, 3xl = 16px).
// Usage: node scripts/concentric-radius.mjs [--write] [files...]

import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';

const RADIUS = { 'rounded-none': 0, 'rounded-xs': 2, 'rounded-sm': 4, rounded: 4, 'rounded-md': 6, 'rounded-lg': 8, 'rounded-xl': 8, 'rounded-2xl': 12, 'rounded-3xl': 16, 'rounded-4xl': 32 };
const STEPS = [['rounded-3xl', 16], ['rounded-2xl', 12], ['rounded-lg', 8], ['rounded-md', 6]];
export const FLOOR = 6;
const SPACING = (v) => (/^\d+(\.5)?$/.test(v) ? Number(v) * 4 : v === 'px' ? 1 : null);

export function boxOf(cls) {
  const t = cls.split(/\s+/).filter(Boolean);
  let radius = null; let pad = null; let px = null; let py = null; let border = 0;
  for (const c of t) {
    if (c in RADIUS) radius = RADIUS[c];
    let m;
    if ((m = c.match(/^p-(.+)$/))) pad = SPACING(m[1]);
    else if ((m = c.match(/^px-(.+)$/))) px = SPACING(m[1]);
    else if ((m = c.match(/^py-(.+)$/))) py = SPACING(m[1]);
    else if (c === 'border') border = 1;
    else if ((m = c.match(/^border-(\d)$/))) border = Number(m[1]);
  }
  const padding = Math.min(px ?? pad ?? Infinity, py ?? pad ?? Infinity);
  return { radius, padding: Number.isFinite(padding) ? padding : null, border };
}

export function innerTarget(outer, border, padding) {
  return Math.max(outer - border - padding, FLOOR);
}

const classAttr = (el) => el.openingElement.attributes.find(a => a.type === 'JSXAttribute' && a.name?.name === 'className');

// Top-level `const card = '...'` strings, so `${card} p-4` boxes count as
// outer boxes. (Only read, never rewritten: a shared constant may be used
// outside any box.)
let CONSTS = {};
function collectConsts(ast) {
  CONSTS = {};
  for (const st of ast.program.body) {
    if (st.type !== 'VariableDeclaration') continue;
    for (const d of st.declarations) {
      if (d.id.type === 'Identifier' && d.init?.type === 'StringLiteral') CONSTS[d.id.name] = d.init.value;
    }
  }
}
function resolvedText(attr) {
  const v = attr?.value;
  const e = v?.type === 'JSXExpressionContainer' ? v.expression : null;
  if (e?.type === 'Identifier' && CONSTS[e.name]) return CONSTS[e.name];
  if (e?.type === 'TemplateLiteral') {
    return e.quasis.map((q, i) => q.value.raw + (e.expressions[i]?.type === 'Identifier' ? ` ${CONSTS[e.expressions[i].name] || ''} ` : ' ')).join('');
  }
  return pieces(attr).map(p => p.text).join(' ');
}

// Static text pieces of a className value with their source offsets.
function pieces(attr) {
  const v = attr?.value;
  if (!v) return [];
  if (v.type === 'StringLiteral') return [{ text: v.value, start: v.start + 1 }];
  if (v.type === 'JSXExpressionContainer') {
    const e = v.expression;
    if (e.type === 'StringLiteral') return [{ text: e.value, start: e.start + 1 }];
    if (e.type === 'TemplateLiteral') return e.quasis.map(q => ({ text: q.value.raw, start: q.start }));
  }
  return [];
}

function childElements(el) {
  const out = [];
  const visit = (n) => {
    if (!n) return;
    if (n.type === 'JSXElement') out.push(n);
    else if (n.type === 'JSXFragment') n.children.forEach(visit);
    else if (n.type === 'JSXExpressionContainer') visit(n.expression);
    else if (n.type === 'LogicalExpression') visit(n.right);
    else if (n.type === 'ConditionalExpression') { visit(n.consequent); visit(n.alternate); }
    else if (n.type === 'CallExpression' && n.callee.property?.name === 'map') {
      const fn = n.arguments[0];
      if (fn?.body?.type === 'BlockStatement') {
        const ret = fn.body.body.find(s => s.type === 'ReturnStatement');
        visit(ret?.argument);
      } else visit(fn?.body);
    } else if (n.type === 'ParenthesizedExpression') visit(n.expression);
  };
  el.children.forEach(visit);
  return out;
}

function walk(node, fn) {
  if (!node || typeof node.type !== 'string') return;
  fn(node);
  for (const k of Object.keys(node)) {
    if (k === 'loc' || k === 'start' || k === 'end') continue;
    const v = node[k];
    if (Array.isArray(v)) v.forEach(x => walk(x, fn));
    else if (v && typeof v.type === 'string') walk(v, fn);
  }
}

export function auditSource(src) {
  const ast = parse(src, { sourceType: 'module', plugins: ['jsx'] });
  const edits = [];
  collectConsts(ast);
  walk(ast.program, (n) => {
    if (n.type !== 'JSXElement') return;
    const outerText = resolvedText(classAttr(n));
    const { radius, padding, border } = boxOf(outerText);
    if (radius == null || padding == null || radius <= FLOOR) return;
    // Walk down through plain layout wrappers (no radius of their own),
    // spending each wrapper's padding and border from the corner budget.
    const check = (el, budget, depth) => {
      if (depth > 6) return;
      for (const child of childElements(el)) {
        const ps = pieces(classAttr(child));
        const box = boxOf(resolvedText(classAttr(child)));
        if (box.radius == null) {
          check(child, budget - (box.padding || 0) - box.border, depth + 1);
          continue;
        }
        const target = Math.max(budget, FLOOR);
        for (const p of ps) {
          const re = /(^|\s)(rounded(?:-(?:xs|sm|md|lg|xl|2xl|3xl|4xl))?)(?=\s|$)/g;
          let m;
          while ((m = re.exec(p.text))) {
            const cls = m[2];
            const r = RADIUS[cls];
            if (r <= target) continue;
            const to = STEPS.find(([, px]) => px <= target)?.[0] || 'rounded-md';
            if (RADIUS[to] >= r) continue;
            edits.push({ start: p.start + m.index + m[1].length, end: p.start + m.index + m[1].length + cls.length, from: cls, to, line: child.loc.start.line });
          }
        }
      }
    };
    check(n, radius - border - padding, 0);
  });
  return edits;
}

function main() {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  let files = args.filter(a => !a.startsWith('--'));
  if (!files.length) {
    const roots = ['src/pages', 'src/components', 'src/platform/pages'];
    files = roots.flatMap(r => fs.readdirSync(r).filter(f => f.endsWith('.jsx')).map(f => path.join(r, f)));
  }
  let total = 0;
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const edits = auditSource(src);
    if (!edits.length) continue;
    // de-dup and apply from the end
    const uniq = [...new Map(edits.map(e => [e.start, e])).values()].sort((a, b) => b.start - a.start);
    total += uniq.length;
    console.log(`${f}: ${uniq.length}`);
    if (args.includes('--verbose')) for (const e of [...uniq].reverse()) console.log(`  ${e.line}: ${e.from} -> ${e.to}`);
    if (write) {
      let out = src;
      for (const e of uniq) out = out.slice(0, e.start) + e.to + out.slice(e.end);
      fs.writeFileSync(f, out);
    }
  }
  console.log(`${total} nested radius${total === 1 ? '' : 'es'} ${write ? 'fixed' : 'to fix'}`);
  if (!write && total && args.includes('--check')) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
