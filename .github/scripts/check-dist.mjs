// D2 build-output gate (docs/architecture/chronograph.md section 11; design 6.1, 8 and 8.1; ADR 0005).
//
// Checks the built site, not the source, so a plugin or config change that alters what ships is caught:
//   csp        dist/index.html has exactly one CSP meta, before any element other than meta and title, whose
//              content equals the policy in docs/security/csp.md; neither holds unsafe-, frame-ancestors,
//              report-uri, report-to or sandbox (ASVS 14.4.3).
//   referrer   exactly one referrer meta, content no-referrer, before any element other than meta and title
//              (ASVS 14.4.6).
//   base       the base is dist/manifest.webmanifest `scope` (a path like /name/ or /), and `id` and
//              `start_url` equal it (design 6.1).
//   links      every href and src in dist/index.html without a scheme (root-absolute, scheme-relative or
//              relative) resolves on the page's origin to a path under the base (design 6.1).
//   svg        no dist/**/*.svg holds <script, an on...= attribute, javascript: or <foreignObject, raw or after
//              character references are decoded; DOCTYPE entities, UTF-16 and NUL bytes fail too (a meta CSP
//              doesn't protect an SVG opened directly; design 8).
//   sourcemap  no *.map file anywhere in dist (T7, ASVS 14.3.2).
//   precache   the unique URLs in the Workbox precache manifest in dist/sw.js total at most 5 MB, 5 000 000
//              bytes (ADR 0004). URLs are unique by path and query, which is what the service worker fetches.
//   structure  dist is readable and holds no symlinks (they aren't followed, so they would escape every check).
//
// Usage, from the repository root:
//   node .github/scripts/check-dist.mjs [dist-dir]   check a build (default: dist); exit 0 pass, 1 fail
//   node .github/scripts/check-dist.mjs --self-test  run every fixture in .github/scripts/fixtures: each `good*`
//                                                    must pass, and each `<rule>--<case>` must fail on <rule> only;
//                                                    plus a UTF-16-with-BOM SVG generated in a temp dir (a BOM
//                                                    can't be committed: tests/lint/bidi.test.ts)
//
// Plain Node, no dependencies. Every output line starts with "check-dist" so nothing read from dist can start a
// GitHub Actions workflow command; values from dist are printed through JSON.stringify.

import {
  cpSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const POLICY_DOC = join(REPO, 'docs', 'security', 'csp.md');
const FIXTURES = join(HERE, 'fixtures');

const RULES = ['csp', 'referrer', 'base', 'links', 'svg', 'sourcemap', 'precache', 'structure'];
const PRECACHE_BUDGET_BYTES = 5_000_000;
// Same shape as config/base.ts VALID_BASE, kept as an independent copy so the gate doesn't trust the code it checks.
const VALID_BASE = /^\/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*$/;
const FORBIDDEN_CSP = /unsafe-|frame-ancestors|report-uri|report-to|sandbox/i;
// Placeholder origin used only to resolve URLs; never fetched.
const ORIGIN = 'https://check-dist.invalid';
// Elements allowed before the CSP and referrer metas: a meta CSP only governs what the parser meets after it.
const HEAD_PREAMBLE = new Set(['html', 'head', 'meta', 'title']);

const out = (line) => process.stdout.write(`check-dist ${line}\n`);
const show = (value) => JSON.stringify(value);

// ---------- HTML and XML helpers (no parser dependency; fail closed on anything unexpected) ----------

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Decodes numeric references (semicolon optional, as HTML allows) and the five XML named entities. */
function decodeReferences(text) {
  return text.replace(
    /&(?:#[xX]([0-9a-fA-F]+);?|#(\d+);?|(amp|lt|gt|quot|apos);)/g,
    (match, hex, dec, name) => {
      if (name !== undefined) return XML_ENTITIES[name];
      const code = hex !== undefined ? parseInt(hex, 16) : parseInt(dec, 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '�';
    },
  );
}

/** Start tags in document order, with lower-cased names and attributes (first occurrence wins, values decoded). */
function startTags(html) {
  const text = html
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    // Raw-text elements: keep the start tag (its src matters) and drop the content, which isn't markup.
    .replace(
      /(<(script|style|textarea|title)\b(?:[^>"']|"[^"]*"|'[^']*')*>)[\s\S]*?<\/\2\s*>/gi,
      '$1',
    );
  const tags = [];
  for (const m of text.matchAll(/<([A-Za-z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    const attrs = new Map();
    for (const a of m[2].matchAll(
      /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
    )) {
      const name = a[1].toLowerCase();
      if (!attrs.has(name)) attrs.set(name, decodeReferences(a[2] ?? a[3] ?? a[4] ?? ''));
    }
    tags.push({ name: m[1].toLowerCase(), attrs });
  }
  return tags;
}

/** The only fenced block in docs/security/csp.md, which must be a single line. */
function readPolicy() {
  const blocks = [...readFileSync(POLICY_DOC, 'utf8').matchAll(/^```[^\n]*\n([\s\S]*?)^```\s*$/gm)];
  if (blocks.length !== 1)
    throw new Error(`${POLICY_DOC} must hold exactly one fenced block, found ${blocks.length}`);
  const policy = blocks[0][1].trim();
  if (policy === '' || policy.includes('\n'))
    throw new Error(`the policy in ${POLICY_DOC} must be one line`);
  return policy;
}

/** Every entry under dir, depth first, without following symlinks. */
function walk(dir, root = dir, entries = []) {
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, d.name);
    const rel = path
      .slice(root.length + 1)
      .split(sep)
      .join('/');
    entries.push({
      path,
      rel,
      isFile: d.isFile(),
      isDir: d.isDirectory(),
      isLink: d.isSymbolicLink(),
    });
    if (d.isDirectory()) walk(path, root, entries);
  }
  return entries;
}

/** Extracts the array literal passed to precacheAndRoute( and parses it as JSON after quoting bare keys. */
function precacheEntries(swSource) {
  const calls = [...swSource.matchAll(/precacheAndRoute\(\s*\[/g)];
  if (calls.length !== 1)
    throw new Error(`expected one precacheAndRoute([...]) call in sw.js, found ${calls.length}`);
  const start = calls[0].index + calls[0][0].length - 1;
  let depth = 0;
  let quote = null;
  let end = -1;
  for (let i = start; i < swSource.length && end < 0; i += 1) {
    const c = swSource[i];
    if (quote !== null) {
      if (c === '\\') i += 1;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[') depth += 1;
    else if (c === ']') {
      depth -= 1;
      if (depth === 0) end = i;
    }
  }
  if (end < 0) throw new Error('unterminated precache array in sw.js');
  const literal = swSource
    .slice(start, end + 1)
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":');
  const entries = JSON.parse(literal);
  if (!Array.isArray(entries) || !entries.every((e) => e !== null && typeof e.url === 'string')) {
    throw new Error('precache entries must be objects with a string url');
  }
  return entries.map((e) => e.url);
}

/** Resolves a URL against `${ORIGIN}${base}${from}`; returns the path under base, or null if it leaves it. */
function underBase(value, base, from = '') {
  let url;
  try {
    url = new URL(value, `${ORIGIN}${base}${from}`);
  } catch {
    return null;
  }
  if (url.origin !== ORIGIN || !url.pathname.startsWith(base)) return null;
  return url;
}

// ---------- The checks ----------

/** Runs every rule on a dist directory. Returns { failures: [{rule, message}], notes: [{rule, message}] }. */
export function checkDist(distDir) {
  const failures = [];
  const notes = [];
  const fail = (rule, message) => failures.push({ rule, message });
  const ok = (rule, message) => notes.push({ rule, message });
  const read = (rel) => readFileSync(join(distDir, ...rel.split('/')), 'utf8');

  let entries;
  try {
    if (!lstatSync(distDir).isDirectory()) throw new Error('not a directory');
    entries = walk(distDir);
  } catch (e) {
    fail('structure', `cannot read ${show(distDir)}: ${e.message}`);
    return { failures, notes };
  }
  const links = entries.filter((e) => e.isLink);
  for (const e of links)
    fail('structure', `symlink ${show(e.rel)} (not followed; replace it with the file)`);
  if (links.length === 0)
    ok('structure', `${entries.filter((e) => e.isFile).length} files, no symlinks`);

  // csp and referrer
  let tags = null;
  try {
    tags = startTags(read('index.html'));
  } catch (e) {
    fail('csp', `cannot read index.html: ${e.message}`);
    fail('referrer', 'cannot read index.html');
    fail('links', 'cannot read index.html');
  }
  if (tags !== null) {
    const precededOnlyByPreamble = (tag) =>
      tags.slice(0, tags.indexOf(tag)).every((t) => HEAD_PREAMBLE.has(t.name));

    let policy = null;
    try {
      policy = readPolicy();
      if (FORBIDDEN_CSP.test(policy))
        fail('csp', `docs/security/csp.md policy holds a forbidden source or directive`);
    } catch (e) {
      fail('csp', e.message);
    }
    const cspMetas = tags.filter(
      (t) =>
        t.name === 'meta' &&
        (t.attrs.get('http-equiv') ?? '').trim().toLowerCase() === 'content-security-policy',
    );
    if (cspMetas.length !== 1) {
      fail('csp', `expected exactly one CSP meta in index.html, found ${cspMetas.length}`);
    } else {
      const content = (cspMetas[0].attrs.get('content') ?? '').trim();
      let good = true;
      const forbidden = content.match(FORBIDDEN_CSP);
      if (forbidden) {
        fail('csp', `CSP meta holds ${show(forbidden[0])}`);
        good = false;
      }
      if (policy !== null && content !== policy) {
        fail(
          'csp',
          `CSP meta differs from docs/security/csp.md: built ${show(content)}, expected ${show(policy)}`,
        );
        good = false;
      }
      if (!precededOnlyByPreamble(cspMetas[0])) {
        fail(
          'csp',
          'CSP meta comes after an element other than meta or title, which it would not govern',
        );
        good = false;
      }
      if (good && policy !== null)
        ok('csp', 'meta equals docs/security/csp.md, no forbidden tokens, first in head');
    }

    const referrers = tags.filter(
      (t) => t.name === 'meta' && (t.attrs.get('name') ?? '').trim().toLowerCase() === 'referrer',
    );
    if (referrers.length !== 1) {
      fail(
        'referrer',
        `expected exactly one referrer meta in index.html, found ${referrers.length}`,
      );
    } else {
      const content = (referrers[0].attrs.get('content') ?? '').trim();
      if (content !== 'no-referrer')
        fail('referrer', `referrer meta is ${show(content)}, expected "no-referrer"`);
      else if (!precededOnlyByPreamble(referrers[0])) {
        fail('referrer', 'referrer meta comes after an element other than meta or title');
      } else ok('referrer', 'no-referrer');
    }
  }

  // base
  let base = null;
  try {
    const manifest = JSON.parse(read('manifest.webmanifest'));
    const { scope, id, start_url: startUrl } = manifest ?? {};
    if (typeof scope !== 'string' || !VALID_BASE.test(scope)) {
      fail('base', `manifest scope ${show(scope)} is not a path like /name/ or /`);
    } else {
      base = scope;
      const bad = [
        ['id', id],
        ['start_url', startUrl],
      ].filter(([, v]) => v !== scope);
      for (const [k, v] of bad)
        fail('base', `manifest ${k} ${show(v)} differs from scope ${show(scope)}`);
      if (bad.length === 0) ok('base', `${show(base)} (scope, id and start_url)`);
    }
  } catch (e) {
    fail('base', `cannot read manifest.webmanifest: ${e.message}`);
  }

  // links
  if (tags !== null && base !== null) {
    let count = 0;
    for (const tag of tags) {
      for (const attr of ['href', 'src']) {
        if (!tag.attrs.has(attr)) continue;
        // Browsers drop tabs and newlines inside URLs and read a backslash as a slash in http(s) URLs.
        const value = tag.attrs
          .get(attr)
          .trim()
          .replace(/[\t\n\r]/g, '')
          .replace(/\\/g, '/');
        if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(value)) continue; // has a scheme: out of scope, CSP 'self' governs it
        count += 1;
        if (value.includes('&')) {
          fail(
            'links',
            `<${tag.name} ${attr}=${show(value)}> holds an undecoded character reference`,
          );
        } else if (underBase(value, base, 'index.html') === null) {
          fail(
            'links',
            `<${tag.name} ${attr}=${show(value)}> does not resolve under the base ${show(base)}`,
          );
        }
      }
    }
    if (!failures.some((f) => f.rule === 'links'))
      ok('links', `${count} href/src values under ${show(base)}`);
  } else if (base === null) {
    notes.push({ rule: 'links', message: 'skipped: no valid base' });
  }

  // svg
  const svgs = entries.filter((e) => e.isFile && /\.svgz?$/i.test(e.rel));
  const svgPatterns = [
    ['<script', /<\s*(?:[\w.-]+:)?script\b/i],
    ['<foreignObject', /<\s*(?:[\w.-]+:)?foreignObject\b/i],
    ['an on...= attribute', /[\s"'/](?:[\w.-]+:)?on[a-z0-9_.-]*\s*=/i],
    ['a javascript: URL', /javascript:/i],
    ['an entity declaration', /<!ENTITY/i],
  ];
  for (const svg of svgs) {
    const bytes = readFileSync(svg.path);
    if (/\.svgz$/i.test(svg.rel)) {
      fail('svg', `${show(svg.rel)} is compressed and can't be checked`);
      continue;
    }
    if (
      bytes.includes(0) ||
      (bytes[0] === 0xfe && bytes[1] === 0xff) ||
      (bytes[0] === 0xff && bytes[1] === 0xfe)
    ) {
      fail('svg', `${show(svg.rel)} is not UTF-8 (NUL byte or UTF-16 byte order mark)`);
      continue;
    }
    const raw = bytes.toString('utf8');
    const decoded = decodeReferences(raw).replace(/[\t\n\r]/g, ' ');
    const compact = decodeReferences(raw).replace(/[\t\n\r]/g, '');
    for (const [label, pattern] of svgPatterns) {
      if (pattern.test(raw) || pattern.test(decoded) || pattern.test(compact))
        fail('svg', `${show(svg.rel)} holds ${label}`);
    }
  }
  if (!failures.some((f) => f.rule === 'svg')) ok('svg', `${svgs.length} SVG files clean`);

  // sourcemap
  const maps = entries.filter((e) => /\.map$/i.test(e.rel));
  for (const m of maps) fail('sourcemap', `${show(m.rel)} ships a source map`);
  if (maps.length === 0) ok('sourcemap', 'no *.map files');

  // precache
  if (base !== null) {
    try {
      const urls = precacheEntries(read('sw.js'));
      const seen = new Map();
      for (const url of urls) {
        const resolved = underBase(url, base, 'sw.js');
        if (resolved === null)
          throw new Error(`precache URL ${show(url)} is not under the base ${show(base)}`);
        const key = resolved.pathname + resolved.search;
        if (seen.has(key)) continue;
        const rel = decodeURIComponent(resolved.pathname.slice(base.length));
        const path = resolve(distDir, ...rel.split('/'));
        if (rel === '' || !path.startsWith(resolve(distDir) + sep))
          throw new Error(`precache URL ${show(url)} is not a file in dist`);
        const stat = lstatSync(path, { throwIfNoEntry: false });
        if (stat === undefined || !stat.isFile())
          throw new Error(`precache URL ${show(url)} has no file in dist`);
        seen.set(key, stat.size);
      }
      const total = [...seen.values()].reduce((a, b) => a + b, 0);
      const summary = `${seen.size} unique URLs of ${urls.length} entries, ${total} bytes (budget ${PRECACHE_BUDGET_BYTES})`;
      if (total > PRECACHE_BUDGET_BYTES) fail('precache', `over budget: ${summary}`);
      else ok('precache', summary);
    } catch (e) {
      fail('precache', e.message);
    }
  } else {
    notes.push({ rule: 'precache', message: 'skipped: no valid base' });
  }

  return { failures, notes };
}

function report({ failures, notes }) {
  for (const n of notes) out(`ok   ${n.rule}: ${n.message}`);
  for (const f of failures) out(`FAIL ${f.rule}: ${f.message}`);
}

function selfTest() {
  const names = readdirSync(FIXTURES, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  let bad = 0;
  const covered = new Set();
  for (const name of names) {
    const expected = name.startsWith('good') ? null : name.split('--')[0];
    if (expected !== null && !RULES.includes(expected)) {
      out(`FAIL fixture ${name}: unknown rule ${show(expected)}`);
      bad += 1;
      continue;
    }
    const { failures } = checkDist(join(FIXTURES, name));
    const rules = [...new Set(failures.map((f) => f.rule))].sort();
    const passed =
      expected === null ? rules.length === 0 : rules.length === 1 && rules[0] === expected;
    if (expected !== null && passed) covered.add(expected);
    out(
      `${passed ? 'ok  ' : 'FAIL'} fixture ${name}: expected ${expected ?? 'pass'}, got ${rules.join(', ') || 'pass'}`,
    );
    if (!passed) {
      bad += 1;
      for (const f of failures) out(`       ${f.rule}: ${f.message}`);
    }
  }
  if (!names.some((n) => n.startsWith('good'))) {
    out('FAIL no good* fixture');
    bad += 1;
  } else {
    // UTF-16 SVG with a byte order mark. tests/lint/bidi.test.ts bans a BOM in tracked files, so this case is
    // written to a temporary copy of the good fixture at run time instead of being committed.
    const tmp = mkdtempSync(join(tmpdir(), 'check-dist-'));
    try {
      const dir = join(tmp, 'svg--utf16-bom');
      cpSync(join(FIXTURES, 'good'), dir, { recursive: true });
      const svg = readFileSync(join(dir, 'icons', 'icon.svg'), 'utf8');
      writeFileSync(
        join(dir, 'icons', 'icon.svg'),
        Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(svg, 'utf16le')]),
      );
      const rules = [...new Set(checkDist(dir).failures.map((f) => f.rule))].join(', ');
      const passed = rules === 'svg';
      out(
        `${passed ? 'ok  ' : 'FAIL'} generated svg--utf16-bom: expected svg, got ${rules || 'pass'}`,
      );
      if (!passed) bad += 1;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  for (const rule of RULES.filter((r) => r !== 'structure' && !covered.has(r))) {
    out(`FAIL no passing bad fixture for rule ${rule}`);
    bad += 1;
  }
  out(
    bad === 0
      ? `self-test passed (${names.length} fixtures)`
      : `self-test failed (${bad} problems)`,
  );
  return bad === 0;
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) {
  process.exitCode = selfTest() ? 0 : 1;
} else if (args.length > 1 || args.some((a) => a.startsWith('-'))) {
  out('usage: node .github/scripts/check-dist.mjs [dist-dir] | --self-test');
  process.exitCode = 1;
} else {
  const distDir = resolve(args[0] ?? 'dist');
  const result = checkDist(distDir);
  report(result);
  out(
    result.failures.length === 0
      ? `passed: ${show(distDir)}`
      : `failed: ${result.failures.length} problems`,
  );
  process.exitCode = result.failures.length === 0 ? 0 : 1;
}
