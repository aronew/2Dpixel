import { defineConfig } from 'vite';
import { fileURLToPath } from 'url';
import path from 'path';
const here = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({ root: here, publicDir: path.join(here, 'public'), server: { port: 5174, host: true }, build: { outDir: path.join(here, 'dist'), emptyOutDir: true, assetsInlineLimit: 0 } });
