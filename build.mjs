import { readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';

for (const name of ['detector', 'app']) {
  const source = await readFile(new URL(`./src/${name}.ts`, import.meta.url), 'utf8');
  const js = stripTypeScriptTypes(source).replace(/^[ \t]+$/gm, '');
  await writeFile(new URL(`./dist/${name}.js`, import.meta.url), js);
}
