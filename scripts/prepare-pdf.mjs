import { createRequire } from 'node:module';
import { copyFile, mkdir } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const destination = new URL('../public/pdfjs/', import.meta.url);
await mkdir(destination, { recursive: true });
await copyFile(require.resolve('pdfjs-dist/build/pdf.worker.min.mjs'), new URL('pdf.worker.min.mjs', destination));
console.log('Local PDF worker prepared.');
