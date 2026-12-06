const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');
const stylesDir = path.join(rootDir, 'styles');
const cssInput = path.join(rootDir, 'src', 'input.css');
const cssOutput = path.join(stylesDir, 'tailwind.min.css');

fs.mkdirSync(stylesDir, { recursive: true });
const tailwindCli = require.resolve('tailwindcss/lib/cli.js');
execFileSync(
  process.execPath,
  [tailwindCli, '-i', cssInput, '-o', cssOutput, '--minify'],
  { cwd: rootDir, stdio: 'inherit' }
);

fs.rmSync(publicDir, { recursive: true, force: true });
fs.mkdirSync(publicDir, { recursive: true });

fs.copyFileSync(path.join(rootDir, 'index.html'), path.join(publicDir, 'index.html'));

fs.mkdirSync(path.join(publicDir, 'styles'), { recursive: true });
fs.copyFileSync(cssOutput, path.join(publicDir, 'styles', 'tailwind.min.css'));

const assetsSrc = path.join(rootDir, 'src', 'assets');
if (fs.existsSync(assetsSrc)) {
  fs.cpSync(assetsSrc, path.join(publicDir, 'src', 'assets'), { recursive: true });
}

const staticExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.ico', '.txt', '.xml', '.webmanifest']);
for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
  if (entry.isFile() && staticExts.has(path.extname(entry.name).toLowerCase())) {
    fs.copyFileSync(path.join(rootDir, entry.name), path.join(publicDir, entry.name));
  }
}

if (!fs.existsSync(path.join(publicDir, 'index.html')) || !fs.existsSync(path.join(publicDir, 'styles', 'tailwind.min.css'))) {
  console.error('Build failed: missing index.html or styles/tailwind.min.css in public/');
  process.exit(1);
}

console.log('Build verified: public/index.html and public/styles/tailwind.min.css ready');
