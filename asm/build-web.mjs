// nasm + ld produce the real ELF; this bakes it, plus the emulator, into one self-contained web module.
import fs from 'fs'; import path from 'path'; import { execSync } from 'child_process';
const here = path.dirname(new URL(import.meta.url).pathname), tmp = '/tmp/_tc';
execSync(`nasm -f elf64 ${here}/toeclip.asm -o ${tmp}.o && ld -s -o ${tmp} ${tmp}.o`);
const elf = fs.readFileSync(tmp);
const emu = fs.readFileSync(path.join(here, 'x86emu.mjs'), 'utf8').replace(/^export /m, '');
const glue = fs.readFileSync(path.join(here, 'asmclip.glue.mjs'), 'utf8').replace('__ELF_B64__', elf.toString('base64'));
fs.writeFileSync(path.join(here, '..', 'public', 'asmclip.mjs'), emu + '\n' + glue);
console.log('elf', elf.length, 'bytes');
