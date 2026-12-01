/**
 * Table linter (AI-GUIDE R15, R16).
 *
 * R15 — no table in the product shows pagination. `DataGrid` and `Table` render
 * every row they are given, and a screen never pages them. This fails on any
 * use of `Pagination` / `PageItem` in product or example code — the only
 * place they could go is under a table.
 *
 * R16 — every table uses the one column header, `ColumnHeader`. This fails on
 * `GridColumnHeader` / `AddColumnHeader` in product or example code; a trailing
 * add-column header is the product's `AddColumn` (a `ColumnHeader
 * kind="action-button"`).
 *
 * R20 — only the two current table styles ship. Every `DataGrid` in product or example code
 * carries exactly one of `entry` (Data Entry Style, R17: the user edits it as a sheet) or `reading`
 * (Reading Data Style, R18: the user only reads it). A bare `DataGrid` is the retired look.
 *
 * The component showcases (examples/screens/Playground.tsx, Gallery.tsx) may
 * render these to document the library. Anything else needs an entry in ALLOW
 * with a reason.
 *
 * Run: node scripts/lint-tables.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** path → why it may break the rule. */
const ALLOW = {
  'examples/screens/Playground.tsx': 'component showcase: documents Pagination on its own, under no table',
};
const ALLOW_HEADERS = {
  'examples/screens/Gallery.tsx': 'component showcase: documents the grid-pattern headers on their own',
};

/** path → why a bare DataGrid may stay (documenting the library itself, never a product screen). */
const ALLOW_STYLE = {
  'examples/screens/Playground.tsx': 'component showcase: documents the plain DataGrid on its own',
};

const SCAN = ['apps/product/src', 'examples'];
const errors = [];

function check(rel) {
  const src = readFileSync(join(root, rel), 'utf8');
  src.split('\n').forEach((line, i) => {
    if (!ALLOW[rel] && /<(Pagination|PageItem)([\s>/]|$)|\b(Pagination|PageItem)\b\s*[,}]/.test(line)) {
      errors.push(`${rel}:${i + 1}  Pagination on a table. Tables never paginate (R15) — render every row; bound a long grid with \`maxHeight\`.`);
    }
    if (!ALLOW_HEADERS[rel] && /<(GridColumnHeader|AddColumnHeader)([\s>/]|$)|\b(GridColumnHeader|AddColumnHeader)\b\s*[,}]/.test(line)) {
      errors.push(`${rel}:${i + 1}  Grid-pattern column header. Every table uses \`ColumnHeader\` (R16); a trailing add-column header is \`AddColumn\`.`);
    }
  });
}

/** The opening tag of every `<DataGrid …>` in a source file (braces and quotes respected). */
function dataGridTags(src) {
  const tags = [];
  const re = /<DataGrid(?![A-Za-z0-9_])/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    let depth = 0;
    let quote = '';
    let i = m.index + 1;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) { if (c === quote && src[i - 1] !== '\\') quote = ''; continue; }
      if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    tags.push({ text: src.slice(m.index, i + 1), line: src.slice(0, m.index).split('\n').length });
  }
  return tags;
}

function checkStyle(rel) {
  if (ALLOW_STYLE[rel]) return;
  const src = readFileSync(join(root, rel), 'utf8');
  for (const { text, line } of dataGridTags(src)) {
    // Strip `{…}` values and strings so only attribute names remain.
    const attrs = text.replace(/"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, ' ');
    const entry = /\sentry(?=[\s/>=])/.test(attrs);
    const reading = /\sreading(?=[\s/>=])/.test(attrs);
    if (entry && reading) errors.push(`${rel}:${line}  DataGrid is both \`entry\` and \`reading\`. A grid is one or the other (R20).`);
    else if (!entry && !reading) errors.push(`${rel}:${line}  Bare DataGrid: the retired table look. Use \`<DataGrid entry>\` for a sheet the user edits (R17) or \`<DataGrid reading>\` for a list the user reads (R18) (R20).`);
  }
}

// Tracked files only: the check is about what the repo ships, not local scratch work.
const tracked = execFileSync('git', ['ls-files', ...SCAN], { cwd: root, encoding: 'utf8' }).split('\n');
for (const rel of tracked) if (['.tsx', '.jsx'].includes(extname(rel))) { check(rel); checkStyle(rel); }

if (errors.length) {
  console.error(`lint-tables: ${errors.length} problem(s)\n` + errors.map((e) => `  ${e}`).join('\n'));
  process.exit(1);
}
console.log('lint-tables: no table shows pagination (R15); every table uses ColumnHeader (R16) and is entry or reading (R20).');
