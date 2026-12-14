// Assembles asm/toeclip.wat -> wasm, then bakes it into public/toeclip.mjs (base64) next to the small JS host.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url), here = path.dirname(new URL(import.meta.url).pathname);
const wabt = await (require(process.env.WABT || 'wabt'))();
const m = wabt.parseWat('toeclip.wat', fs.readFileSync(path.join(here, 'toeclip.wat'), 'utf8'), { bulk_memory: true });
m.validate(); const { buffer } = m.toBinary({});
fs.writeFileSync(path.join(here, 'toeclip.wasm'), buffer);
const glue = fs.readFileSync(path.join(here, 'clip.glue.mjs'), 'utf8').replace('__WASM_B64__', Buffer.from(buffer).toString('base64'));
fs.writeFileSync(path.join(here, '..', 'public', 'toeclip.mjs'), glue);
console.log('toeclip.wasm', buffer.length, 'bytes');
