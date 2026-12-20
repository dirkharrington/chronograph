// D2 build-output gate (docs/architecture/chronograph.md section 11; design 6.1, 8 and 8.1; ADR 0005).
//
// Checks the built site, not the source, so a plugin or config change that alters what ships is caught:
//   csp        dist/index.html parses unambiguously (HTML tokenizer rules for raw text and attributes; any HTML
//              comment `<!--` (conditional comments and `<!-->` included), a quote in an attribute name, inline
//              script or style content, `<?` or a `<!` other than a leading doctype fails; the live check,
//              check-pages.sh (D7b), also fails on any comment) and has exactly one CSP meta, preceded only by
//              html, head, meta and title, whose content equals the policy in docs/security/csp.md; neither
//              holds unsafe-, frame-ancestors, report-uri, report-to or sandbox (ASVS 14.4.3).
//   referrer   exactly one referrer meta, content no-referrer, preceded only by html, head, meta and title
//              (ASVS 14.4.6).
//   base       the base is dist/manifest.webmanifest `scope` (a path like /name/ or /), and `id` and
//              `start_url` equal it (design 6.1).
//   links      every element in dist/index.html is on HTML_ELEMENTS (what the build emits), so no element can
//              hide markup from this check (noscript, template, svg, math, textarea and so on fail); and every
//              URL (href, src, xlink:href, poster, action, formaction, object data, each srcset and imagesrcset
//              candidate, meta refresh) is a path that resolves under the base. An absolute URL (any scheme,
//              which covers same-origin URLs outside the base) or an undecoded `&` fails (design 6.1).
//   svg        an allowlist (design 8: a meta CSP doesn't protect an SVG opened directly). Every dist/**/*.svg is
//              UTF-8 (no UTF-16 BOM, no control byte other than tab, LF and CR, valid UTF-8), declares no
//              encoding other than UTF-8, has no `<?` other than a leading XML declaration, no DOCTYPE, comment
//              or CDATA, and no character or entity reference at all (decoded until stable, the text must equal
//              the raw text, and no `&` may remain). Its markup is well formed (names match [A-Za-z][A-Za-z-]*,
//              whitespace is only space, tab, CR and LF), the root is one <svg> with xmlns exactly the SVG
//              namespace, every element is on SVG_ELEMENTS with only its listed attributes (no prefix, no other
//              namespace, no on*, href, xlink:*, style or srcdoc), attribute values hold only letters, digits,
//              space and `#.,%-`, and only <title> holds text. The lists are
//              exactly what public/icons/*.svg use. The old <script / on...= / javascript: / <foreignObject
//              patterns still run as a second line. .svgz fails.
//   sourcemap  no *.map file, and no sourceMappingURL in any .js or .css file (T7, ASVS 14.3.2).
//   precache   the unique URLs in the Workbox precache manifest in dist/sw.js total at most 5 MB, 5 000 000
//              bytes (ADR 0004). URLs are unique by path and query, which is what the service worker fetches.
//              Exactly one precacheAndRoute([...]) literal and no other precache( call.
//   structure  dist is readable, holds no symlinks (not followed, so they would escape every check) or special
//              files, and every file is index.html at the root or has an extension on the allowlist below
//              (.map and .svgz are left to their own rules). Anything else, such as another .html, .xhtml or
//              .xml file, ships with no checks, so it fails.
//
// Usage, from the repository root:
//   node .github/scripts/check-dist.mjs [dist-dir]   check a build (default: dist); exit 0 pass, 1 fail
//   node .github/scripts/check-dist.mjs --self-test  every fixture in .github/scripts/fixtures (each `good*` must
//                                                    pass, each `<rule>--<case>` must fail on <rule> only), then
//                                                    the RUNTIME_CASES below, written to a temp copy of `good`
//                                                    because a committed file would trip repo tests or scanners
//
// Plain Node, no dependencies. Every output line starts with "check-dist": values from dist and error messages go
// through JSON.stringify, and out() replaces any line break, so nothing can start a GitHub Actions workflow command.

import {
  cpSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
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
// What the build may ship besides index.html (ADR 0004 precache glob, minus html; sw.js and workbox-*.js are .js).
const ALLOWED_EXTENSIONS = /\.(?:js|css|webp|png|svg|woff2|ico|mp3|webmanifest)$/i;
// Placeholder origin used only to resolve URLs; never fetched.
const ORIGIN = 'https://check-dist.invalid';
// Elements allowed before the CSP and referrer metas: a meta CSP only governs what the parser meets after it.
const HEAD_PREAMBLE = new Set(['html', 'head', 'meta', 'title']);
// HTML raw-text and escapable raw-text elements: their content is not markup.
const RAW_TEXT = new Set([
  'script',
  'style',
  'textarea',
  'title',
  'xmp',
  'iframe',
  'noembed',
  'noframes',
]);
// Every element dist/index.html may hold: exactly what the build emits at /chronograph/ and at / (2026-12-11).
const HTML_ELEMENTS = new Set(['html', 'head', 'meta', 'title', 'link', 'script', 'body', 'div']);
// SVG allowlist: exactly the elements and attributes public/icons/favicon.svg and icon.svg use (2026-12-11).
// Extending it is a security change: add only plain geometry or presentation attributes, with a review.
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const SVG_PRESENTATION = ['fill', 'stroke', 'stroke-width', 'stroke-linecap'];
const SVG_ELEMENTS = new Map([
  ['svg', new Set(['xmlns', 'viewBox', 'width', 'height'])],
  ['title', new Set()],
  ['rect', new Set(['width', 'height', 'rx', ...SVG_PRESENTATION])],
  ['path', new Set(['d', ...SVG_PRESENTATION])],
  ['circle', new Set(['cx', 'cy', 'r', ...SVG_PRESENTATION])],
]);
// Attribute values: numbers, path data, colours and keywords only. No ( : / ' " so no url(), scheme or reference.
const SVG_VALUE = /^[A-Za-z0-9 #.,%-]*$/;
// SVG element and attribute names, and XML whitespace (S: space, tab, CR, LF). Not JS \s or [^\s/>]: those treat
// U+1680, U+FEFF and other Unicode spaces as separators, where XML reads them as name characters, so `<title\u1680>`
// would pass as <title> while a browser builds an unknown element (D2 review, Info).
const SVG_NAME = '[A-Za-z][A-Za-z-]*';
const XML_S = '[ \\t\\r\\n]';
const SVG_TAG = new RegExp(
  `<(\\/?)(${SVG_NAME})((?:${XML_S}+${SVG_NAME}${XML_S}*=${XML_S}*(?:"[^"<]*"|'[^'<]*'))*)${XML_S}*(\\/?)>`,
  'y',
);
const SVG_ATTRIBUTE = new RegExp(`(${SVG_NAME})${XML_S}*=${XML_S}*(?:"([^"<]*)"|'([^'<]*)')`, 'g');
const URL_ATTRIBUTES = ['href', 'src', 'xlink:href', 'poster', 'action', 'formaction'];
const SRCSET_ATTRIBUTES = ['srcset', 'imagesrcset'];

const out = (line) =>
  process.stdout.write(`check-dist ${line.replace(/[\r\n\u2028\u2029]/g, ' ')}\n`);
const show = (value) => JSON.stringify(value);
const errorText = (e) => show(e instanceof Error ? e.message : String(e));

// ---------- HTML and XML helpers (no parser dependency; fail closed on anything unexpected) ----------

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Decodes numeric references (semicolon optional, as HTML allows) and the five XML named entities. */
function decodeReferences(text) {
  return text.replace(
    /&(?:#[xX]([0-9a-fA-F]+);?|#(\d+);?|(amp|lt|gt|quot|apos);)/g,
    (match, hex, dec, name) => {
      if (name !== undefined) return XML_ENTITIES[name];
      const code = hex !== undefined ? parseInt(hex, 16) : parseInt(dec, 10);
      // U+FFFD is what HTML makes of these two cases, and fromCodePoint throws past U+10FFFF.
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
    },
  );
}

/** Trims leading and trailing C0 controls and spaces, as the URL parser does. */
function trimC0(text) {
  let start = 0;
  let end = text.length;
  while (start < end && text.charCodeAt(start) <= 0x20) start += 1;
  while (end > start && text.charCodeAt(end - 1) <= 0x20) end -= 1;
  return text.slice(start, end);
}

const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\f' || c === '\r';

/**
 * Reads one tag from `<` at `start` (start tag or end tag), following the HTML tokenizer's attribute states.
 * Returns { name, attrs, end }. Throws where a browser and a simpler reader could disagree.
 */
function readTag(html, start) {
  let p = start + (html[start + 1] === '/' ? 2 : 1);
  const nameStart = p;
  while (p < html.length && !isSpace(html[p]) && html[p] !== '/' && html[p] !== '>') p += 1;
  const name = html.slice(nameStart, p).toLowerCase();
  const attrs = new Map();
  for (;;) {
    while (p < html.length && (isSpace(html[p]) || html[p] === '/')) p += 1;
    if (p >= html.length) throw new Error(`unterminated <${name}> tag`);
    if (html[p] === '>') return { name, attrs, end: p + 1 };
    // Attribute name: a leading '=' belongs to the name; it ends at whitespace, '/', '>' or '='.
    const attrStart = p;
    p += 1;
    while (p < html.length && !isSpace(html[p]) && !'/>='.includes(html[p])) p += 1;
    const attr = html.slice(attrStart, p).toLowerCase();
    if (/["'<]/.test(attr))
      throw new Error(`<${name}> has a quote or < in attribute name ${show(attr)}`);
    while (p < html.length && isSpace(html[p])) p += 1;
    let value = '';
    if (html[p] === '=') {
      p += 1;
      while (p < html.length && isSpace(html[p])) p += 1;
      const quote = html[p];
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, p + 1);
        if (close < 0) throw new Error(`<${name}> has an unterminated ${attr} value`);
        value = html.slice(p + 1, close);
        p = close + 1;
      } else {
        const valueStart = p;
        while (p < html.length && !isSpace(html[p]) && html[p] !== '>') p += 1;
        value = html.slice(valueStart, p);
        if (/["'<=`]/.test(value))
          throw new Error(`<${name}> has a quote, <, = or \` in unquoted ${attr}`);
      }
    }
    if (!attrs.has(attr)) attrs.set(attr, decodeReferences(value));
  }
}

/** Index of the first `</name` (any case) at or after `from` that is followed by whitespace, '/' or '>'; -1 if none. */
function endTagIndex(html, name, from) {
  for (let k = html.indexOf('</', from); k >= 0; k = html.indexOf('</', k + 2)) {
    const after = html[k + 2 + name.length] ?? '';
    if (
      html.slice(k + 2, k + 2 + name.length).toLowerCase() === name &&
      (isSpace(after) || after === '/' || after === '>')
    ) {
      return k;
    }
  }
  return -1;
}

/** Start tags in document order, with lower-cased names and attributes (first occurrence wins, values decoded). */
function startTags(html) {
  const tags = [];
  let i = 0;
  for (;;) {
    i = html.indexOf('<', i);
    if (i < 0) return tags;
    if (html.startsWith('<!--', i)) {
      // No comment at all: the build emits none, and where one ends (`<!-->`, `<!--->`, `--!>`, conditional
      // comments) is where text checks and browsers disagree. check-pages.sh (D7b) fails on any `<!--` in the live
      // index.html, so a comment passed here would deploy and then turn verify red.
      throw new Error('HTML comment (<!--); index.html must hold none');
    } else if (html.startsWith('<!', i)) {
      if (!(
        tags.length === 0 &&
        html.slice(0, i).trim() === '' &&
        /^<!doctype html\s*>/i.test(html.slice(i))
      )) {
        throw new Error('markup declaration other than a leading <!doctype html>');
      }
      i = html.indexOf('>', i) + 1;
    } else if (html.startsWith('<?', i)) {
      throw new Error('<? (a bogus comment in HTML)');
    } else if (html.startsWith('</', i)) {
      if (!/^[A-Za-z]$/.test(html[i + 2] ?? ''))
        throw new Error('</ not followed by a letter (a bogus comment)');
      i = readTag(html, i).end;
    } else if (/^[A-Za-z]$/.test(html[i + 1] ?? '')) {
      const tag = readTag(html, i);
      tags.push({ name: tag.name, attrs: tag.attrs });
      i = tag.end;
      if (RAW_TEXT.has(tag.name)) {
        const close = endTagIndex(html, tag.name, i);
        if (close < 0)
          throw new Error(`unclosed <${tag.name}>: the rest of the page would be its text`);
        if ((tag.name === 'script' || tag.name === 'style') && html.slice(i, close).trim() !== '') {
          throw new Error(`inline <${tag.name}> content`);
        }
        i = close;
      }
    } else {
      i += 1; // a '<' that is text
    }
  }
}

/** URL candidates of a srcset or imagesrcset value (HTML "parse a srcset attribute", without descriptors). */
function srcsetUrls(value) {
  const urls = [];
  let p = 0;
  while (p < value.length) {
    while (p < value.length && (isSpace(value[p]) || value[p] === ',')) p += 1;
    if (p >= value.length) break;
    const start = p;
    while (p < value.length && !isSpace(value[p])) p += 1;
    let url = value.slice(start, p);
    // A comma touching the URL ends the candidate. Otherwise descriptors follow, and a comma inside parentheses
    // belongs to them, so it must not start a new candidate.
    if (url.endsWith(',')) url = url.replace(/,+$/, '');
    else {
      let depth = 0;
      while (p < value.length && (depth > 0 || value[p] !== ',')) {
        if (value[p] === '(') depth += 1;
        else if (value[p] === ')') depth -= 1;
        p += 1;
      }
    }
    urls.push(url);
  }
  return urls;
}

/** The URL in a meta refresh content value, '' when there is none; throws when it can't be read. */
function refreshUrl(content) {
  // `url=` is optional because browsers accept `0; /path` as well; an unclosed quote runs to the end of the value.
  const m = /^\s*[\d.]*\s*(?:[;,]\s*)?(?:url\s*=\s*)?([\s\S]*)$/i.exec(content);
  if (m === null) throw new Error(`unreadable meta refresh ${show(content)}`);
  let url = m[1].trim();
  if (url[0] === '"' || url[0] === "'") {
    const close = url.indexOf(url[0], 1);
    url = close < 0 ? url.slice(1) : url.slice(1, close);
  }
  return url;
}

/** The only fenced block in the policy doc, which must be a single line. */
function readPolicy(policyDoc) {
  const blocks = [...readFileSync(policyDoc, 'utf8').matchAll(/^```[^\n]*\n([\s\S]*?)^```\s*$/gm)];
  if (blocks.length !== 1)
    throw new Error(`${policyDoc} must hold exactly one fenced block, found ${blocks.length}`);
  const policy = blocks[0][1].trim();
  if (policy === '' || policy.includes('\n'))
    throw new Error(`the policy in ${policyDoc} must be one line`);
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
  // Files passed to precache( directly would be downloaded too, but the budget below would never count them.
  if (/\bprecache\s*\(/.test(swSource))
    throw new Error('sw.js calls precache( besides precacheAndRoute');
  const start = calls[0].index + calls[0][0].length - 1;
  // Strings are tracked so that a bracket inside a URL can't end the array early.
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

/** Resolves a URL against `${ORIGIN}${base}${from}`; returns the URL, or null if it leaves the base. */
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

/** Why an SVG's bytes can't be read the way a browser reads them, or null. */
function svgEncodingProblem(bytes) {
  if ((bytes[0] === 0xfe && bytes[1] === 0xff) || (bytes[0] === 0xff && bytes[1] === 0xfe)) {
    return 'a UTF-16 byte order mark';
  }
  // This also catches UTF-16 without a byte order mark, where each ASCII character carries a NUL byte, and the ESC of
  // ISO-2022-JP, which can split a tag name that the patterns below look for.
  const control = bytes.findIndex(
    (b) => (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) || b === 0x7f,
  );
  if (control >= 0)
    return `control byte 0x${bytes[control].toString(16).padStart(2, '0')} at ${control}`;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return 'bytes that are not valid UTF-8';
  }
  return null;
}

const SVG_PATTERNS = [
  ['<script', /<\s*(?:[\w.-]+:)?script\b/i],
  ['<foreignObject', /<\s*(?:[\w.-]+:)?foreignObject\b/i],
  ['an on...= attribute', /[\s"'/](?:[\w.-]+:)?on[a-z0-9_.-]*\s*=/i],
  ['a javascript: URL', /javascript:/i],
  ['a DOCTYPE', /<!DOCTYPE/i],
  ['an entity declaration', /<!ENTITY/i],
];

/** Decodes references until nothing changes, so double encoding such as `&amp;#x61;` is fully unwrapped. */
function decodeUntilStable(text) {
  let current = text;
  for (;;) {
    const next = decodeReferences(current);
    if (next === current) return current;
    current = next;
  }
}

/**
 * Problems with an SVG's markup against the allowlist (empty when it passes). `text` is the file after the BOM and
 * any leading XML declaration. Reads XML strictly: quoted attribute values, matching end tags, one root.
 */
function svgAllowlistProblems(text) {
  const problems = [];
  if (decodeUntilStable(text) !== text || text.includes('&')) {
    problems.push('a character or entity reference (none are allowed)');
  }
  const tagPattern = SVG_TAG;
  const stack = [];
  let rootSeen = false;
  let i = 0;
  while (i < text.length) {
    const lt = text.indexOf('<', i);
    const chunk = text.slice(i, lt < 0 ? text.length : lt);
    if (/[^ \t\r\n]/.test(chunk) && stack.at(-1) !== 'title') {
      problems.push(`text outside <title>: ${show(chunk.trim().slice(0, 40))}`);
    }
    if (lt < 0) break;
    if (text.startsWith('<!', lt) || text.startsWith('<?', lt)) {
      problems.push('a comment, CDATA section, declaration or processing instruction');
      return problems; // can't read past it safely
    }
    // The pattern is sticky, so it must match exactly at this `<` and can't skip ahead to a later, well-formed tag.
    tagPattern.lastIndex = lt;
    const m = tagPattern.exec(text);
    if (m === null) {
      problems.push(`markup at offset ${lt} that isn't a well-formed tag`);
      return problems;
    }
    i = tagPattern.lastIndex;
    const [, closing, name, attrText, selfClosing] = m;
    if (closing === '/') {
      if (attrText !== '' || selfClosing !== '' || stack.pop() !== name) {
        problems.push(`end tag </${name}> doesn't close the open element`);
        return problems;
      }
      continue;
    }
    const allowed = SVG_ELEMENTS.get(name);
    if (allowed === undefined) problems.push(`element <${name}> is not on the SVG allowlist`);
    if (!rootSeen) {
      rootSeen = true;
      if (name !== 'svg') problems.push(`the root element is <${name}>, not <svg>`);
    } else if (stack.length === 0) problems.push(`a second root element <${name}>`);
    else if (name === 'svg') problems.push('a nested <svg>');
    if (stack.at(-1) === 'title') problems.push(`element <${name}> inside <title>`);
    const seen = new Set();
    for (const a of attrText.matchAll(SVG_ATTRIBUTE)) {
      const attr = a[1];
      const value = a[2] ?? a[3];
      if (seen.has(attr)) problems.push(`<${name}> repeats attribute ${attr}`);
      seen.add(attr);
      if (allowed !== undefined && !allowed.has(attr)) {
        problems.push(`<${name}> attribute ${show(attr)} is not on the SVG allowlist`);
      } else if (attr === 'xmlns') {
        if (value !== SVG_NAMESPACE) problems.push(`xmlns ${show(value)} is not the SVG namespace`);
      } else if (!SVG_VALUE.test(value)) {
        problems.push(
          `<${name} ${attr}=${show(value)}> holds a character outside [A-Za-z0-9 #.,%-]`,
        );
      }
    }
    if (name === 'svg' && stack.length === 0 && !seen.has('xmlns')) {
      problems.push('the root <svg> has no xmlns');
    }
    if (selfClosing !== '/') stack.push(name);
  }
  if (!rootSeen) problems.push('no <svg> root element');
  if (stack.length > 0) problems.push(`unclosed <${stack.at(-1)}>`);
  return problems;
}

// ---------- The checks ----------

/**
 * Runs every rule on a dist directory. Returns { failures: [{rule, message}], notes: [{rule, message}] }.
 * `policyDoc` exists for the self-test only; the command line always uses docs/security/csp.md.
 */
export function checkDist(distDir, { policyDoc = POLICY_DOC } = {}) {
  const failures = [];
  const notes = [];
  const fail = (rule, message) => failures.push({ rule, message });
  const ok = (rule, message) => notes.push({ rule, message });
  const failed = (rule) => failures.some((f) => f.rule === rule);
  const read = (rel) => readFileSync(join(distDir, ...rel.split('/')), 'utf8');

  // structure
  let entries;
  try {
    if (!lstatSync(distDir).isDirectory()) throw new Error('not a directory');
    entries = walk(distDir);
  } catch (e) {
    fail('structure', `cannot read ${show(distDir)}: ${errorText(e)}`);
    return { failures, notes };
  }
  for (const e of entries) {
    if (e.isLink)
      fail('structure', `symlink ${show(e.rel)} (not followed; replace it with the file)`);
    else if (!e.isFile && !e.isDir)
      fail('structure', `${show(e.rel)} is not a regular file or directory`);
    else if (e.isFile && e.rel !== 'index.html' && !/\.(?:map|svgz)$/i.test(e.rel)) {
      if (!ALLOWED_EXTENSIONS.test(e.rel))
        fail('structure', `${show(e.rel)} has a type the gate doesn't check`);
    }
  }
  if (!failed('structure'))
    ok('structure', `${entries.filter((e) => e.isFile).length} files, all allowed types`);

  // csp and referrer
  let tags = null;
  try {
    tags = startTags(read('index.html'));
  } catch (e) {
    fail('csp', `index.html can't be read unambiguously: ${errorText(e)}`);
    // Skipping these can't let a bad build through: the csp failure above already fails the run.
    notes.push({ rule: 'referrer', message: 'skipped: index.html unreadable' });
    notes.push({ rule: 'links', message: 'skipped: index.html unreadable' });
  }
  if (tags !== null) {
    const precededOnlyByPreamble = (tag) =>
      tags.slice(0, tags.indexOf(tag)).every((t) => HEAD_PREAMBLE.has(t.name));

    let policy = null;
    try {
      policy = readPolicy(policyDoc);
      if (FORBIDDEN_CSP.test(policy))
        fail('csp', `the policy doc holds a forbidden source or directive`);
    } catch (e) {
      fail('csp', errorText(e));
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
      const forbidden = content.match(FORBIDDEN_CSP);
      if (forbidden) fail('csp', `CSP meta holds ${show(forbidden[0])}`);
      if (policy !== null && content !== policy) {
        fail(
          'csp',
          `CSP meta differs from the policy doc: built ${show(content)}, expected ${show(policy)}`,
        );
      }
      if (!precededOnlyByPreamble(cspMetas[0])) {
        fail(
          'csp',
          'CSP meta comes after an element other than meta or title, which it would not govern',
        );
      }
    }
    if (!failed('csp'))
      ok('csp', 'meta equals docs/security/csp.md, no forbidden tokens, first in head');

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
    fail('base', `cannot read manifest.webmanifest: ${errorText(e)}`);
  }

  // links
  if (tags !== null) {
    // Allowlist first: an element whose content a browser parses differently (noscript, template, svg, math,
    // textarea, plaintext...) could hide a script or URL from the checks below.
    for (const name of new Set(tags.map((t) => t.name))) {
      if (!HTML_ELEMENTS.has(name))
        fail('links', `<${name}> is not on the index.html element allowlist`);
    }
  }
  if (tags !== null && base !== null) {
    let count = 0;
    const checkUrl = (tag, attr, raw) => {
      count += 1;
      // As the URL parser does: drop tabs and newlines, trim C0 controls and spaces, read '\' as '/'.
      const value = trimC0(raw.replace(/[\t\n\r]/g, '')).replace(/\\/g, '/');
      const where = `<${tag.name} ${attr}=${show(raw)}>`;
      // decodeReferences knows only five names. A browser knows many more (`&sol;` is a slash), so the URL it would
      // load can't be told from here.
      if (value.includes('&')) fail('links', `${where} holds an undecoded character reference`);
      else if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(value))
        fail('links', `${where} is an absolute URL`);
      else if (underBase(value, base, 'index.html') === null) {
        fail('links', `${where} does not resolve under the base ${show(base)}`);
      }
    };
    for (const tag of tags) {
      for (const attr of URL_ATTRIBUTES) {
        if (tag.attrs.has(attr)) checkUrl(tag, attr, tag.attrs.get(attr));
      }
      if (tag.name === 'object' && tag.attrs.has('data'))
        checkUrl(tag, 'data', tag.attrs.get('data'));
      for (const attr of SRCSET_ATTRIBUTES) {
        if (tag.attrs.has(attr))
          for (const url of srcsetUrls(tag.attrs.get(attr))) checkUrl(tag, attr, url);
      }
      if (
        tag.name === 'meta' &&
        (tag.attrs.get('http-equiv') ?? '').trim().toLowerCase() === 'refresh'
      ) {
        try {
          const url = refreshUrl(tag.attrs.get('content') ?? '');
          if (url !== '') checkUrl(tag, 'content', url);
        } catch (e) {
          fail('links', errorText(e));
        }
      }
    }
    if (!failed('links')) ok('links', `${count} URLs under ${show(base)}`);
  } else if (base === null) {
    notes.push({ rule: 'links', message: 'skipped: no valid base' });
  }

  // svg
  const svgs = entries.filter((e) => e.isFile && /\.svgz?$/i.test(e.rel));
  for (const svg of svgs) {
    if (/\.svgz$/i.test(svg.rel)) {
      fail('svg', `${show(svg.rel)} is compressed and can't be checked`);
      continue;
    }
    const bytes = readFileSync(svg.path);
    const problem = svgEncodingProblem(bytes);
    if (problem !== null) {
      fail('svg', `${show(svg.rel)} holds ${problem}`);
      continue;
    }
    const raw = new TextDecoder('utf-8').decode(bytes); // drops a UTF-8 BOM
    const decl = /^<\?xml(?=[\t\n\r ?])([\s\S]*?)\?>/.exec(raw);
    if (decl !== null) {
      const encoding = /\bencoding\s*=\s*(["'])(.*?)\1/i.exec(decl[1]);
      if (encoding !== null && encoding[2].toLowerCase() !== 'utf-8') {
        fail('svg', `${show(svg.rel)} declares encoding ${show(encoding[2])}`);
      }
    }
    const body = raw.slice(decl === null ? 0 : decl[0].length);
    if (body.includes('<?')) {
      fail('svg', `${show(svg.rel)} holds <? other than a leading XML declaration`);
    }
    for (const p of svgAllowlistProblems(body)) fail('svg', `${show(svg.rel)}: ${p}`);
    const decoded = decodeReferences(raw).replace(/[\t\n\r]/g, ' ');
    // Whitespace removed, not replaced: the URL parser drops tabs and newlines, so a scheme split by one still works.
    const compact = decodeReferences(raw).replace(/[\t\n\r]/g, '');
    for (const [label, pattern] of SVG_PATTERNS) {
      if (pattern.test(raw) || pattern.test(decoded) || pattern.test(compact))
        fail('svg', `${show(svg.rel)} holds ${label}`);
    }
  }
  if (!failed('svg')) ok('svg', `${svgs.length} SVG files clean`);

  // sourcemap
  for (const e of entries.filter((f) => /\.map$/i.test(f.rel))) {
    fail('sourcemap', `${show(e.rel)} ships a source map`);
  }
  const code = entries.filter((e) => e.isFile && /\.(?:js|css)$/i.test(e.rel));
  for (const e of code) {
    if (/sourceMappingURL/i.test(readFileSync(e.path, 'latin1'))) {
      fail('sourcemap', `${show(e.rel)} holds a sourceMappingURL`);
    }
  }
  if (!failed('sourcemap'))
    ok('sourcemap', `no *.map files, no sourceMappingURL in ${code.length} files`);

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
        // underBase isn't enough: `..%2f` passes through the URL parser and only becomes `../` once decoded here, so
        // the check below looks at the file path itself.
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
      fail('precache', errorText(e));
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

// ---------- Self-test ----------

const fixtureFile = (dir, rel) => join(dir, ...rel.split('/'));
const replaceIn = (rel, from, to) => (dir) => {
  const text = readFileSync(fixtureFile(dir, rel), 'utf8');
  if (!text.includes(from)) throw new Error(`self-test edit: ${show(from)} not in ${rel}`);
  writeFileSync(fixtureFile(dir, rel), text.replace(from, to));
};
const writeBytes = (rel, bytes) => (dir) => writeFileSync(fixtureFile(dir, rel), bytes);
const SVG_HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">';

/** Cases written at run time into a temp copy of fixtures/good: committing them would trip repo tests or scanners. */
const RUNTIME_CASES = [
  // D5 review, Low: any HTML comment fails, wherever it is and whatever it holds (check-pages.sh fails on `<!--`).
  {
    name: 'csp--comment-in-body',
    rule: 'csp',
    message: /HTML comment/,
    edit: replaceIn('index.html', '</body>', '<!-- built by vite --></body>'),
  },
  {
    name: 'csp--comment-in-head',
    rule: 'csp',
    message: /HTML comment/,
    edit: replaceIn('index.html', '</head>', '<!-- head note --></head>'),
  },
  {
    name: 'csp--empty-comment',
    rule: 'csp',
    message: /HTML comment/,
    edit: replaceIn('index.html', '</body>', '<!----></body>'),
  },
  {
    name: 'csp--conditional-comment',
    rule: 'csp',
    message: /HTML comment/,
    edit: replaceIn(
      'index.html',
      '</head>',
      '<!--[if IE]><meta name="referrer" content="unsafe-url"><![endif]--></head>',
    ),
  },
  {
    name: 'csp--conditional-comment-revealed',
    rule: 'csp',
    message: /HTML comment/,
    edit: replaceIn(
      'index.html',
      '</head>',
      '<!--[if !IE]>--><meta name="robots" content="none"><!--<![endif]--></head>',
    ),
  },
  {
    name: 'csp--downlevel-revealed-conditional',
    rule: 'csp',
    message: /markup declaration other than a leading <!doctype html>/,
    edit: replaceIn(
      'index.html',
      '</head>',
      '<![if !IE]><meta name="robots" content="none"><![endif]></head>',
    ),
  },
  // tests/lint/bidi.test.ts bans a UTF-16 BOM in tracked files.
  {
    name: 'svg--utf16-bom',
    rule: 'svg',
    edit: writeBytes(
      'icons/icon.svg',
      Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`${SVG_HEAD}</svg>`, 'utf16le')]),
    ),
  },
  // ISO-2022-JP: ESC ( B switches to ASCII, so Chromium reads `<scr ESC(B ipt>` as <script> (D2 review, Medium).
  {
    name: 'svg--iso-2022-jp-escape',
    rule: 'svg',
    edit: writeBytes(
      'icons/icon.svg',
      Buffer.from(
        `<?xml version="1.0" encoding="ISO-2022-JP"?>\n${SVG_HEAD}<scr\x1b(Bipt>alert(1)</scr\x1b(Bipt></svg>\n`,
        'latin1',
      ),
    ),
  },
  {
    name: 'svg--invalid-utf8',
    rule: 'svg',
    edit: writeBytes('icons/icon.svg', Buffer.from([0x3c, 0x73, 0xc3, 0x28, 0x3e])),
  },
  {
    name: 'svg--svgz',
    rule: 'svg',
    edit: writeBytes('icons/icon.svgz', Buffer.from([0x1f, 0x8b, 0x08, 0x00])),
  },
  {
    name: 'links--c0-control-prefix',
    rule: 'links',
    edit: replaceIn(
      'index.html',
      'href="/fixture-app/icons/icon.svg"',
      'href="\u0001//evil.example/icon.svg"',
    ),
  },
  {
    name: 'links--undecoded-ampersand',
    rule: 'links',
    edit: replaceIn(
      'index.html',
      'href="/fixture-app/icons/icon.svg"',
      'href="/fixture-app/icons/icon.svg?a&sol;b"',
    ),
  },
  {
    name: 'structure--symlink',
    rule: 'structure',
    edit: (dir) => symlinkSync('app.css', fixtureFile(dir, 'assets/linked.css')),
  },
  {
    // The policy doc itself is checked: a temp copy holding 'unsafe-inline' must fail with that message.
    name: 'csp--forbidden-token-in-policy-doc',
    rule: 'csp',
    message: /the policy doc holds a forbidden/,
    edit: (dir) => {
      const policy = readPolicy(POLICY_DOC).replace(
        "script-src 'self'",
        "script-src 'self' 'unsafe-inline'",
      );
      writeFileSync(join(dir, '..', 'csp.md'), `# Policy\n\n\`\`\`text\n${policy}\n\`\`\`\n`);
    },
    policyDoc: (dir) => join(dir, '..', 'csp.md'),
  },
  // D2 re-review of 1bb232f, Medium: references decoded once let a double-encoded javascript: URL through an
  // XHTML iframe srcdoc; the inner frame ran with the site's origin in Chromium.
  {
    name: 'svg--srcdoc-double-encoding',
    rule: 'svg',
    message: /reference|not on the SVG allowlist/,
    edit: writeBytes(
      'icons/icon.svg',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:h="http://www.w3.org/1999/xhtml" viewBox="0 0 9 9">' +
        '<h:iframe srcdoc="&lt;iframe src=&quot;jav&amp;#x61;script:parent.console.log(1)&quot;&gt;&lt;/iframe&gt;"/></svg>\n',
    ),
  },
  // The XHTML namespace URI spelled with a character reference, on an unprefixed element.
  {
    name: 'svg--namespace-uri-reference',
    rule: 'svg',
    message: /reference|not on the SVG allowlist/,
    edit: writeBytes(
      'icons/icon.svg',
      '<svg xmlns="http://www.w3.org/2000/svg"><iframe xmlns="http://www.w3.org/1999/xht&#x6d;l" ' +
        'srcdoc="&lt;iframe src=&quot;jav&amp;#x61;script:1&quot;&gt;&lt;/iframe&gt;"/></svg>\n',
    ),
  },
  // D2 re-review, Low: content a browser parses differently hid a script from the links rule.
  {
    name: 'links--noscript-attribute',
    rule: 'links',
    message: /<noscript> is not on the index.html element allowlist/,
    edit: replaceIn(
      'index.html',
      '</body>',
      '<noscript><a title="</noscript><script type=module src=/other-app/x.js></script>"></a></noscript></body>',
    ),
  },
  {
    name: 'links--svg-title-script',
    rule: 'links',
    message: /<svg> is not on the index.html element allowlist/,
    edit: replaceIn(
      'index.html',
      '</body>',
      '<svg><title><script type=module src=/other-app/x.js></script></title></svg></body>',
    ),
  },
  {
    name: 'links--svg-textarea-script',
    rule: 'links',
    message: /<textarea> is not on the index.html element allowlist/,
    edit: replaceIn(
      'index.html',
      '</body>',
      '<svg><textarea><script href=/other-app/x.js></script></textarea></svg></body>',
    ),
  },
  // D2 review, Info: XML reads U+1680 and U+FEFF as name characters, so `<title U+1680>` is an unknown element to a
  // browser, and JS \s would have read it as <title>. Built from escapes: no tracked file holds either character.
  {
    name: 'svg--u1680-after-element-name',
    rule: 'svg',
    message: /isn't a well-formed tag/,
    edit: replaceIn('icons/icon.svg', '<title>', '<title\u1680>'),
  },
  {
    name: 'svg--ufeff-before-attribute',
    rule: 'svg',
    message: /isn't a well-formed tag/,
    edit: replaceIn('icons/icon.svg', '<rect width=', '<rect\ufeffwidth='),
  },
  {
    name: 'svg--u1680-text-outside-title',
    rule: 'svg',
    message: /text outside <title>/,
    edit: replaceIn('icons/icon.svg', '</svg>', '\u1680</svg>'),
  },
  // The absolute-URL branch on an allowed element (the committed fixture uses <img>, which the allowlist also fails).
  {
    name: 'links--absolute-url-on-link',
    rule: 'links',
    message: /is an absolute URL/,
    edit: replaceIn(
      'index.html',
      'href="/fixture-app/icons/icon.svg"',
      'href="https://user.github.io/other-app/icon.svg"',
    ),
  },
];

function selfTest() {
  const names = readdirSync(FIXTURES, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  let bad = 0;
  const covered = new Set();
  const judge = (label, expected, failures, message) => {
    const rules = [...new Set(failures.map((f) => f.rule))].sort();
    const passed =
      (expected === null ? rules.length === 0 : rules.length === 1 && rules[0] === expected) &&
      (message === undefined || failures.some((f) => message.test(f.message)));
    if (expected !== null && passed) covered.add(expected);
    out(
      `${passed ? 'ok  ' : 'FAIL'} ${label}: expected ${expected ?? 'pass'}, got ${rules.join(', ') || 'pass'}`,
    );
    if (!passed) {
      bad += 1;
      for (const f of failures) out(`       ${f.rule}: ${f.message}`);
    }
  };
  for (const name of names) {
    const expected = name.startsWith('good') ? null : name.split('--')[0];
    if (expected !== null && !RULES.includes(expected)) {
      out(`FAIL fixture ${name}: unknown rule ${show(expected)}`);
      bad += 1;
      continue;
    }
    judge(`fixture ${name}`, expected, checkDist(join(FIXTURES, name)).failures);
  }
  if (!names.includes('good')) {
    out('FAIL no good fixture');
    bad += 1;
  } else {
    for (const c of RUNTIME_CASES) {
      const tmp = mkdtempSync(join(tmpdir(), 'check-dist-'));
      try {
        const dir = join(tmp, 'dist');
        cpSync(join(FIXTURES, 'good'), dir, { recursive: true });
        c.edit(dir);
        const options = c.policyDoc === undefined ? {} : { policyDoc: c.policyDoc(dir) };
        judge(`generated ${c.name}`, c.rule, checkDist(dir, options).failures, c.message);
      } catch (e) {
        out(`FAIL generated ${c.name}: ${errorText(e)}`);
        bad += 1;
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    }
  }
  // Deleting a rule's last bad case must fail the self-test, or nothing would show that the rule can still fail.
  for (const rule of RULES.filter((r) => !covered.has(r))) {
    out(`FAIL no passing bad case for rule ${rule}`);
    bad += 1;
  }
  const total = names.length + RUNTIME_CASES.length;
  out(bad === 0 ? `self-test passed (${total} cases)` : `self-test failed (${bad} problems)`);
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
