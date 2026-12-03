import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const manifestPath = resolve('android', 'app', 'src', 'main', 'AndroidManifest.xml');
let manifest = await readFile(manifestPath, 'utf8');

if (!manifest.includes('android:usesCleartextTraffic=')) {
  const applicationTag = manifest.match(/<application\b/);
  if (!applicationTag) {
    throw new Error(`No se encontró la etiqueta <application> en ${manifestPath}.`);
  }
  manifest = manifest.replace(applicationTag[0], `${applicationTag[0]} android:usesCleartextTraffic="true"`);
  await writeFile(manifestPath, manifest, 'utf8');
}

console.log('Android permite HTTP en la red local para la API de demostración.');
