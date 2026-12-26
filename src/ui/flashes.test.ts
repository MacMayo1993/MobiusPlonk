import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const folder = new URL('./', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, folder), 'utf8');
const sheets = readdirSync(folder).filter((name) => name.endsWith('.css'));

/** The bodies of a stylesheet's keyframes, braces matched. */
function keyframes(css: string): string[] {
  return [...css.matchAll(/@keyframes [\w-]+ \{/g)].map((match) => {
    let end = match.index + match[0].length;
    for (let depth = 1; depth > 0; end++) {
      if (css[end] === '{') depth++;
      if (css[end] === '}') depth--;
    }
    return css.slice(match.index, end);
  });
}

it('scales every brightness pulse by --pulse, which Screen flashes off sets to 0', () => {
  expect(read('styles.css')).toMatch(/:root\[data-no-flashes\] \{\s*--pulse: 0;/);
  const fixed = sheets.flatMap((name) =>
    keyframes(read(name)).flatMap((body) =>
      [...body.matchAll(/brightness\(([\d.]+)\)/g)]
        .filter((match) => Number(match[1]) > 1)
        .map((match) => `${name}: ${body.slice(11, body.indexOf(' {'))} ${match[0]}`),
    ),
  );
  expect(fixed).toEqual([]);
});
