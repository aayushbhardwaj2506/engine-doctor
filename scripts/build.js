// Builds dist/engine-doctor.html: one self-contained file with the core inlined.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const core = fs.readFileSync(path.join(root, 'src', 'core.js'), 'utf8');
const tag = '<script src="src/core.js"></script>';
if (!html.includes(tag)) throw new Error('index.html no longer loads src/core.js');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'engine-doctor.html');
fs.writeFileSync(out, html.replace(tag, () => `<script>\n${core}\n</script>`));
console.log('Wrote', path.relative(root, out));
