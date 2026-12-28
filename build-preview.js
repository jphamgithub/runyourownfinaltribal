// Builds preview.html: the whole front end in one self-contained file (no server needed).
// In the preview, accounts and votes live in the viewer's browser only.
const fs = require('fs');
const path = require('path');
const pub = p => fs.readFileSync(path.join(__dirname, 'public', p), 'utf8');
const engine = pub('engine.mjs').replace(/^export /gm, '');
const bagSrc = pub('bag.mjs').replace(/^export /gm, '');
const earthSrc = pub('earth.mjs').replace(/^export /gm, '');
const finSrc = pub('finale.mjs').replace(/^import \* as THREE from 'three';\n/m, '').replace(/^import \{ EARTH \} from '\.\/earth\.mjs';\n/m, '').replace(/^export /gm, '');
const rgSrc = pub('range.mjs').replace(/^import \* as THREE from 'three';\n/m, '').replace(/^export /gm, '');
const plSrc = pub('polish.mjs').replace(/^export /gm, '');
const rushSrc = pub('rush.mjs').replace(/^export /gm, '');
const chSrc = pub('chess.mjs').replace(/^export /gm, '');
const opsSimSrc = pub('ops-sim.mjs').replace(/^export /gm, '');
const opsSrc = pub('ops.mjs').replace(/^import \* as THREE from 'three';\n/m, '').replace(/^import \{ OPS \} from '\.\/ops-sim\.mjs';\n/m, '').replace(/^export /gm, '');
const wlSrc = pub('wordlogic.mjs').replace(/^export /gm, '');
const wdSrc = pub('words.mjs').replace(/^import \{ WL \} from '\.\/wordlogic\.mjs';\n/m, '').replace(/^export /gm, '');
const postSrc = pub('post.mjs').replace(/^export /gm, '');
const kitSrc = pub('kit.mjs').replace(/^export /gm, '');
const lcSrc = pub('livechat.mjs').replace(/^export /gm, '');
const zoneSrc = pub('zone.mjs').replace(/^export /gm, '');
const romeoSrc = pub('romeo.mjs').replace(/^import \* as THREE from 'three';\n/m, '').replace(/^export /gm, '');
const simSrc = pub('sim.mjs').replace(/^import \* as THREE from 'three';\n/m, '').replace(/^export /gm, '');
const shvSrc = pub('shave.mjs').replace(/^export /gm, '');
const clipSrc = pub('asmclip.mjs').replace(/^export /gm, '');
const app = pub('app.js').replace(/^import \{[^}]+\} from '\.\/engine\.mjs';\n/m, '').replace(/^import \{ createSim \} from '\.\/sim\.mjs';\n/m, '').replace(/^import \{ createShave \} from '\.\/shave\.mjs';\n/m, '').replace(/^import \{ createAsmClip \} from '\.\/asmclip\.mjs';\n/m, '').replace(/^import \{ createRomeo \} from '\.\/romeo\.mjs';\n/m, '').replace(/^import \{ createZone \} from '\.\/zone\.mjs';\n/m, '').replace(/^import \{ createBag \} from '\.\/bag\.mjs';\n/m, '').replace(/^import \{ createRange \} from '\.\/range\.mjs';\n/m, '').replace(/^import \{ createPolish \} from '\.\/polish\.mjs';\n/m, '').replace(/^import \{ createRush \} from '\.\/rush\.mjs';\n/m, '').replace(/^import \{ createChess \} from '\.\/chess\.mjs';\n/m, '').replace(/^import \{ createOps \} from '\.\/ops\.mjs';\n/m, '').replace(/^import \{ createWords \} from '\.\/words\.mjs';\n/m, '').replace(/^import \{ createKit \} from '\.\/kit\.mjs';\n/m, '').replace(/^import \{ createLiveChat \} from '\.\/livechat\.mjs';\n/m, '').replace(/^import \{ makePost \} from '\.\/post\.mjs';\n/m, '');
const anbSrc = fs.readFileSync(path.join(__dirname, 'public', 'anbuilders', 'index.html'), 'utf8').replace(/<\/script>/gi, '<\\/script>').replace(/\.\.\/"/g, '#"');
let html = pub('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${pub('style.css')}</style>`)
  .replace('<script type="module" src="app.js"></script>', () => `<script>window.__ANB_HTML = ${JSON.stringify(anbSrc).replace(/<\//g, '<\\/')};</script><script type="module">\n${engine}\n${simSrc}\n${shvSrc}\n${clipSrc}\n${romeoSrc}\n${zoneSrc}\n${bagSrc}\n${rgSrc}\n${earthSrc}\n${finSrc}\n${postSrc}\n${plSrc}
${rushSrc}\n${chSrc}\n${opsSimSrc}\n${opsSrc}\n${wlSrc}\n${wdSrc}\n${kitSrc}\n${lcSrc}\n${app}\n</script>`);
if (/<\/script>/i.test(engine + simSrc + shvSrc + clipSrc + romeoSrc + zoneSrc + bagSrc + rgSrc + earthSrc + finSrc + postSrc + plSrc + rushSrc + chSrc + opsSimSrc + opsSrc + wlSrc + wdSrc + kitSrc + lcSrc + app)) throw new Error('script contains </script>');
fs.writeFileSync(path.join(__dirname, 'preview.html'), html);
console.log('preview.html', (html.length / 1024).toFixed(1) + ' KB');
