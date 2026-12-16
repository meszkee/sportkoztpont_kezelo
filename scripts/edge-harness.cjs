// Exercise the actual Edge Function handlers with simulated external services.
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
function handler(name, db, fetch) {
  const file = path.join(__dirname, '../supabase/functions', name, 'index.ts');
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  let serve;
  const Deno = { serve: callback => { serve = callback; }, env: { get: key => 'test-' + key } };
  const importMock = () => ({ createClient: () => db });
  new Function('require', 'exports', 'Deno', 'fetch', js)(importMock, {}, Deno, fetch);
  return (token, body) => serve(new Request('https://example.invalid', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(body),
  }));
}

module.exports = { handler };
