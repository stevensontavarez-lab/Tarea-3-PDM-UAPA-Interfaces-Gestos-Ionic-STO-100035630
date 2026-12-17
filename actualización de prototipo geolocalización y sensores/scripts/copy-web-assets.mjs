import { cp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const outputDirectory = resolve(projectRoot, 'dist');

await mkdir(outputDirectory, { recursive: true });

await cp(
  resolve(projectRoot, 'connectivity-feature.js'),
  resolve(outputDirectory, 'connectivity-feature.js'),
  { force: true }
);

for (const directory of ['assets']) {
  await cp(
    resolve(projectRoot, directory),
    resolve(outputDirectory, directory),
    { recursive: true, force: true }
  );
}
