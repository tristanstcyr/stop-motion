import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const manifest = JSON.parse(await readFile('dist/.vite/manifest.json', 'utf8'));
const entry = Object.keys(manifest).find((key) => manifest[key].isEntry);
if (!entry) throw new Error('No built entry was found');
function required(key, seen = new Set(), files = new Set()) {
  if (seen.has(key)) return files;
  seen.add(key);
  const { file, css = [], imports = [] } = manifest[key];
  for (const asset of [file, ...css]) if (/\.(?:m?js|css)$/.test(asset)) files.add(asset);
  for (const dep of imports) required(dep, seen, files);
  return files;
}
async function size(files) {
  const compressed = await Promise.all(
    [...files].map(async (file) => gzipSync(await readFile('dist/' + file)).byteLength),
  );
  return compressed.reduce((sum, bytes) => sum + bytes, 0);
}
const initial = required(entry);
const startup = await size(initial);
const kb = (bytes) => (bytes / 1024).toFixed(2) + ' KiB gzip';
console.log('My Movies: ' + kb(startup) + ' (budget: 100 KiB gzip)');
for (const key of Object.keys(manifest).filter((key) => manifest[key].isDynamicEntry)) {
  console.log(
    key + ': ' + kb(await size([...required(key)].filter((asset) => !initial.has(asset)))),
  );
}
if (startup > 100 * 1024) process.exitCode = 1;
