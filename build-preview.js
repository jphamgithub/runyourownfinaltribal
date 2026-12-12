// Builds preview.html: the whole front end in one self-contained file (no server needed).
// In the preview, accounts and votes live in the viewer's browser only.
const fs = require('fs');
const path = require('path');
const pub = p => fs.readFileSync(path.join(__dirname, 'public', p), 'utf8');
const engine = pub('engine.mjs').replace(/^export /gm, '');
const app = pub('app.js').replace(/^import \{[^}]+\} from '\.\/engine\.mjs';\n/m, '');
let html = pub('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${pub('style.css')}</style>`)
  .replace('<script type="module" src="app.js"></script>', () => `<script type="module">\n${engine}\n${app}\n</script>`);
if (/<\/script>/i.test(engine + app)) throw new Error('script contains </script>');
fs.writeFileSync(path.join(__dirname, 'preview.html'), html);
console.log('preview.html', (html.length / 1024).toFixed(1) + ' KB');
