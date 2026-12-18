/* A small x86-64 emulator: just enough of the instruction set to run the real compiled toeclip binary
   (asm/toeclip.asm) in a browser, plus the five Linux syscalls it makes. Everything is BigInt-simple and slow-but-fine.
   It loads the actual ELF file, so what runs here is the same machine code `./toeclip` runs natively. */
function createX86Emu(elf, host) {
  const MEM = new Uint8Array(0x460000), dv = new DataView(MEM.buffer);
  const R = new Array(16).fill(0n), M64 = (1n << 64n) - 1n;
  let rip = 0, ZF = false, SF = false, CF = false, OF = false, state = 'run', sleepMs = 0, steps = 0;
  const e = new DataView(elf.buffer, elf.byteOffset, elf.byteLength);
  const phoff = Number(e.getBigUint64(32, true)), phsz = e.getUint16(54, true), phn = e.getUint16(56, true);
  rip = Number(e.getBigUint64(24, true));
  for (let i = 0; i < phn; i++) {
    const ph = phoff + i * phsz; if (e.getUint32(ph, true) !== 1) continue;
    const off = Number(e.getBigUint64(ph + 8, true)), va = Number(e.getBigUint64(ph + 16, true)), fsz = Number(e.getBigUint64(ph + 32, true));
    MEM.set(elf.subarray(off, off + fsz), va);
  }
  R[4] = 0x45f000n;

  const mask = sz => (1n << BigInt(sz * 8)) - 1n;
  const rd = (a, sz) => { a = Number(a); if (a < 0 || a + sz > MEM.length) throw new Error('bad read ' + a.toString(16)); return sz === 1 ? BigInt(MEM[a]) : sz === 2 ? BigInt(dv.getUint16(a, true)) : sz === 4 ? BigInt(dv.getUint32(a, true)) : dv.getBigUint64(a, true); };
  const wr = (a, sz, v) => { a = Number(a); if (a < 0 || a + sz > MEM.length) throw new Error('bad write ' + a.toString(16)); v &= mask(sz); if (sz === 1) MEM[a] = Number(v); else if (sz === 2) dv.setUint16(a, Number(v), true); else if (sz === 4) dv.setUint32(a, Number(v), true); else dv.setBigUint64(a, v, true); };
  let rex = 0, hasRex = false;
  const getReg = (i, sz) => sz === 8 ? R[i] : sz === 4 ? R[i] & 0xffffffffn : sz === 2 ? R[i] & 0xffffn : (i < 4 || hasRex) ? R[i] & 0xffn : (R[i - 4] >> 8n) & 0xffn;
  const setReg = (i, sz, v) => {
    if (sz === 8) R[i] = v & M64; else if (sz === 4) R[i] = v & 0xffffffffn; else if (sz === 2) R[i] = (R[i] & ~0xffffn) | (v & 0xffffn);
    else if (i < 4 || hasRex) R[i] = (R[i] & ~0xffn) | (v & 0xffn); else R[i - 4] = (R[i - 4] & ~0xff00n) | ((v & 0xffn) << 8n);
  };
  const sx = (v, sz) => { const b = BigInt(sz * 8); v &= mask(sz); return v >> (b - 1n) ? v - (1n << b) : v; };
  const flagsZS = (r, sz) => { ZF = r === 0n; SF = ((r >> BigInt(sz * 8 - 1)) & 1n) === 1n; };
  function alu(op, a, b, sz) {          // 0 add 1 or 4 and 5 sub 6 xor 7 cmp; returns result (caller decides whether to store)
    const m = mask(sz), top = BigInt(sz * 8 - 1); a &= m; b &= m; let r;
    if (op === 0) { r = a + b; CF = r > m; r &= m; OF = (((a ^ r) & (b ^ r)) >> top & 1n) === 1n; }
    else if (op === 5 || op === 7) { r = (a - b) & m; CF = a < b; OF = (((a ^ b) & (a ^ r)) >> top & 1n) === 1n; }
    else { r = op === 1 ? a | b : op === 4 ? a & b : a ^ b; CF = false; OF = false; }
    flagsZS(r, sz); return r;
  }
  const cc = c => { switch (c) {
    case 0: return OF; case 1: return !OF; case 2: return CF; case 3: return !CF; case 4: return ZF; case 5: return !ZF;
    case 6: return CF || ZF; case 7: return !CF && !ZF; case 8: return SF; case 9: return !SF; case 12: return SF !== OF; case 13: return SF === OF;
    case 14: return ZF || SF !== OF; case 15: return !ZF && SF === OF; default: throw new Error('cc ' + c); } };

  function step() {
    let p = rip, rep = false, o16 = false, b = MEM[p];
    for (;; b = MEM[p]) { if (b === 0x66) { o16 = true; p++; } else if (b === 0xf3) { rep = true; p++; } else break; }
    rex = 0; hasRex = false; if ((b & 0xf0) === 0x40) { rex = b; hasRex = true; p++; b = MEM[p]; }
    const W = (rex & 8) !== 0, rR = (rex & 4) << 1, rX = (rex & 2) << 2, rB = (rex & 1) << 3;
    const op = MEM[p++], osz = W ? 8 : o16 ? 2 : 4;
    const i8 = () => { const v = (MEM[p] << 24) >> 24; p++; return BigInt(v); };
    const i32 = () => { const v = dv.getInt32(p, true); p += 4; return BigInt(v); };
    const u8 = () => BigInt(MEM[p++]);
    // modrm: returns an operand accessor
    function modrm(imm) {
      const m = MEM[p++], mod = m >> 6, reg = ((m >> 3) & 7) | rR, rl = m & 7;
      if (mod === 3) { const r = rl | rB; return { reg, isReg: true, get: s => getReg(r, s), set: (s, v) => setReg(r, s, v), r }; }
      let ea = 0, rip_ = false;
      if (rl === 4) {
        const sib = MEM[p++], sc = sib >> 6, ix = ((sib >> 3) & 7) | rX, bs = sib & 7;
        if (bs === 5 && mod === 0) { ea = Number(dv.getInt32(p, true)); p += 4; } else ea = Number(R[bs | rB]);
        if (ix !== 4) ea += Number(R[ix]) * (1 << sc);
      } else if (rl === 5 && mod === 0) { rip_ = true; } else ea = Number(R[rl | rB]);
      if (mod === 1) { ea += (MEM[p] << 24) >> 24; p++; }
      else if (mod === 2) { ea += dv.getInt32(p, true); p += 4; }
      else if (rip_) { const d = dv.getInt32(p, true); p += 4; ea = p + imm + d; }
      return { reg, isReg: false, ea, get: s => rd(ea, s), set: (s, v) => wr(ea, s, v) };
    }
    const next = () => { rip = p; };
    // ALU block 00-3F
    if (op < 0x40 && (op & 7) < 6) {
      const k = op >> 3, f = op & 7;
      if (f === 4 || f === 5) { const sz = f === 4 ? 1 : osz, imm = f === 4 ? u8() : i32(), r = alu(k, getReg(0, sz), imm, sz); if (k !== 7) setReg(0, sz, r); return next(); }
      const sz = (f & 1) ? osz : 1, m = modrm(0);
      if (f < 2) { const r = alu(k, m.get(sz), getReg(m.reg, sz), sz); if (k !== 7) m.set(sz, r); }
      else { const r = alu(k, getReg(m.reg, sz), m.get(sz), sz); if (k !== 7) setReg(m.reg, sz, r); }
      return next();
    }
    if (op >= 0x50 && op <= 0x57) { R[4] -= 8n; wr(R[4], 8, R[(op & 7) | rB]); return next(); }
    if (op >= 0x58 && op <= 0x5f) { R[(op & 7) | rB] = rd(R[4], 8); R[4] += 8n; return next(); }
    if (op >= 0x70 && op <= 0x7f) { const d = Number(i8()); if (cc(op & 15)) p += d; return next(); }
    switch (op) {
      case 0x80: case 0x81: case 0x83: {
        const sz = op === 0x80 ? 1 : osz, isz = op === 0x81 ? 4 : 1, m = modrm(isz), k = m.reg & 7;
        const imm = op === 0x81 ? i32() : i8(), r = alu(k, m.get(sz), imm, sz); if (k !== 7) m.set(sz, r); return next(); }
      case 0x84: case 0x85: { const sz = op === 0x84 ? 1 : osz, m = modrm(0); alu(4, m.get(sz), getReg(m.reg, sz), sz); return next(); }
      case 0x88: case 0x89: { const sz = op === 0x88 ? 1 : osz, m = modrm(0); m.set(sz, getReg(m.reg, sz)); return next(); }
      case 0x8a: case 0x8b: { const sz = op === 0x8a ? 1 : osz, m = modrm(0); setReg(m.reg, sz, m.get(sz)); return next(); }
      case 0x8d: { const m = modrm(0); setReg(m.reg, osz, BigInt(m.ea)); return next(); }
      case 0xa4: { let n = rep ? Number(R[1]) : 1; while (n-- > 0) { wr(R[7], 1, rd(R[6], 1)); R[6]++; R[7]++; } if (rep) R[1] = 0n; return next(); }
      case 0xaa: wr(R[7], 1, R[0]); R[7]++; return next();
      case 0xac: R[0] = (R[0] & ~0xffn) | rd(R[6], 1); R[6]++; return next();
      case 0xc1: case 0xd1: {
        const m = modrm(op === 0xc1 ? 1 : 0), cnt = op === 0xc1 ? Number(u8()) : 1, k = m.reg & 7, bits = osz * 8, c = cnt & (W ? 63 : 31);
        let v = m.get(osz) & mask(osz);
        if (c) {
          if (k === 4) { CF = ((v >> BigInt(bits - c)) & 1n) === 1n; v = (v << BigInt(c)) & mask(osz); }
          else if (k === 5) { CF = ((v >> BigInt(c - 1)) & 1n) === 1n; v >>= BigInt(c); } else throw new Error('shift /' + k);
          flagsZS(v, osz); m.set(osz, v);
        }
        return next(); }
      case 0xb0: case 0xb1: case 0xb2: case 0xb3: case 0xb4: case 0xb5: case 0xb6: case 0xb7: setReg((op & 7) | rB, 1, u8()); return next();
      case 0xb8: case 0xb9: case 0xba: case 0xbb: case 0xbc: case 0xbd: case 0xbe: case 0xbf:
        if (W) { const v = dv.getBigUint64(p, true); p += 8; setReg((op & 7) | rB, 8, v); } else setReg((op & 7) | rB, osz, i32()); return next();
      case 0x90: return next();
      case 0xc3: rip = Number(rd(R[4], 8)); R[4] += 8n; return;
      case 0xc6: { const m = modrm(1); m.set(1, u8()); return next(); }
      case 0xc7: { const m = modrm(4); m.set(osz, i32()); return next(); }
      case 0xe2: { const d = Number(i8()); R[1] = (R[1] - 1n) & M64; if (R[1] !== 0n) p += d; return next(); }
      case 0xe8: { const d = Number(i32()); R[4] -= 8n; wr(R[4], 8, BigInt(p)); rip = p + d; return; }
      case 0xe9: { const d = Number(i32()); rip = p + d; return; }
      case 0xeb: { const d = Number(i8()); rip = p + d; return; }
      case 0xf7: case 0xf6: {
        const sz = op === 0xf6 ? 1 : osz, m = modrm(0), k = m.reg & 7;
        if (k === 6) {                       // div
          const dvd = sz === 1 ? getReg(0, 2) : (getReg(2, sz) << BigInt(sz * 8)) | getReg(0, sz), dvs = m.get(sz);
          if (dvs === 0n) throw new Error('divide by zero'); const q = dvd / dvs, r = dvd % dvs;
          if (sz === 1) { setReg(0, 1, q); setReg(4, 1, r); } else { setReg(0, sz, q); setReg(2, sz, r); }
          return next(); }
        throw new Error('F7 /' + k); }
      case 0xfe: case 0xff: {
        const sz = op === 0xfe ? 1 : osz, m = modrm(0), k = m.reg & 7;
        if (k === 0 || k === 1) { const cf = CF, r = alu(k === 0 ? 0 : 5, m.get(sz), 1n, sz); CF = cf; m.set(sz, r); return next(); }
        throw new Error('FF /' + k); }
      case 0x0f: {
        const o2 = MEM[p++];
        if (o2 >= 0x80 && o2 <= 0x8f) { const d = Number(i32()); if (cc(o2 & 15)) p += d; return next(); }
        if (o2 === 0xb6) { const m = modrm(0); setReg(m.reg, osz, m.get(1)); return next(); }
        if (o2 === 0x31) { const t = BigInt(Math.floor(performance.now() * 1e6)) ^ 0x5bd1e995n; R[0] = t & 0xffffffffn; R[2] = (t >> 32n) & 0xffffffffn; return next(); }
        if (o2 === 0x05) { next(); R[1] = 0n; R[11] = 0n; R[0] = BigInt.asUintN(64, BigInt(syscall(Number(R[0]), R[7], R[6], R[2]))); return; }
        throw new Error('0F ' + o2.toString(16)); }
      default: throw new Error('opcode ' + op.toString(16) + ' at ' + rip.toString(16));
    }
  }
  function syscall(nr, a1, a2, a3) {
    switch (nr) {
      case 0: return host.read(Number(a2), Number(a3), MEM);                               // read
      case 1: host.write(MEM.subarray(Number(a2), Number(a2) + Number(a3))); return Number(a3);  // write
      case 16: return host.ioctl ? host.ioctl(Number(a2), Number(a3), MEM) : 0;            // ioctl
      case 35: { const ns = Number(rd(Number(a1) + 8, 8)); sleepMs = ns / 1e6; state = 'sleep'; return 0; }  // nanosleep
      case 60: state = 'exit'; return 0;                                                   // exit
      default: return -38;                                                                 // ENOSYS
    }
  }
  return {
    // run until the program sleeps (end of a frame) or exits
    run(max = 5e6) { state = 'run'; for (let n = 0; state === 'run' && n < max; n++) step(); return state === 'sleep' ? { sleep: sleepMs } : state === 'exit' ? { exit: true } : { slow: true }; },
  };
}

/* Toenail Clipper, the real native x86-64 binary (asm/toeclip.asm), running in the page.
   The binary is embedded as-is and executed by a small x86-64 emulator (asm/x86emu.mjs); the page only supplies a terminal. */
export function createAsmClip(env) {
  const { onExit } = env;
  const ELF_B64 = 'f0VMRgIBAQAAAAAAAAAAAAIAPgABAAAAnBRAAAAAAABAAAAAAAAAACgjAAAAAAAAAAAAAEAAOAADAEAABQAEAAEAAAAEAAAAAAAAAAAAAAAAAEAAAAAAAAAAQAAAAAAA6AAAAAAAAADoAAAAAAAAAAAQAAAAAAAAAQAAAAUAAAAAEAAAAAAAAAAQQAAAAAAAABBAAAAAAAC5BQAAAAAAALkFAAAAAAAAABAAAAAAAAABAAAABgAAAAAgAAAAAAAAACBAAAAAAAAAIEAAAAAAAAUDAAAAAAAAmBMAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAbW0gAG1syShtbPzI1bAAbWz8yNWgbWzBtCgAbW0sNCgAgICAgICB8ICAgICAgICAgICAgICAgICAgfCAgICAgIAAgICAgICB8ICAgIC4tLS0tLS0tLS4gICAgfCAgICAgIAAgICAgICB8ICAgIHwjIyMjIyMjI3wgICAgfCAgICAgIAAgICAgICAgXF9fX3wjIyMjIyMjI3xfX18vICAgICAgIAAgICAgICAgICAgIFsjIyMjIyMjI10gICAgICAgICAgIAAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAAgIDw8PT09PT0oTyk9PT09PT09PT09PT0oTyk9Pj4gIAA9PVtCSU5dPT09PT09PT09PT09PT09PT09PT09PT0NCgAgICAoLS4tKSB6WgAgICAoPi48KSBHUlIhAFRPRU5BSUwgQ0xJUFBFUiAgIHNwYWNlL2VudGVyID0gU05BUCAgIHEgPSBxdWl0AFNjb3JlIAAgICBUb2UgACAgIEZpbmdlcnMgACAgIERvZyBwYXRpZW5jZSAAU25hcCBqdXN0IHBhc3QgdGhlIHRvZS4gTm90IGluIGl0LgAgAE9VQ0ghIFlvdSBjdXQgdGhlIHF1aWNrLgBXaGlmZi4gTm90aGluZyB0aGVyZSB0byBjdXQuAFNuaXAhAENsb3NlIHNoYXZlIQBQRVJGRUNUISBUb2UgZG9uZS4gTmV4dCB0b2UuLi4AICBUaGUgY2xpcHBpbmcgbGFuZHMgaW4gdGhlIGJpbiEgKzUAICBUaGUgY2xpcHBpbmcgaGl0cyB0aGUgZmxvb3IuACAgQSBjbGlwcGluZyBoaXQgdGhlIGRvZy4gR3JyLgBPdXQgb2YgZmluZ2Vycy4gR0FNRSBPVkVSLiBTcGFjZSA9IGFnYWluLCBxID0gcXVpdABUaGUgZG9nIHdva2UgdXAuIEdBTUUgT1ZFUi4gU3BhY2UgPSBhZ2FpbiwgcSA9IHF1aXQAAAAAAAAAAAAAP6sBAAAAAAAuc2hzdHJ0YWIALnRleHQALmRhdGEALmJzcwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAsAAAABAAAABgAAAAAAAAAAEEAAAAAAAAAQAAAAAAAAuQUAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAARAAAAAQAAAAMAAAAAAAAAACBAAAAAAAAAIAAAAAAAAAUDAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAFwAAAAgAAAADAAAAAAAAAAgjQAAAAAAABSMAAAAAAACQEAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAEAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAUjAAAAAAAAHAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAA=';
  let root, pre, emu = null, running = false, timer = 0, built = false, keys = [], rows = [], cx = 0, cy = 0;
  const ROWS = 24, COLS = 56;

  /* a tiny terminal: enough ANSI for what the program prints */
  function tclear() { rows = Array.from({ length: ROWS }, () => Array(COLS).fill(' ')); cx = 0; cy = 0; }
  function tput(bytes) {
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i];
      if (c === 27 && bytes[i + 1] === 91) {
        let j = i + 2, par = ''; while (j < bytes.length && ((bytes[j] >= 48 && bytes[j] <= 63))) par += String.fromCharCode(bytes[j++]);
        const f = String.fromCharCode(bytes[j]); i = j;
        if (f === 'H') { cx = 0; cy = 0; } else if (f === 'J') tclear(); else if (f === 'K') { for (let x = cx; x < COLS; x++) rows[cy][x] = ' '; }
      } else if (c === 13) cx = 0;
      else if (c === 10) { cy++; if (cy >= ROWS) { rows.shift(); rows.push(Array(COLS).fill(' ')); cy = ROWS - 1; } }
      else if (c >= 32 && cx < COLS) rows[cy][cx++] = String.fromCharCode(c);
    }
    pre.textContent = rows.map(r => r.join('').trimEnd()).join('\n');
  }

  function build() {
    root = document.createElement('div'); root.id = 'asmclip'; root.hidden = true;
    root.innerHTML = `<div class="acTop"><button class="btn ghost sm" id="acBack">◀ Menu</button><div class="acTitle"><b>Toenail Clipper</b><small>raw x86-64 assembly, running as a real binary</small></div><span></span></div>
      <pre id="acPre" aria-live="off"></pre>
      <button id="acSnap" class="acSnap">✂ SNAP</button>
      <div class="acFoot">Tap SNAP, or press Space / Enter. R restarts after game over.</div>`;
    document.body.appendChild(root); pre = root.querySelector('#acPre');
    root.querySelector('#acBack').onclick = () => { stop(); onExit(); };
    const snap = e => { e.preventDefault(); keys.push(32); if (window.RYO) RYO.sfx('snip'); };
    root.querySelector('#acSnap').addEventListener('pointerdown', snap);
    pre.addEventListener('pointerdown', snap);
    window.addEventListener('keydown', e => { if (!running) return; if (e.code === 'Space' || e.key === 'Enter' || e.key.toLowerCase() === 'r') { e.preventDefault(); keys.push(32); } });
  }
  function boot() {
    const elf = Uint8Array.from(atob(ELF_B64), c => c.charCodeAt(0));
    tclear(); keys = [];
    emu = createX86Emu(elf, {
      read(a, n, M) { if (keys.length) { M[a] = keys.shift(); return 1; } return 0; },
      write(b) { tput(b); },
      ioctl() { return 0; },
    });
  }
  function frame() {
    if (!running) return;
    let r; try { r = emu.run(); } catch (e) { pre.textContent = 'The emulator hit something unexpected: ' + e.message; running = false; return; }
    if (r.exit) { boot(); } // the program quit (it only does that on Q, which this page never sends) so start over
    timer = setTimeout(frame, r.sleep ? r.sleep : 28);
  }
  function open() {
    if (!built) { build(); built = true; }
    root.hidden = false; document.body.classList.add('acOn'); running = true; boot(); clearTimeout(timer); frame();
  }
  function stop() { running = false; clearTimeout(timer); if (root) root.hidden = true; document.body.classList.remove('acOn'); }
  return { open, stop };
}
