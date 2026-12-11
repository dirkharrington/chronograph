/// <reference types="node" />
import { ESLint } from 'eslint';

const eslint = new ESLint({ cwd: `${import.meta.dirname}/../..` });

async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId ?? 'fatal');
}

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

  it('reports dangerouslySetInnerHTML in .jsx', async () => {
    const code = 'export const A = ({ h }) => <div dangerouslySetInnerHTML={{ __html: h }} />;\n';
    expect(await ruleIds(code, 'src/__probe__.jsx')).toContain('react/no-danger');
  });

  it.each(['src/theme/theme.ts', 'src/__probe__.js', 'src/__probe__.jsx'])(
    'bans importing src/test from non-test code in %s',
    async (filePath) => {
      const code = "import { x } from './test/setup';\nvoid x;\n";
      expect(await ruleIds(code, filePath)).toContain('no-restricted-imports');
    },
  );

  it('allows the src/test import in a .js test file', async () => {
    const code = "import { x } from './test/setup';\nvoid x;\n";
    expect(await ruleIds(code, 'src/theme/a.test.js')).not.toContain('no-restricted-imports');
  });
});
