// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { messages, ruleIds, SET_ATTR, setupEslintHarness } from './support/eslint-harness';

setupEslintHarness();

const SET_ATTR_NS = /setAttributeNS with srcdoc or an on\* name/;
const DOC_WRITE = /document\.write is not allowed/;
const DOC_WRITELN = /document\.writeln is not allowed/;
const JSX_SRCDOC = /JSX srcDoc/;

/** Snippets that need no JSX, so they lint the same in .ts, .tsx and .js. */
// Bracket, template-literal and window, globalThis and self spellings of the banned calls (F0c). A sample, not every
// combination.
const f0cFlagged: readonly (readonly [code: string, message: RegExp])[] = [
  ["el['setAttribute']('onclick', x);", SET_ATTR],
  ["el[`setAttribute`]('srcdoc', x);", SET_ATTR],
  ['el.setAttribute(`on${e}`, x);', SET_ATTR],
  ["el['setAttribute'](`srcdoc`, x);", SET_ATTR],
  ["el.setAttributeNS(null, 'onload', x);", SET_ATTR_NS],
  ["el['setAttributeNS'](null, 'srcdoc', x);", SET_ATTR_NS],
  ["el[`setAttributeNS`](null, 'ONERROR', x);", SET_ATTR_NS],
  ['el.setAttributeNS(null, `on${e}`, x);', SET_ATTR_NS],
  ["document['write'](x);", DOC_WRITE],
  ['window.document.write(x);', DOC_WRITE],
  ["window.document['writeln'](x);", DOC_WRITELN],
  ['globalThis.document.write(x);', DOC_WRITE],
  ['self.document.writeln(x);', DOC_WRITELN],
  ["window['document'].write(x);", DOC_WRITE],
  ['document[`write`](x);', DOC_WRITE],
  ['document.writeln(x);', DOC_WRITELN],
  ['window[`document`].write(x);', DOC_WRITE],
  ["globalThis[`document`]['write'](x);", DOC_WRITE],
  ['window[`document`].writeln(x);', DOC_WRITELN],
  ['self[`document`][`writeln`](x);', DOC_WRITELN],
];

// Look-alikes that must stay legal: write on something other than a document, other members of a document, and
// attribute names that are not srcdoc or on*. write and writeln stay banned through any object's document property.
const f0cClean: readonly string[] = [
  "el.setAttribute('class', x);",
  "el.setAttributeNS(null, 'class', x);",
  "el['setAttribute']('class', x);",
  "el.setAttributeNS('onx', 'class', x);",
  'stream.write(x);',
  "writer['write'](x);",
  'void res.document.title;',
  'window.document.title = x;',
  'res.document.print(x);',
  'window[`document`].title = x;',
];

const sinks: readonly (readonly [name: string, code: string, rule: string])[] = [
  ['innerHTML', 'el.innerHTML = x;', 'no-restricted-properties'],
  ['setHTMLUnsafe', 'el.setHTMLUnsafe(x);', 'no-restricted-properties'],
  ['parseHTMLUnsafe', 'Document.parseHTMLUnsafe(x);', 'no-restricted-properties'],
  ['setAttribute srcdoc', "el.setAttribute('srcdoc', x);", 'no-restricted-syntax'],
  ['setAttribute SRCDOC', "el.setAttribute('SRCDOC', x);", 'no-restricted-syntax'],
  ['setAttribute onclick', "el.setAttribute('onclick', x);", 'no-restricted-syntax'],
  ['setAttribute onerror', "el.setAttribute('onerror', x);", 'no-restricted-syntax'],
  ['document.write', 'document.write(x);', 'no-restricted-syntax'],
  ['eval', 'eval(x);', 'no-eval'],
];

describe('security lint rules', () => {
  describe.each(['src/theme/theme.ts', 'src/__probe__.js'])('in %s', (filePath) => {
    it.each(sinks)('reports %s', async (_name, code, rule) => {
      expect(await ruleIds(code, filePath)).toContain(rule);
    });

    it('reports nothing for a clean snippet', async () => {
      const code =
        "export const el = document.createElement('div');\nel.setAttribute('title', 'hi');\nel.textContent = 'ok';\n";
      expect(await ruleIds(code, filePath)).toEqual([]);
    });
  });

  describe.each(['src/theme/theme.ts', 'src/main.tsx', 'src/__probe__.js', 'src/__probe__.jsx'])(
    'F0c in %s',
    (filePath) => {
      it.each(f0cFlagged)('reports %s', async (code, message) => {
        expect((await messages(code, filePath)).some((m) => message.test(m))).toBe(true);
      });

      it.each(f0cClean)('reports nothing for %s', async (code) => {
        expect(await messages(code, filePath)).toEqual([]);
      });
    },
  );

  describe.each(['src/main.tsx', 'src/__probe__.jsx'])('JSX srcDoc in %s', (filePath) => {
    it.each(['<iframe srcDoc={x} />', '<iframe srcdoc="<b>" />', '<iframe SRCDOC={x} />'])(
      'reports %s',
      async (jsx) => {
        const code = `export const a = ${jsx};\n`;
        expect((await messages(code, filePath)).some((m) => JSX_SRCDOC.test(m))).toBe(true);
      },
    );

    it('reports nothing for a clean iframe', async () => {
      const code = 'export const a = <iframe title="t" src="/a" />;\n';
      expect((await messages(code, filePath)).some((m) => JSX_SRCDOC.test(m))).toBe(false);
    });
  });
});
