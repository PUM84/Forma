// Запускать после применения SQL и отключения регистрации в отдельном Supabase.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
const ref = process.env.FORMA_PROJECT_ID,
  key = process.env.FORMA_PUBLISHABLE_KEY;
if (!/^[a-z0-9]{20}$/.test(ref || '') || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key || ''))
  throw Error('Нужны Project ID и публичный ключ sb_publishable_');
const url = 'https://' + ref + '.supabase.co';
await build({
  stdin: { contents: "export {createClient} from '@supabase/supabase-js';", resolveDir: process.cwd() },
  format: 'esm',
  platform: 'browser',
  bundle: true,
  minify: true,
  legalComments: 'inline',
  outfile: 'vendor/supabase.js',
});
const html = await readFile('index.html', 'utf8');
if (!/connect-src [^;]+;/.test(html)) throw Error('Проверь Content-Security-Policy');
await writeFile('index.html', html.replace(/connect-src [^;]+;/, 'connect-src ' + url + ';'));
await writeFile('cloud-settings.js', 'export default ' + JSON.stringify({ url, key }) + ';\n');
