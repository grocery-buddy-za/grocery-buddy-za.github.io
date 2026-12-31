import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
const srcHtml = path.join(distDir, 'index.html');
const routes = ['content', 'image-finder', 'metrics'];

for (const route of routes) {
  const destDir = path.join(distDir, route);
  fs.mkdirSync(destDir, {recursive: true});
  fs.copyFileSync(srcHtml, path.join(destDir, 'index.html'));
}
