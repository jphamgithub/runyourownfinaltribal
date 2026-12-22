/* Chess Coach: play a game and learn from it as you go. Self-contained: own rules, own engine, own DOM, own storage key.
   There is no separate training mode. Every move you play is graded, every suggestion comes with reasons and follow-up ideas,
   and the app remembers which kinds of slips you repeat so the coaching notes can target them. */
export function createChess({ onExit } = {}) {
  const KEY = 'ryoft-chess-v1';
  const FILES = 'abcdefgh', PN = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'], PL = 'PNBRQK';
  const VAL = [0, 100, 320, 330, 500, 900, 20000], MATE = 100000;
  const KN = [-33, -31, -18, -14, 14, 18, 31, 33], BD = [-17, -15, 15, 17], RD = [-16, -1, 1, 16], KD = [-17, -16, -15, -1, 1, 15, 16, 17];
  const sqn = s => FILES[s & 7] + ((s >> 4) + 1);
  const on = x => x >= 0 && x < 128 && !(x & 0x88);
  const CRM = new Int8Array(128).fill(15); CRM[4] = 15 & ~3; CRM[0] = 15 & ~2; CRM[7] = 15 & ~1; CRM[116] = 15 & ~12; CRM[112] = 15 & ~8; CRM[119] = 15 & ~4;

  /* ====================== rules ====================== */
  const newPos = () => ({ b: new Int8Array(128), side: 1, cast: 15, ep: -1, half: 0, full: 1, ks: [4, 116], st: [] });
  function setFen(fen) {
    const p = newPos(), [bd, sd, ca, ep, hf, fm] = fen.split(' '); let r = 7, f = 0;
    for (const c of bd) {
      if (c === '/') { r--; f = 0; } else if (c >= '1' && c <= '8') f += +c;
      else { const t = PL.indexOf(c.toUpperCase()) + 1, s = c === c.toUpperCase() ? 1 : -1; p.b[r * 16 + f] = s * t; if (t === 6) p.ks[s === 1 ? 0 : 1] = r * 16 + f; f++; }
    }
    p.side = sd === 'w' ? 1 : -1; p.cast = (ca.includes('K') ? 1 : 0) | (ca.includes('Q') ? 2 : 0) | (ca.includes('k') ? 4 : 0) | (ca.includes('q') ? 8 : 0);
    p.ep = ep && ep !== '-' ? (+ep[1] - 1) * 16 + FILES.indexOf(ep[0]) : -1; p.half = +hf || 0; p.full = +fm || 1; return p;
  }
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  function attacked(p, sq, by) {
    const b = p.b;
    if (by === 1) { let x = sq - 15; if (on(x) && b[x] === 1) return true; x = sq - 17; if (on(x) && b[x] === 1) return true; }
    else { let x = sq + 15; if (on(x) && b[x] === -1) return true; x = sq + 17; if (on(x) && b[x] === -1) return true; }
    for (const d of KN) { const x = sq + d; if (on(x) && b[x] === by * 2) return true; }
    for (const d of KD) { const x = sq + d; if (on(x) && b[x] === by * 6) return true; }
    for (const d of BD) { let x = sq + d; while (on(x)) { const v = b[x]; if (v) { if (v === by * 3 || v === by * 5) return true; break; } x += d; } }
    for (const d of RD) { let x = sq + d; while (on(x)) { const v = b[x]; if (v) { if (v === by * 4 || v === by * 5) return true; break; } x += d; } }
    return false;
  }
  const inCheck = p => attacked(p, p.ks[p.side === 1 ? 0 : 1], -p.side);
  const illegal = p => attacked(p, p.ks[p.side === 1 ? 1 : 0], p.side);   // after make: did the mover leave their own king attacked?
  function gen(p, caps) {
    const b = p.b, s = p.side, out = [];
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const pc = b[sq]; if (!pc || pc * s < 0) continue; const t = Math.abs(pc);
      if (t === 1) {
        const d = s === 1 ? 16 : -16, r = sq >> 4, start = s === 1 ? 1 : 6, last = s === 1 ? 6 : 1, to = sq + d;
        if (!b[to]) {
          if (r === last) { if (caps) out.push(sq | to << 7 | 5 << 14); else for (const pr of [5, 4, 3, 2]) out.push(sq | to << 7 | pr << 14); }
          else if (!caps) { out.push(sq | to << 7); if (r === start && !b[to + d]) out.push(sq | (to + d) << 7 | 4 << 17); }
        }
        for (const dx of [d - 1, d + 1]) {
          const x = sq + dx; if (x & 0x88) continue;
          if (b[x] * s < 0) { if (r === last) { for (const pr of caps ? [5] : [5, 4, 3, 2]) out.push(sq | x << 7 | pr << 14); } else out.push(sq | x << 7); }
          else if (x === p.ep) out.push(sq | x << 7 | 1 << 17);
        }
      } else if (t === 2 || t === 6) {
        for (const d of t === 2 ? KN : KD) { const x = sq + d; if (!on(x)) continue; const v = b[x]; if (v * s > 0) continue; if (caps && !v) continue; out.push(sq | x << 7); }
        if (t === 6 && !caps) {
          if (s === 1 && sq === 4) {
            if ((p.cast & 1) && !b[5] && !b[6] && b[7] === 4 && !attacked(p, 4, -1) && !attacked(p, 5, -1)) out.push(4 | 6 << 7 | 2 << 17);
            if ((p.cast & 2) && !b[3] && !b[2] && !b[1] && b[0] === 4 && !attacked(p, 4, -1) && !attacked(p, 3, -1)) out.push(4 | 2 << 7 | 3 << 17);
          } else if (s === -1 && sq === 116) {
            if ((p.cast & 4) && !b[117] && !b[118] && b[119] === -4 && !attacked(p, 116, 1) && !attacked(p, 117, 1)) out.push(116 | 118 << 7 | 2 << 17);
            if ((p.cast & 8) && !b[115] && !b[114] && !b[113] && b[112] === -4 && !attacked(p, 116, 1) && !attacked(p, 115, 1)) out.push(116 | 114 << 7 | 3 << 17);
          }
        }
      } else {
        const dirs = t === 3 ? BD : t === 4 ? RD : KD;
        for (const d of dirs) { let x = sq + d; while (on(x)) { const v = b[x]; if (v) { if (v * s < 0) out.push(sq | x << 7); break; } if (!caps) out.push(sq | x << 7); x += d; } }
      }
    }
    return out;
  }
  function make(p, m) {
    const b = p.b, f = m & 127, t = (m >> 7) & 127, pr = (m >> 14) & 7, fl = m >> 17, pc = b[f], s = p.side;
    let cap = b[t], cs = t;
    if (fl === 1) { cs = t - (s === 1 ? 16 : -16); cap = b[cs]; b[cs] = 0; }
    p.st.push([m, cap, cs, p.cast, p.ep, p.half]);
    b[t] = pr ? s * pr : pc; b[f] = 0;
    if (fl === 2) { b[f + 1] = b[f + 3]; b[f + 3] = 0; } else if (fl === 3) { b[f - 1] = b[f - 4]; b[f - 4] = 0; }
    if (pc === s * 6) p.ks[s === 1 ? 0 : 1] = t;
    p.cast &= CRM[f] & CRM[t]; p.ep = fl === 4 ? (f + t) >> 1 : -1;
    p.half = (pc === s || cap) ? 0 : p.half + 1; if (s === -1) p.full++; p.side = -s;
  }
  function unmake(p) {
    const [m, cap, cs, cast, ep, half] = p.st.pop(), b = p.b, f = m & 127, t = (m >> 7) & 127, pr = (m >> 14) & 7, fl = m >> 17;
    p.side = -p.side; const s = p.side; if (s === -1) p.full--;
    let pc = b[t]; if (pr) pc = s;
    b[f] = pc; b[t] = 0; if (fl === 1) b[cs] = cap; else b[t] = cap;
    if (fl === 2) { b[f + 3] = b[f + 1]; b[f + 1] = 0; } else if (fl === 3) { b[f - 4] = b[f - 1]; b[f - 1] = 0; }
    if (pc === s * 6) p.ks[s === 1 ? 0 : 1] = f;
    p.cast = cast; p.ep = ep; p.half = half;
  }
  function legal(p) { const out = []; for (const m of gen(p, false)) { make(p, m); if (!illegal(p)) out.push(m); unmake(p); } return out; }
  const mfrom = m => m & 127, mto = m => (m >> 7) & 127, mpro = m => (m >> 14) & 7;
  function san(p, m) {
    const b = p.b, f = mfrom(m), t = mto(m), pr = mpro(m), fl = m >> 17, pc = Math.abs(b[f]); let s;
    if (fl === 2) s = 'O-O'; else if (fl === 3) s = 'O-O-O';
    else {
      const cap = b[t] || fl === 1;
      if (pc === 1) { s = (cap ? FILES[f & 7] + 'x' : '') + sqn(t) + (pr ? '=' + PL[pr - 1] : ''); }
      else {
        let dis = ''; const others = legal(p).filter(x => x !== m && mto(x) === t && Math.abs(b[mfrom(x)]) === pc);
        if (others.length) { if (!others.some(x => (mfrom(x) & 7) === (f & 7))) dis = FILES[f & 7]; else if (!others.some(x => (mfrom(x) >> 4) === (f >> 4))) dis = String((f >> 4) + 1); else dis = sqn(f); }
        s = PL[pc - 1] + dis + (cap ? 'x' : '') + sqn(t);
      }
    }
    make(p, m); const ck = inCheck(p); if (ck) s += legal(p).length ? '+' : '#'; unmake(p); return s;
  }
  function sanWords(sn) {
    if (/^O-O-O/.test(sn)) return 'Castle queenside' + (sn.endsWith('#') ? ', checkmate' : sn.endsWith('+') ? ', check' : '');
    if (/^O-O/.test(sn)) return 'Castle kingside' + (sn.endsWith('#') ? ', checkmate' : sn.endsWith('+') ? ', check' : '');
    let t = sn, suf = ''; if (t.endsWith('#')) { suf = ', checkmate'; t = t.slice(0, -1); } else if (t.endsWith('+')) { suf = ', check'; t = t.slice(0, -1); }
    let pro = ''; const pm = t.match(/=([QRBN])$/); if (pm) { pro = ', promoting to a ' + PN[PL.indexOf(pm[1]) + 1]; t = t.slice(0, -2); }
    const isCap = t.includes('x'); t = t.replace('x', ''); let piece = 'pawn'; if ('NBRQK'.includes(t[0])) { piece = PN[PL.indexOf(t[0]) + 1]; t = t.slice(1); }
    const dest = t.slice(-2), dis = t.slice(0, -2), name = piece[0].toUpperCase() + piece.slice(1);
    return name + (dis ? (piece === 'pawn' ? ` from the ${dis}-file` : ` from ${dis}`) : '') + (isCap ? ' takes on ' : ' to ') + dest + pro + suf;
  }
  const uci = m => sqn(mfrom(m)) + sqn(mto(m)) + (mpro(m) ? PL[mpro(m) - 1].toLowerCase() : '');
  const posKey = p => { let k = ''; for (let i = 0; i < 128; i++) { if (i & 0x88) { i += 7; continue; } k += p.b[i] ? String.fromCharCode(80 + p.b[i]) : '.'; } return k + p.side + p.cast + p.ep; };
  const material = p => { let v = 0; for (let i = 0; i < 128; i++) { if (i & 0x88) { i += 7; continue; } const x = p.b[i]; if (x && Math.abs(x) !== 6) v += Math.sign(x) * VAL[Math.abs(x)]; } return v; };
  function insufficient(p) {
    let minors = 0; for (let i = 0; i < 128; i++) { if (i & 0x88) { i += 7; continue; } const t = Math.abs(p.b[i]); if (t === 1 || t === 4 || t === 5) return false; if (t === 2 || t === 3) minors++; }
    return minors <= 1;
  }

  /* ====================== evaluation and search ====================== */
  const PST = {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    3: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    4: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    5: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    6: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  };
  const KEG = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
  const pstIdx = (sq, s) => s === 1 ? (7 - (sq >> 4)) * 8 + (sq & 7) : (sq >> 4) * 8 + (sq & 7);
  function evalPos(p) {
    const b = p.b; let sc = 0, np = 0, wb = 0, bb = 0; const pf = [new Int8Array(8), new Int8Array(8)], rooks = [];
    for (let i = 0; i < 128; i++) { if (i & 0x88) { i += 7; continue; } const x = b[i]; if (!x) continue; const t = Math.abs(x); if (t > 1 && t < 6) np += VAL[t]; if (t === 1) pf[x > 0 ? 0 : 1][i & 7]++; if (t === 4) rooks.push(i); if (t === 3) { if (x > 0) wb++; else bb++; } }
    const end = np <= 2600;
    for (let i = 0; i < 128; i++) {
      if (i & 0x88) { i += 7; continue; } const x = b[i]; if (!x) continue; const s = x > 0 ? 1 : -1, t = Math.abs(x);
      sc += s * (t === 6 ? 0 : VAL[t]);
      sc += s * (t === 6 && end ? KEG[pstIdx(i, s)] : PST[t][pstIdx(i, s)]);
      if (t === 1) { const f = i & 7, own = pf[s === 1 ? 0 : 1], en = pf[s === 1 ? 1 : 0]; if (own[f] > 1) sc -= s * 8; if (!(f > 0 && own[f - 1]) && !(f < 7 && own[f + 1])) sc -= s * 10; if (!en[f] && !(f > 0 && en[f - 1]) && !(f < 7 && en[f + 1])) { const rr = s === 1 ? i >> 4 : 7 - (i >> 4); sc += s * rr * rr * 2; } }
    }
    for (const r of rooks) { const s = b[r] > 0 ? 1 : -1, f = r & 7; if (!pf[s === 1 ? 0 : 1][f]) sc += s * (pf[s === 1 ? 1 : 0][f] ? 8 : 15); }
    if (wb > 1) sc += 28; if (bb > 1) sc -= 28;
    return sc * p.side + 8;
  }
  const S = { nodes: 0, deadline: 0, abort: false }, pvT = Array.from({ length: 64 }, () => new Int32Array(64)), pvL = new Int32Array(64), killers = Array.from({ length: 64 }, () => [0, 0]);
  function order(p, ms, ply, hash) {
    const b = p.b, sc = ms.map(m => {
      if (m === hash) return 1e6; const t = mto(m), f = mfrom(m); let v = 0;
      if (b[t] || (m >> 17) === 1) v = 10000 + 10 * VAL[Math.abs(b[t]) || 1] - Math.abs(b[f]); else if (killers[ply] && (killers[ply][0] === m || killers[ply][1] === m)) v = 9000;
      if (mpro(m)) v += 8000 + mpro(m); return v;
    });
    const idx = ms.map((_, i) => i).sort((a, c) => sc[c] - sc[a]); return idx.map(i => ms[i]);
  }
  function qsearch(p, alpha, beta, ply) {
    S.nodes++; pvL[ply] = ply; if ((S.nodes & 2047) === 0 && Date.now() > S.deadline) S.abort = true; if (S.abort || ply > 60) return 0;
    const stand = evalPos(p); if (stand >= beta) return stand; if (stand > alpha) alpha = stand;
    for (const m of order(p, gen(p, true), ply, 0)) {
      make(p, m); if (illegal(p)) { unmake(p); continue; }
      const sc = -qsearch(p, -beta, -alpha, ply + 1); unmake(p); if (S.abort) return 0;
      if (sc >= beta) return sc; if (sc > alpha) { alpha = sc; pvT[ply][ply] = m; for (let i = ply + 1; i < pvL[ply + 1]; i++) pvT[ply][i] = pvT[ply + 1][i]; pvL[ply] = pvL[ply + 1]; }
    }
    return alpha;
  }
  function search(p, depth, alpha, beta, ply) {
    S.nodes++; pvL[ply] = ply; if ((S.nodes & 2047) === 0 && Date.now() > S.deadline) S.abort = true; if (S.abort) return 0;
    if (p.half >= 100) return 0;
    const chk = inCheck(p); if (chk && ply < 40) depth++;
    if (depth <= 0) return qsearch(p, alpha, beta, ply);
    let n = 0;
    for (const m of order(p, gen(p, false), ply, 0)) {
      make(p, m); if (illegal(p)) { unmake(p); continue; } n++;
      const sc = -search(p, depth - 1, -beta, -alpha, ply + 1); unmake(p); if (S.abort) return 0;
      if (sc >= beta) { if (!p.b[mto(m)]) { killers[ply][1] = killers[ply][0]; killers[ply][0] = m; } return sc; }
      if (sc > alpha) { alpha = sc; pvT[ply][ply] = m; for (let i = ply + 1; i < pvL[ply + 1]; i++) pvT[ply][i] = pvT[ply + 1][i]; pvL[ply] = pvL[ply + 1]; }
    }
    if (!n) return chk ? -MATE + ply : 0;
    return alpha;
  }
  /* Scores every legal move by iterative deepening. Moves far below the best are cut off early (their score is then an upper bound). */
  function analyze(p, maxDepth, ms) {
    const root = legal(p); if (!root.length) return [];
    S.deadline = Date.now() + ms; S.abort = false; S.nodes = 0; for (const k of killers) { k[0] = k[1] = 0; }
    let res = root.map(m => ({ m, score: 0, pv: [m], bound: false })), ord = order(p, root, 0, 0);
    for (let d = 1; d <= maxDepth; d++) {
      const cur = []; let best = -Infinity;
      for (const m of ord) {
        make(p, m); const alpha = best === -Infinity ? -MATE - 1 : best - 350;
        let sc = -search(p, d - 1, -MATE - 1, -alpha, 1), pv = [m]; for (let i = 1; i < pvL[1]; i++) pv.push(pvT[1][i]);
        unmake(p); if (S.abort) break;
        const bound = sc <= alpha && best !== -Infinity; if (bound) { sc = alpha; pv = [m]; }
        cur.push({ m, score: sc, pv, bound }); if (!bound && sc > best) best = sc;
      }
      if (S.abort) break; cur.sort((a, c) => c.score - a.score); res = cur; ord = cur.map(x => x.m);
      if (cur[0].score > MATE - 100) break;
    }
    return res.sort((a, c) => c.score - a.score);
  }

  /* ====================== understanding a position (the "why") ====================== */
  function attackers(p, sq, side) {
    const b = p.b, out = [];
    for (const dx of side === 1 ? [-15, -17] : [15, 17]) { const x = sq + dx; if (on(x) && b[x] === side) out.push({ v: 100, sq: x, t: 1 }); }
    for (const d of KN) { const x = sq + d; if (on(x) && b[x] === side * 2) out.push({ v: 320, sq: x, t: 2 }); }
    for (const d of KD) { const x = sq + d; if (on(x) && b[x] === side * 6) out.push({ v: 20000, sq: x, t: 6 }); }
    for (const d of BD) { let x = sq + d; while (on(x)) { const v = b[x]; if (v) { if (v === side * 3 || v === side * 5) out.push({ v: VAL[Math.abs(v)], sq: x, t: Math.abs(v) }); break; } x += d; } }
    for (const d of RD) { let x = sq + d; while (on(x)) { const v = b[x]; if (v) { if (v === side * 4 || v === side * 5) out.push({ v: VAL[Math.abs(v)], sq: x, t: Math.abs(v) }); break; } x += d; } }
    return out.sort((a, c) => a.v - c.v);
  }
  function swap(tv, a, d) {
    const g = [tv]; let onSq = a[0], ai = 1, di = 0, turn = 0;
    for (;;) { if (turn === 0) { if (di >= d.length) break; g.push(onSq - g[g.length - 1]); onSq = d[di++]; turn = 1; } else { if (ai >= a.length) break; g.push(onSq - g[g.length - 1]); onSq = a[ai++]; turn = 0; } }
    for (let i = g.length - 1; i > 0; i--) g[i - 1] = -Math.max(-g[i - 1], g[i]);
    return g[0];
  }
  /* Pieces of `side` that the other side could win by capturing. */
  function threatened(p, side) {
    const out = [], b = p.b;
    for (let i = 0; i < 128; i++) {
      if (i & 0x88) { i += 7; continue; } const x = b[i]; if (!x || x * side < 0) continue; const t = Math.abs(x); if (t === 6) continue;
      const at = attackers(p, i, -side); if (!at.length) continue; const df = attackers(p, i, side);
      const gain = swap(VAL[t], at.map(z => z.v), df.map(z => z.v));
      if (gain > 0) out.push({ sq: i, t, gain, by: at[0], defended: df.length > 0 });
    }
    return out;
  }
  function attacksFrom(p, sq) {
    const b = p.b, x0 = b[sq], s = x0 > 0 ? 1 : -1, t = Math.abs(x0), out = [];
    if (t === 1) { for (const dx of s === 1 ? [15, 17] : [-15, -17]) if (on(sq + dx)) out.push(sq + dx); }
    else if (t === 2 || t === 6) { for (const d of t === 2 ? KN : KD) if (on(sq + d)) out.push(sq + d); }
    else for (const d of t === 3 ? BD : t === 4 ? RD : KD) { let x = sq + d; while (on(x)) { out.push(x); if (b[x]) break; x += d; } }
    return out;
  }
  const relRank = (sq, s) => s === 1 ? sq >> 4 : 7 - (sq >> 4);
  function passed(p, sq, s) {
    const f = sq & 7, r = sq >> 4;
    for (let x = 0; x < 128; x++) { if (x & 0x88) { x += 7; continue; } if (p.b[x] === -s && Math.abs((x & 7) - f) <= 1 && (s === 1 ? (x >> 4) > r : (x >> 4) < r)) return false; }
    return true;
  }
  function pawnsOnFile(p, f, s) { let n = 0; for (let r = 0; r < 8; r++) if (p.b[r * 16 + f] === s) n++; return n; }
    const topLine = (p, pv, n) => { const out = []; let k = 0; try { for (const m of pv.slice(0, n)) { out.push(san(p, m)); make(p, m); k++; } } finally { while (k--) unmake(p); } return out; };

  const withNull = (p, fn) => { const s0 = p.side, e0 = p.ep; p.side = -s0; p.ep = -1; try { return fn(); } finally { p.side = s0; p.ep = e0; } };
  const CTR = [51, 52, 67, 68];
  /* describe(): why is move m good, and what does it cost? Works on the position BEFORE the move.
     With idea=true it also explains what a quiet move sets up: lines it opens, castling it prepares, the next move it makes possible, and the enemy idea it takes away. */
  function describe(p, m, info, idea) {
    const us = p.side, them = -us, b = p.b, f = mfrom(m), t = mto(m), pr = mpro(m), fl = m >> 17, pc = Math.abs(b[f]);
    const capP = fl === 1 ? 1 : Math.abs(b[t]), good = [], bad = [], full = p.full;
    const add = (arr, k, w, label, txt) => arr.push({ k, w, label, txt });
    const T0us = threatened(p, us), T0them = threatened(p, them), chk0 = inCheck(p), adv = material(p) * us;
    const sanM = san(p, m), mob0 = pc > 1 && pc < 6 ? attacksFrom(p, f).length : 0, backRank = us === 1 ? 0 : 7;
    const fromBack = (f >> 4) === backRank;
    let sl0 = [], legalBefore = null, castle0 = false, ctrl0 = null, o0 = null, o0san = '', o0d = null;
    if (idea) {
      for (let i = 0; i < 128; i++) { if (i & 0x88) { i += 7; continue; } const x = b[i]; if (x * us > 0 && i !== f && Math.abs(x) >= 3 && Math.abs(x) <= 5) sl0.push({ sq: i, t: Math.abs(x), set: new Set(attacksFrom(p, i)) }); }
      legalBefore = new Set(legal(p)); castle0 = gen(p, false).some(z => (z >> 17) === 2 || (z >> 17) === 3); ctrl0 = CTR.map(q => attackers(p, q, us).length);
      try { withNull(p, () => { const oa = analyze(p, 2, 150); if (oa.length) { o0 = oa[0]; o0san = san(p, o0.m); o0d = describe(p, o0.m, o0, false); } }); } catch (e) { o0 = null; }
    }
    make(p, m);
    try {
      const T1us = threatened(p, us), T1them = threatened(p, them), gives = inCheck(p), mated = gives && legal(p).length === 0;
      const pt = Math.abs(b[t]), has = (arr, sq) => arr.find(z => z.sq === sq);
      if (mated) add(good, 'mate', 100, 'Checkmate', 'This is checkmate. The king is attacked and has no escape, block or capture.');
      else if (info && info.score > MATE - 200) add(good, 'mate', 98, 'Forced mate', `The engine finds a forced checkmate in ${Math.ceil((MATE - info.score) / 2)}. Follow the line shown and the opponent cannot stop it.`);
      else if (info && info.score < -MATE + 200) add(bad, 'mate', 98, 'Allows mate', 'After this the opponent has a forced checkmate. Always ask "what can they do with check or a capture?" before you move.');
      if (pr) add(good, 'promo', 95, 'Promotion', `The pawn promotes to a ${PN[pr]}${pr === 5 ? ', the strongest piece on the board' : ''}.`);
      if (chk0) add(good, 'escape', 70, 'Gets out of check', pc === 6 ? 'You were in check, and this moves the king to a safe square.' : capP ? 'You were in check, and this captures the attacker.' : 'You were in check, and this blocks the attack.');
      if (capP) {
        const tt = has(T1us, t), vic = PN[capP];
        if (!tt) add(good, 'win', capP === 1 && VAL[pc] > 100 ? 55 : 85, 'Wins material', `Takes the ${vic}${b[t] ? '' : ''} and the capturing ${PN[pt]} cannot be taken back, so you simply win ${capP === 1 ? 'a pawn' : 'a ' + vic}.`);
        else if (VAL[capP] - tt.gain >= 60) add(good, 'win', 70, 'Wins material', `Takes the ${vic}. Even if they recapture, you finish ahead on material.`);
        else if (Math.abs(VAL[capP] - VAL[pc]) <= 30) { add(good, 'trade', 40 + (adv >= 200 ? 15 : 0), 'Trade', adv >= 200 ? `An even trade of ${PN[pc]} for ${vic}. When you are ahead, every trade makes your extra material count for more.` : `An even trade of ${PN[pc]} for ${vic}. It removes a piece that was bothering you and simplifies the position.`); }
        else if (VAL[capP] < VAL[pc]) add(bad, 'trade', 60, 'Bad trade', `Takes a ${vic} with your ${PN[pc]}, but your ${PN[pc]} can be recaptured. You give up more than you get.`);
      }
      if (gives && !mated) add(good, 'check', 45, 'Check', 'Gives check. The opponent must answer it, so you keep the initiative.');
      // threats the moved piece makes (forks)
      const tgt = []; if (pt) for (const sq of attacksFrom(p, t)) { const v = b[sq]; if (!v || v * us > 0) continue; const tp = Math.abs(v); if (tp === 6) tgt.push({ sq, tp }); else if (has(T1them, sq)) tgt.push({ sq, tp }); }
      if (tgt.length >= 2 && !has(T1us, t) || tgt.length >= 2 && info && info.score > 150) add(good, 'fork', 92, 'Fork', `Fork! The ${PN[pt]} on ${sqn(t)} attacks the ${PN[tgt[0].tp]} on ${sqn(tgt[0].sq)} and the ${PN[tgt[1].tp]} on ${sqn(tgt[1].sq)} at the same time. They can only deal with one.`);
      // pins and skewers along the moved slider's lines
      if (pt >= 3 && pt <= 5) {
        for (const d of pt === 3 ? BD : pt === 4 ? RD : KD) {
          let x = t + d, A = 0, As = 0; while (on(x)) { const v = b[x]; if (v) { if (v * us > 0) break; if (!A) { A = Math.abs(v); As = x; } else { const B = Math.abs(v); if (A === 6) add(good, 'skewer', B >= 3 ? 70 : 40, 'Skewer', `The ${PN[pt]} checks the king along a line, and when the king steps aside it attacks the ${PN[B]} on ${sqn(x)} behind it.`); else if (B === 6) add(good, 'pin', 72, 'Pin', `The ${PN[A]} on ${sqn(As)} is pinned to the king by your ${PN[pt]}. It cannot move without exposing the king.`); else if (A > 1 && VAL[B] > VAL[A] + 20) add(good, 'pin', 55, 'Pin', `The ${PN[A]} on ${sqn(As)} is pinned against the more valuable ${PN[B]} on ${sqn(x)}. Moving it would cost them material.`); else if (VAL[A] > VAL[B] + 20 && attackers(p, x, them).length === 0) add(good, 'skewer', 60, 'Skewer', `The ${PN[A]} is attacked and, if it moves, the undefended ${PN[B]} on ${sqn(x)} behind it falls.`); break; } } x += d; }
        }
      }
      // new threats
      for (const th of T1them) { if (has(T0them, th.sq) || tgt.some(z => z.sq === th.sq) && tgt.length >= 2) continue; add(good, 'threat', th.gain >= 300 ? 66 : 54, 'Threat', `Now threatens to win the ${PN[th.t]} on ${sqn(th.sq)}, ${th.defended ? `because it is attacked by a cheaper piece (a ${PN[th.by.t]})` : 'because nothing is defending it'}.`); }
      // safety of our own pieces
      for (const th of T0us) {
        if (th.sq === f) { if (!has(T1us, t)) add(good, 'save', 80, 'Saves a piece', `Your ${PN[th.t]} on ${sqn(f)} was in danger (attacked by a ${PN[th.by.t]}${th.defended ? '' : ' and not defended'}). This moves it to safety.`); }
        else if (!has(T1us, th.sq)) { const how = t === th.by.sq ? `captures the ${PN[th.by.t]} that was attacking it` : attacksFrom(p, t).includes(th.sq) ? `the ${PN[pt]} now protects it` : 'it is no longer losing material'; add(good, 'save', 78, 'Saves a piece', `Your ${PN[th.t]} on ${sqn(th.sq)} was under attack${th.defended ? '' : ' and undefended'}. After this move ${how}.`); }
      }
      for (const th of T1us) {
        if (th.sq === t) add(bad, 'hang', 85, 'Hangs a piece', `Leaves your ${PN[th.t]} on ${sqn(t)} where the ${PN[th.by.t]} on ${sqn(th.by.sq)} can capture it${th.defended ? ' and come out ahead' : ' for free'}.`);
        else if (has(T0us, th.sq)) add(bad, 'hang', 82, 'Ignores a threat', `Does not deal with the attack on your ${PN[th.t]} on ${sqn(th.sq)}. They can still win it.`);
        else add(bad, 'hang', 75, 'Uncovers a weakness', `Moving this piece stops it guarding your ${PN[th.t]} on ${sqn(th.sq)}, which can now be taken.`);
      }
      // structure and plans
      if (fl === 2 || fl === 3) add(good, 'castle', full <= 15 ? 58 : 42, 'Castles', 'Castling puts the king behind its pawns and brings a rook toward the center in one move.');
      if ((pc === 2 || pc === 3) && fromBack && (t >> 4) !== backRank && full <= 14) add(good, 'develop', 46, 'Development', `Develops the ${PN[pc]} toward the center. Bringing every minor piece into play before attacking is the heart of the opening.`);
      if (pc === 5 && full <= 7 && (fromBack || (f >> 4) === (us === 1 ? 1 : 6)) && !capP) add(bad, 'develop', 32, 'Early queen', 'Bringing the queen out this early lets the opponent chase it with minor pieces while they develop for free.');
      if (pc === 1 && [51, 52, 67, 68].includes(t) && !capP) add(good, 'center', 44, 'Center', `Puts a pawn on ${sqn(t)}, a central square. Central pawns take space and give your pieces room.`);
      if (pc === 1 && passed(p, t, us) && relRank(t, us) >= 4) add(good, 'passed', 52 + 6 * (relRank(t, us) - 4), 'Passed pawn', `The pawn on ${sqn(t)} is a passed pawn: nothing can block it from the side, and it is ${7 - relRank(t, us)} step${7 - relRank(t, us) === 1 ? '' : 's'} from promoting.`);
      if (pc === 4 && pt === 4) {
        const f2 = t & 7, ownP = pawnsOnFile(p, f2, us), enP = pawnsOnFile(p, f2, them);
        if (!ownP && !enP) add(good, 'file', 46, 'Open file', `The rook takes the open ${FILES[f2]}-file where no pawns block it.`); else if (!ownP) add(good, 'file', 36, 'Half-open file', `The rook sits on the ${FILES[f2]}-file where you have no pawn, pressuring their ${enP ? 'pawn' : 'position'}.`);
        if (relRank(t, us) === 6) add(good, 'file', 50, 'Seventh rank', 'A rook on the seventh rank attacks pawns from behind and pins the enemy king to the back rank.');
      }
      if (pc === 2 && relRank(t, us) >= 4 && relRank(t, us) <= 6) {
        const supported = (us === 1 ? [-15, -17] : [15, 17]).some(d => on(t + d) && b[t + d] === us), f2 = t & 7; let canBeChased = false;
        for (let x = 0; x < 128; x++) { if (x & 0x88) { x += 7; continue; } if (b[x] === -us && Math.abs((x & 7) - f2) === 1 && (us === 1 ? (x >> 4) > (t >> 4) : (x >> 4) < (t >> 4))) canBeChased = true; }
        if (supported && !canBeChased) add(good, 'outpost', 52, 'Outpost', `A knight on ${sqn(t)} is supported by a pawn and can never be driven away by an enemy pawn. That makes it very strong.`);
      }
      if (pc === 1 && !capP) { const f2 = t & 7, own2 = pawnsOnFile(p, f2, us); if (own2 > 1) add(bad, 'structure', 26, 'Doubled pawns', 'Doubles your pawns on one file. Doubled pawns are harder to defend and cannot protect each other.'); }
      if (pc === 1 && capP && (t & 7) !== (f & 7) && pawnsOnFile(p, t & 7, us) > 1) add(bad, 'structure', 22, 'Doubled pawns', 'The capture doubles your pawns, a long-term structural cost.');
      const ksq = p.ks[us === 1 ? 0 : 1];
      if (pc === 1 && (f >> 4) === (us === 1 ? 1 : 6) && (f & 7) >= 5 && (ksq >> 4) === backRank && (ksq & 7) >= 5 && !capP) add(bad, 'king', 40, 'Weakens the king', 'Moving a pawn in front of your castled king removes cover. Keep f, g and h pawns home unless you have a concrete reason.');
      if (pc > 1 && pc < 6 && pt === pc) { const mob1 = attacksFrom(p, t).length; if (mob1 - mob0 >= 3 && !good.some(z => z.w >= 60)) add(good, 'activity', 30, 'Activity', `Activates the ${PN[pc]}: it now eyes ${mob1} squares instead of ${mob0}.`); }
      if (!good.length && !bad.length && pc !== 6) { const dv = (PST[pt] ? PST[pt][pstIdx(t, us)] - PST[pc][pstIdx(f, us)] : 0); if (dv >= 10) add(good, 'place', 22, 'Placement', `A quiet improving move: the ${PN[pc]} goes to a better square (more central and more active).`); }
      if (idea) {
        // lines the move opens for pieces that did not move
        let bestOpen = null;
        for (const z of sl0) { if (b[z.sq] * us <= 0 || Math.abs(b[z.sq]) !== z.t) continue; const now = attacksFrom(p, z.sq), gain = now.length - z.set.size; if (gain >= 3 && (!bestOpen || gain > bestOpen.gain)) bestOpen = { z, gain, now, news: now.filter(q => !z.set.has(q)) }; }
        if (bestOpen) { const z = bestOpen.z, tg = bestOpen.news.filter(q => b[q] * us < 0).slice(0, 2), key = bestOpen.news.filter(q => !b[q]).sort((a1, c1) => relRank(c1, us) - relRank(a1, us))[0];
          add(good, 'prep', 56, 'Opens a line', `Quietly opens the ${z.t === 3 ? 'diagonal' : z.t === 4 ? 'file' : 'lines'} for your ${PN[z.t]} on ${sqn(z.sq)}: it now sees ${bestOpen.now.length} squares instead of ${z.set.size}${tg.length ? ', including pressure on ' + tg.map(q => 'the ' + PN[Math.abs(b[q])] + ' on ' + sqn(q)).join(' and ') : key ? ', for example ' + sqn(key) : ''}. Pieces that see more squares create threats later.`); }
        // castling prepared
        const castle1 = withNull(p, () => gen(p, false).some(z => (z >> 17) === 2 || (z >> 17) === 3));
        if (!castle0 && castle1) add(good, 'prep', 58, 'Prepares castling', 'Clears the way to castle on your next move. A castled king is safe and the rook joins the game, so this small move quietly improves two things at once.');
        // central control
        const gainSq = CTR.filter((q, i) => attackers(p, q, us).length > ctrl0[i] && !(b[q] * us > 0 && Math.abs(b[q]) === 1));
        if (gainSq.length && !good.some(z => z.k === 'center')) add(good, 'prep', 38, 'Controls the center', `Adds pressure on ${gainSq.map(sqn).join(' and ')}. Controlling central squares means your pieces can go there and theirs cannot.`);
        // the next move this makes possible
        try {
          const na = withNull(p, () => analyze(p, 3, 260)); let shown = 0;
          for (const x of na.slice(0, 4)) { if (shown || x.bound || legalBefore.has(x.m)) continue; const d2 = withNull(p, () => describe(p, x.m, x, false)); const g2 = d2.good.find(z => z.w >= 50 && z.k !== 'prep'); if (g2) { add(good, 'prep', 62, 'Sets up the next move', `Next you threaten ${d2.san}, which was not possible before: ${g2.txt.charAt(0).toLowerCase() + g2.txt.slice(1)} If they ignore it, you get that.`); shown = 1; } }
        } catch (e) { /* skip */ }
        // an enemy idea this move removes
        try {
          if (o0 && o0d && o0d.good[0] && o0d.good[0].w >= 55) {
            const oa1 = analyze(p, 2, 150), e1 = oa1.find(z => z.m === o0.m);
            if (!e1 || e1.score <= o0.score - 80 || (oa1[0] && oa1[0].score <= o0.score - 80)) add(good, 'prep', 60, 'Takes away their idea', `If you did nothing they were ready to play ${o0san} (${o0d.good[0].txt.charAt(0).toLowerCase() + o0d.good[0].txt.slice(1)}). This move quietly stops that, so you never have to deal with it.`);
          }
        } catch (e) { /* skip */ }
      }
    } finally { unmake(p); }
    good.sort((a, c) => c.w - a.w); bad.sort((a, c) => c.w - a.w);
    return { san: sanM, good, bad };
  }
  const topTxt = (d, n = 2) => d.good.slice(0, n).map(z => z.txt);

  /* ====================== grading and coaching ====================== */
  const GR = [[15, 'Best', 'best'], [45, 'Good', 'good'], [110, 'Inaccuracy', 'inacc'], [250, 'Mistake', 'mist'], [1e9, 'Blunder', 'blun']];
  const gradeOf = loss => GR.find(g => loss <= g[0]);
  const TIPS = {
    hang: 'Before every move, scan your pieces: which ones are attacked, and which of those are not protected? Then ask the same about the square you are moving to.',
    mate: 'Before you move, list every check and capture your opponent has after it. Forced mates hide in plain sight.',
    'missed-win': 'When a capture is on offer, ask "what defends that piece?" Counting attackers against defenders finds free material.',
    'missed-fork': 'Look for squares where one piece hits two targets. Knights and queens fork best, and a king or undefended piece makes the fork work.',
    'missed-pin': 'Look along files and diagonals for two enemy pieces in a line, especially with the king or queen behind. Pins and skewers win material.',
    'missed-threat': 'Before settling for a quiet move, ask: can I attack something that is loose? A threat they must answer gives you tempo.',
    'missed-mate': 'List every check and capture you have each move. Forcing moves come first, even if you think the position is quiet.',
    'missed-check': 'Check every forcing move: checks, captures, then threats. They often decide the game.',
    develop: 'In the opening, develop knights and bishops, castle, and avoid moving the same piece twice. Do not bring the queen out early.',
    center: 'Fight for the center with pawns on d4, e4, d5 and e5, and place pieces where they eye those squares.',
    castle: 'Castle early. A king in the middle gets attacked, and a rook on the back rank is not helping.',
    king: 'Keep the pawns in front of your king where they are unless a concrete tactic says otherwise.',
    structure: 'Think twice before doubling or isolating pawns. Structure is permanent, so you pay for it for the rest of the game.',
    trade: 'Check the count before a capture: how many pieces attack the square and how many defend it?',
    place: 'When nothing is urgent, improve your worst piece: bring it somewhere more active.',
    save: 'When a piece is attacked, you have three options: move it, defend it, or capture the attacker. Check all three.',
    activity: 'Active pieces control more squares. Ask "where is my worst piece, and how do I improve it?"',
  };
  const NAMES = { hang: 'Leaving pieces hanging', mate: 'Missing mate threats', 'missed-win': 'Missed free material', 'missed-fork': 'Missed forks', 'missed-pin': 'Missed pins and skewers', 'missed-threat': 'Missed threats', 'missed-mate': 'Missed checkmates', 'missed-check': 'Missed forcing moves', develop: 'Opening development', center: 'Central control', castle: 'Castling', king: 'King safety', structure: 'Pawn structure', trade: 'Trading decisions', place: 'Piece placement', save: 'Defending attacked pieces', activity: 'Piece activity' };
  const FOUND = { win: 'Won material', fork: 'Found a fork', pin: 'Used a pin or skewer', mate: 'Found mating ideas', threat: 'Made threats', check: 'Used forcing checks', skewer: 'Used a pin or skewer', save: 'Rescued a piece' };
  const loadProf = () => { try { return { g: 0, mv: 0, best: 0, bad: 0, hints: 0, th: {}, ok: {}, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { return { g: 0, mv: 0, best: 0, bad: 0, hints: 0, th: {}, ok: {} }; } };
  let prof = loadProf(); const saveProf = () => { try { localStorage.setItem(KEY, JSON.stringify(prof)); } catch (e) { /* private mode */ } };
  const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };

  function review(p, m, an) {   // p: position before the user's move; an: analyze(p)
    const best = an[0], e = an.find(x => x.m === m) || { m, score: best.score - 600, pv: [m], bound: true }; let loss = Math.max(0, best.score - e.score);
    if (m === best.m) loss = 0; const g = gradeOf(loss);
    let dU = describe(p, m, e), dB = m === best.m ? dU : describe(p, best.m, best); const lines = [], themes = [];
    if (loss <= 45 && !dU.good.some(z => z.w >= 60)) { dU = describe(p, m, e, true); if (m === best.m) dB = dU; }
    const lossTxt = e.bound ? 'a lot' : (loss / 100).toFixed(1) + ' pawns';
    const lineU = topLine(p, e.pv, 4), bestLine = topLine(p, best.pv, 4), lc = t => t.charAt(0).toLowerCase() + t.slice(1);
    if (loss <= 15) {
      lines.push(...dU.good.filter(z => z.k !== 'prep').slice(0, 2).map(z => z.txt)); const pp = dU.good.find(z => z.k === 'prep'); if (pp) lines.push('Why this quiet move pays off: ' + pp.txt.charAt(0).toLowerCase() + pp.txt.slice(1)); if (!lines.length) lines.push('A strong, sensible move. The engine agrees it is a top choice here.');
      if (m !== best.m && dB.san) lines.push(`${dB.san} is equally good here.`);
      if (dU.good[0]) bump(prof.ok, dU.good[0].k);
    } else {
      if (dU.bad.length && loss >= 45) { lines.push(dU.bad[0].txt); themes.push(dU.bad[0].k); }
      if (e.pv.length > 1 && loss >= 45) {
        const mat0 = material(p) * p.side; let k = 0, mat1 = mat0;
        try { for (const mv of e.pv) { make(p, mv); k++; } mat1 = material(p) * (k % 2 ? -p.side : p.side); } finally { while (k--) unmake(p); }
        if (mat1 - mat0 <= -80) lines.push(`If both sides play the likely continuation (${lineU.join(' ')}), you end up about ${Math.round((mat0 - mat1) / 10) / 10} pawns down.`);
        else { let r = null, rs = ''; make(p, e.pv[0]); try { r = describe(p, e.pv[1], null); rs = san(p, e.pv[1]); } finally { unmake(p); } if (r && r.good.length && r.good[0].w >= 55) lines.push(`They can answer ${rs}: ${lc(r.good[0].txt)}`); }
      }
      if (loss >= 45) {
        const tac = dB.good.find(z => ['mate', 'win', 'fork', 'pin', 'skewer', 'threat', 'check', 'save'].includes(z.k)), lead = loss >= 250 ? 'The right idea was' : 'Better was';
        if (tac) { lines.push(`${lead} ${dB.san}: ${lc(tac.txt)}`); if (!themes.length) themes.push(tac.k === 'save' ? 'save' : 'missed-' + (tac.k === 'skewer' ? 'pin' : tac.k)); }
        else if (dB.good[0]) { lines.push(`${lead} ${dB.san}: ${lc(dB.good[0].txt)}`); if (!themes.length) themes.push(dB.good[0].k); }
      } else {
        const pos = dU.good[0]; if (pos) lines.push('Your move is reasonable: ' + lc(pos.txt));
        lines.push(`${dB.san} is a touch more accurate${dB.good[0] ? ': ' + lc(dB.good[0].txt) : '.'}`);
      }
    }
    return { g, loss, lossTxt, best, entry: e, dU, dB, lines, themes, bestLine };
  }

  /* ====================== game and UI ====================== */
  let root, open_ = false, pos, hist, keys, userSide = 1, level = 2, busy = false, sel = null, targets = [], flipped = false, over = null;
  let an = null, anKey = '', fb = null, pending = null, hint = null, hintLvl = 0, lastMove = null, review_ = [], planCache = {}, promoAsk = null, gameThemes = {};
  const $ = s => root.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LV = [{ n: 'Learning', d: 2, ms: 500, mist: 0.28 }, { n: 'Club', d: 3, ms: 900, mist: 0.1 }, { n: 'Strong', d: 4, ms: 1500, mist: 0 }];
  const GLY = { 1: '♟\uFE0E', 2: '♞\uFE0E', 3: '♝\uFE0E', 4: '♜\uFE0E', 5: '♛\uFE0E', 6: '♚\uFE0E' };
  const side = s => s === 1 ? 'White' : 'Black', who = s => s === userSide ? 'you' : 'they';

  function analysis(depth, ms) { const k = posKey(pos) + depth; if (anKey === k && an) return an; an = analyze(pos, depth, ms); anKey = k; return an; }
  function newGame() {
    pos = setFen(START); hist = []; keys = [posKey(pos)]; sel = null; targets = []; over = null; an = null; anKey = ''; fb = null; pending = null; hint = null; hintLvl = 0; lastMove = null; review_ = []; planCache = {}; gameThemes = {}; busy = false;
    flipped = userSide === -1; paint();
    if (userSide === -1) { busy = true; paint(); setTimeout(computerMove, 300); }
    else setTimeout(prepare, 60);
  }
  function prepare() { if (!open_ || over || pos.side !== userSide) return; try { analysis(4, 1300); } catch (e) { /* never block play */ } }
  function result() {
    const mv = legal(pos);
    if (!mv.length) { over = inCheck(pos) ? { t: 'mate', w: -pos.side } : { t: 'draw', why: 'stalemate' }; }
    else if (pos.half >= 100) over = { t: 'draw', why: 'the fifty-move rule' };
    else if (insufficient(pos)) over = { t: 'draw', why: 'insufficient material' };
    else if (keys.filter(k => k === posKey(pos)).length >= 3) over = { t: 'draw', why: 'threefold repetition' };
    if (over) endGame();
    return !!over;
  }
  function endGame() {
    prof.g++; saveProf();
  }
  function doMove(m, byUser) {
    const sn = san(pos, m); make(pos, m); hist.push({ m, san: sn, by: byUser ? 1 : 0, side: -pos.side }); keys.push(posKey(pos)); lastMove = [mfrom(m), mto(m)]; sel = null; targets = []; hint = null; hintLvl = 0;
  }
  function onSquare(sq) {
    if (busy || over || pending || pos.side !== userSide || promoAsk) return;
    const v = pos.b[sq];
    if (sel != null && targets.includes(sq)) {
      const cands = legal(pos).filter(m => mfrom(m) === sel && mto(m) === sq);
      if (cands.length > 1 && cands.some(m => mpro(m))) { promoAsk = { cands }; paint(); return; }
      return userMove(cands[0]);
    }
    if (v * userSide > 0) { sel = sq; targets = legal(pos).filter(m => mfrom(m) === sq).map(mto); } else { sel = null; targets = []; }
    paint();
  }
  function userMove(m) {
    promoAsk = null; busy = true; fb = null; paint(); const pre = pos, before = [mfrom(m), mto(m)];
    setTimeout(() => {
      let r = null; try { const a = analysis(4, 1300); r = a.length ? review(pre, m, a) : null; } catch (e) { r = null; }
      doMove(m, true); prof.mv++;
      if (r) { fb = r; review_.push({ g: r.g[2], loss: r.loss }); if (r.g[2] === 'best') prof.best++; if (r.loss >= 110) { prof.bad++; r.themes.forEach(k => { bump(prof.th, k); bump(gameThemes, k); }); } saveProf(); }
      if (result()) { busy = false; paint(); return; }
      if (r && r.loss >= 110 && r.entry) { pending = { m, r }; busy = false; paint(); return; }
      paint(); setTimeout(computerMove, 350);
    }, 30);
  }
  function takeBack() {
    if (!pending) return; unmake(pos); hist.pop(); keys.pop(); lastMove = hist.length ? [mfrom(hist[hist.length - 1].m), mto(hist[hist.length - 1].m)] : null;
    const th = pending.r.themes[0]; if (th && prof.th[th] > 0) prof.th[th]--; if (th && gameThemes[th] > 0) gameThemes[th]--; review_.pop(); prof.mv = Math.max(0, prof.mv - 1); if (prof.bad > 0) prof.bad--; saveProf(); pending = null; fb = { redo: true }; busy = false; anKey = ''; paint(); setTimeout(prepare, 60);
  }
  function keepGoing() { if (!pending) return; pending = null; busy = true; paint(); setTimeout(computerMove, 250); }
  function computerMove() {
    if (!open_ || over) return; const L = LV[level];
    let a = []; try { a = analyze(pos, L.d, L.ms); } catch (e) { /* fall through */ }
    if (!a.length) { const mv = legal(pos); if (!mv.length) { result(); busy = false; paint(); return; } a = [{ m: mv[0], score: 0 }]; }
    let pick = a[0];
    if (L.mist && a.length > 1 && Math.random() < L.mist) { const near = a.filter(x => x.score >= a[0].score - 140 && !x.bound && x.score < MATE - 200); if (near.length > 1) pick = near[1 + ((Math.random() * (near.length - 1)) | 0)]; }
    doMove(pick.m, false); busy = false; an = null; anKey = ''; paint(); if (!result()) { paint(); setTimeout(prepare, 80); }
  }

  /* ----- hints: a ladder, so you think before being told ----- */
  function threatLine() {
    const mine = threatened(pos, userSide).slice(0, 3), theirs = threatened(pos, -userSide).slice(0, 3), out = [];
    mine.forEach(t => out.push(`Your ${PN[t.t]} on ${sqn(t.sq)} is attacked by a ${PN[t.by.t]}${t.defended ? '' : ' and nothing defends it'}.`));
    theirs.forEach(t => out.push(`Their ${PN[t.t]} on ${sqn(t.sq)} can be won (${t.defended ? 'attacked by a cheaper piece' : 'undefended'}).`));
    if (inCheck(pos)) out.unshift('You are in check. Look at king moves, blocks and captures.');
    return out.length ? out : ['Nothing of yours is hanging and nothing of theirs is loose. This is a positional moment: think development, center and king safety.'];
  }
  function showHint() {
    if (busy || over || pending || pos.side !== userSide) return; hintLvl = Math.min(hintLvl + 1, 3); prof.hints += hintLvl === 1 ? 1 : 0; saveProf();
    busy = true; paint();
    setTimeout(() => {
      try {
        const a = analysis(4, 1300); const top = a.filter(x => !x.bound).slice(0, 3);
        hint = { lvl: hintLvl, cands: top.map(x => { let d = describe(pos, x.m, x); if (!d.good.some(z => z.w >= 60)) d = describe(pos, x.m, x, true); return { x, d, line: topLine(pos, x.pv, 5) }; }), threats: threatLine() };
      } catch (e) { hint = { lvl: hintLvl, cands: [], threats: threatLine() }; }
      busy = false; paint(); const hc = root.querySelector('.hintc'); if (hc && hc.scrollIntoView) hc.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  }
  function plan(i) {
    const c = hint.cands[i], k = posKey(pos) + i; if (planCache[k]) return planCache[k];
    const steps = []; let moved = 0; const pv = c.x.pv.slice(0, 5);
    try {
      for (const mm of pv) { make(pos, mm); moved++; }
      while (pv.length < 5) { const a = analyze(pos, 3, 300); if (!a.length) break; pv.push(a[0].m); make(pos, a[0].m); moved++; }
    } catch (e) { /* partial plan is fine */ } finally { while (moved) { unmake(pos); moved--; } }
    try { for (let j = 0; j < pv.length; j++) { const d = describe(pos, pv[j], null); steps.push({ you: j % 2 === 0, san: d.san, d }); make(pos, pv[j]); moved++; } } catch (e) { /* ignore */ } finally { while (moved) { unmake(pos); moved--; } }
    let alt = null;
    try {
      make(pos, c.x.m); moved = 1; const ra = analyze(pos, 3, 450);
      const second = ra.find(x => x.m !== pv[1] && !x.bound && x.score >= ra[0].score - 130);
      if (second) { const d = describe(pos, second.m, null); make(pos, second.m); moved++; const fa = analyze(pos, 3, 450); const dd = fa.length ? describe(pos, fa[0].m, fa[0]) : null; alt = { reply: d.san, replyWhy: d.good[0] ? d.good[0].txt : '', then: dd ? dd.san : '', thenWhy: dd && dd.good[0] ? dd.good[0].txt : '' }; }
    } catch (e) { /* skip */ } finally { while (moved) { unmake(pos); moved--; } }
    return (planCache[k] = { steps, alt });
  }
  function followUps(i) {
    const slot = $('#chPlan' + i); if (!slot) return; slot.innerHTML = '<p class="chMuted">Thinking ahead…</p>';
    setTimeout(() => {
      const pl = plan(i); const sideName = who;
      slot.innerHTML = `<ol class="chSteps">${pl.steps.map(s => `<li class="${s.you ? 'you' : 'they'}"><b>${s.you ? 'You' : 'They'}: ${esc(s.san)}</b>${s.d.good[0] ? `<span>${esc(s.d.good[0].txt)}</span>` : '<span>A quiet follow-up move that keeps the position healthy.</span>'}</li>`).join('')}</ol>${pl.alt ? `<p class="chAlt"><b>If they play ${esc(pl.alt.reply)} instead</b>${pl.alt.replyWhy ? ' (' + esc(pl.alt.replyWhy.charAt(0).toLowerCase() + pl.alt.replyWhy.slice(1)) + ')' : ''}${pl.alt.then ? `, your follow-up is <b>${esc(pl.alt.then)}</b>${pl.alt.thenWhy ? ': ' + esc(pl.alt.thenWhy.charAt(0).toLowerCase() + pl.alt.thenWhy.slice(1)) : '.'}` : '.'}</p>` : ''}<p class="chMuted">These follow-ups are the engine's best line. If they deviate, ask for a hint again and the plan updates.</p>`;
    }, 20);
  }

  /* ----- drawing ----- */
  const evalText = a => { if (!a || !a.length) return ''; const s = a[0].score * (pos.side === userSide ? 1 : -1); if (Math.abs(s) > MATE - 200) return s > 0 ? 'You are winning by force' : 'The opponent is winning by force'; const v = s / 100; return Math.abs(v) < 0.3 ? 'Position: roughly equal' : v > 0 ? `Position: you are ahead (about ${v.toFixed(1)} pawns)` : `Position: you are behind (about ${(-v).toFixed(1)} pawns)`; };
  function paintBoard() {
    const bd = $('#chBoard'); let h = ''; const kingSq = inCheck(pos) ? pos.ks[pos.side === 1 ? 0 : 1] : -1;
    const hintMoves = hint && hint.lvl >= 2 && hint.cands[0] ? [mfrom(hint.cands[0].x.m), mto(hint.cands[0].x.m)] : null;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const rr = flipped ? r : 7 - r, cc = flipped ? 7 - c : c, sq = rr * 16 + cc, v = pos.b[sq], cls = ['chSq', (rr + cc) % 2 ? 'lt' : 'dk'];
      if (sq === sel) cls.push('sel'); if (lastMove && lastMove.includes(sq)) cls.push('last'); if (sq === kingSq) cls.push('chk');
      if (hintMoves && hintMoves[0] === sq) cls.push('hf'); if (hintMoves && hintMoves[1] === sq) cls.push('ht');
      if (targets.includes(sq)) cls.push(v ? 'cap' : 'tg');
      h += `<button class="${cls.join(' ')}" data-sq="${sq}" aria-label="${v ? (v > 0 ? 'white ' : 'black ') + PN[Math.abs(v)] + ' ' : ''}${sqn(sq)}">${v ? `<span class="chP ${v > 0 ? 'w' : 'b'}">${GLY[Math.abs(v)]}</span>` : ''}${c === 0 ? `<i class="chRk">${(rr + 1)}</i>` : ''}${r === 7 ? `<i class="chFl">${FILES[cc]}</i>` : ''}</button>`;
    }
    bd.innerHTML = h; bd.querySelectorAll('.chSq').forEach(b => { b.onclick = () => onSquare(+b.dataset.sq); });
  }
  function statusText() {
    if (over) return over.t === 'mate' ? (over.w === userSide ? 'Checkmate. You win!' : 'Checkmate. The computer wins.') : `Draw by ${over.why}.`;
    if (busy) return pos.side === userSide ? 'Checking your move…' : 'Computer is thinking…';
    if (pending) return 'Your move is on the board. Take it back or keep going?';
    return (inCheck(pos) ? 'Check! ' : '') + (pos.side === userSide ? 'Your move.' : 'Computer to move.');
  }
  const cap1 = s => s.charAt(0).toLowerCase() + s.slice(1);
  function paintCoach() {
    const el = $('#chCoach'); let h = '';
    if (promoAsk) h += `<div class="chCard"><b>Promote to:</b><div class="chRow">${[5, 4, 3, 2].map(t => `<button class="chBtn" data-pr="${t}">${PN[t][0].toUpperCase() + PN[t].slice(1)}</button>`).join('')}</div></div>`;
    if (fb && fb.redo) h += '<div class="chCard"><b>Take two.</b><p>Look again at what each piece attacks and what the opponent could do next, then choose a different move.</p></div>';
    else if (fb && fb.g) {
      const g = fb.g; h += `<div class="chCard ${g[2]}"><div class="chGrade"><b>${g[1]}</b>${fb.dU ? `<span>${esc(fb.dU.san)}</span><small class="chWords">${esc(sanWords(fb.dU.san))}</small>` : ''}${fb.loss >= 45 ? `<em>costs about ${esc(fb.lossTxt)}</em>` : ''}</div>`;
      h += fb.lines.map(t => `<p>${esc(t)}</p>`).join('');
      if (fb.g[2] !== 'best' && fb.best && fb.best.m !== fb.entry.m && fb.loss >= 45) h += `<p class="chMuted">Engine's line: ${esc(fb.bestLine.join(' '))}</p>`;
      if (pending) h += `<div class="chRow"><button class="chBtn go" id="chTake">Take it back and try again</button><button class="chBtn" id="chKeep">Keep it, play on</button></div><p class="chMuted">Taking moves back is how you learn here: you try again with what you now know.</p>`;
      h += '</div>';
    }
    if (hint) {
      h += '<div class="chCard hintc"><b>Hint</b>';
      h += `<p class="chK">Step 1: Look around first</p>${hint.threats.map(t => `<p>${esc(t)}</p>`).join('')}`;
      if (hint.lvl === 1) h += '<p class="chMuted">Try to find your own move. Tap Hint again if you want a suggestion.</p>';
      if (hint.lvl >= 2 && hint.cands.length) {
        const c0 = hint.cands[0]; h += `<p class="chK">Step 2: The suggested move</p><p><b class="chSan">${esc(c0.d.san)}</b> <span class="chWords">${esc(sanWords(c0.d.san))}</span></p>`;
        const why = c0.d.good.filter(z => z.k !== 'prep').slice(0, 3), prep = c0.d.good.filter(z => z.k === 'prep').slice(0, 3); h += why.length ? `<ul>${why.map(z => `<li><b>${esc(z.label)}.</b> ${esc(z.txt)}</li>`).join('')}</ul>` : '<p>No flashy tactic here. This is a quiet move, and quiet moves win games by preparing things.</p>';
        if (prep.length) h += `<p class="chK">Why a quiet move pays off</p><ul>${prep.map(z => `<li><b>${esc(z.label)}.</b> ${esc(z.txt)}</li>`).join('')}</ul>`;
        if (c0.d.bad.length) h += `<p class="chMuted">Watch out: ${esc(c0.d.bad[0].txt)}</p>`;
        h += `<p class="chMuted">Likely continuation: ${esc(c0.line.join(' '))}</p><button class="chBtn" data-fu="0">Show follow-up moves and why</button><div id="chPlan0"></div>`;
      }
      if (hint.lvl >= 3 && hint.cands.length > 1) {
        h += '<p class="chK">Step 3: Other good options</p>';
        hint.cands.slice(1).forEach((c, i) => { const diff = hint.cands[0].x.score - c.x.score; h += `<div class="chAltM"><b>${esc(c.d.san)}</b> <span class="chWords">${esc(sanWords(c.d.san))}</span> <em>${diff <= 15 ? 'about equal' : '≈ ' + (diff / 100).toFixed(1) + ' pawns worse'}</em>${c.d.good[0] ? `<p>${esc(c.d.good[0].txt)}</p>` : '<p>A quieter alternative.</p>'}${c.d.bad[0] ? `<p class="chMuted">Cost: ${esc(c.d.bad[0].txt)}</p>` : diff > 15 ? '<p class="chMuted">Why not this one? The first suggestion does the same job a little better.</p>' : ''}<button class="chBtn" data-fu="${i + 1}">Follow-ups for this move</button><div id="chPlan${i + 1}"></div></div>`; });
      }
      h += '</div>';
    }
    if (over) {
      const n = review_.length, bestN = review_.filter(x => x.g === 'best').length, bad = review_.filter(x => x.loss >= 110).length, avg = n ? Math.round(review_.reduce((s, x) => s + Math.min(x.loss, 300), 0) / n) : 0, acc = Math.max(0, Math.round(100 - avg / 3));
      h += `<div class="chCard"><b>Game review</b><p>${n} moves graded: ${bestN} best, ${bad} mistake${bad === 1 ? '' : 's'} or worse. Accuracy about ${acc}%.</p>${Object.keys(gameThemes).length ? `<p>Your slips this game: ${Object.entries(gameThemes).map(([k, v]) => esc(NAMES[k] || k) + ' ×' + v).join(', ')}.</p>` : '<p>No big slips. Nicely played.</p>'}<button class="chBtn go" id="chAgain">Play again</button></div>`;
    }
    el.innerHTML = h;
    el.querySelectorAll('[data-pr]').forEach(b => { b.onclick = () => { const t = +b.dataset.pr, m = promoAsk.cands.find(x => mpro(x) === t); userMove(m); }; });
    el.querySelectorAll('[data-fu]').forEach(b => { b.onclick = () => { b.hidden = true; followUps(+b.dataset.fu); }; });
    const tk = el.querySelector('#chTake'); if (tk) tk.onclick = takeBack; const kp = el.querySelector('#chKeep'); if (kp) kp.onclick = keepGoing; const ag = el.querySelector('#chAgain'); if (ag) ag.onclick = newGame;
  }
  function paintNotes() {
    const el = $('#chNotes'); const ent = Object.entries(prof.th).filter(([, v]) => v > 0).sort((a, c) => c[1] - a[1]).slice(0, 3), ok = Object.entries(prof.ok).sort((a, c) => c[1] - a[1]).slice(0, 2);
    let h = `<summary>Your coaching notes</summary><p class="chMuted">${prof.mv} moves graded across ${prof.g} finished game${prof.g === 1 ? '' : 's'} · ${prof.best} best moves · ${prof.hints} hints used</p>`;
    if (ent.length) h += '<p class="chK">Habits to work on</p>' + ent.map(([k, v]) => `<div class="chTip"><b>${esc(NAMES[k] || k)} <em>×${v}</em></b><p>${esc(TIPS[k] || TIPS.hang)}</p></div>`).join('');
    else h += '<p>Play a few moves and your recurring slips will show up here, along with a tip for each one.</p>';
    if (ok.length) h += '<p class="chK">What you do well</p><p>' + ok.map(([k, v]) => esc(FOUND[k] || k) + ' ×' + v).join(' · ') + '</p>';
    el.innerHTML = h;
  }
  function paint() {
    if (!root) return; paintBoard(); $('#chStatus').textContent = statusText(); $('#chEval').textContent = !busy && !over && an && pos.side === userSide ? evalText(an) : '';
    $('#chHint').disabled = busy || !!over || !!pending || pos.side !== userSide; $('#chHint').textContent = hintLvl === 0 ? 'Hint' : hintLvl === 1 ? 'Hint: show a move' : hintLvl === 2 ? 'Hint: more options' : 'Hint';
    const mv = $('#chMoves'); let t = ''; hist.forEach((h, i) => { if (i % 2 === 0) t += `<span class="n">${Math.floor(i / 2) + 1}.</span>`; t += `<span class="${h.by ? 'u' : ''}">${esc(h.san)}</span> `; }); mv.innerHTML = t; mv.scrollLeft = mv.scrollWidth;
    paintCoach(); paintNotes();
  }
  function build() {
    root = document.createElement('div'); root.id = 'chessc'; root.hidden = true;
    root.innerHTML = `<div class="chTop"><button class="chBtn" id="chBack">‹ Back to games</button><b>Chess Coach</b></div>
    <div class="chBody"><div class="chSetup"><label>You play <select id="chSide"><option value="1">White</option><option value="-1">Black</option></select></label><label>Opponent <select id="chLv"><option value="0">Learning</option><option value="1" selected>Club</option><option value="2">Strong</option></select></label><button class="chBtn go" id="chNew">New game</button><button class="chBtn" id="chFlip">Flip</button></div>
    <div class="chStatus"><b id="chStatus"></b><span id="chEval"></span></div><div id="chBoard" class="chBoard" role="grid" aria-label="Chess board"></div><div id="chMoves" class="chMoves"></div>
    <div class="chActs"><button class="chBtn go" id="chHint">Hint</button></div>
    <details class="chLegend" id="chLegend"><summary>Move letters and symbols</summary><div class="chLgGrid"><span><b>K</b> King</span><span><b>Q</b> Queen</span><span><b>R</b> Rook</span><span><b>B</b> Bishop</span><span><b>N</b> Knight</span><span><b>(none)</b> Pawn</span></div><p class="chLgSym"><b>x</b> capture &nbsp; <b>+</b> check &nbsp; <b>#</b> checkmate &nbsp; <b>O-O</b> castle kingside &nbsp; <b>O-O-O</b> castle queenside &nbsp; <b>=Q</b> promotes to a queen</p><p class="chMuted">A move is the piece letter plus the square it lands on. <b>Nc3</b> is "knight to c3". A pawn move has no letter: <b>e4</b> is "pawn to e4", and <b>exd5</b> is "the e-pawn takes on d5". Files run a to h across the board, ranks 1 to 8 up from White's side.</p></details><div id="chCoach"></div><details id="chNotes" class="chNotes"></details>
    <p class="chMuted chFoot">Every move you play is graded against the engine, with the reason. Mistakes can be taken back. Hints come in steps so you think first. Nothing leaves your device.</p></div>`;
    document.body.appendChild(root);
    $('#chBack').onclick = () => { stop(); onExit && onExit(); };
    $('#chNew').onclick = () => { userSide = +$('#chSide').value; level = +$('#chLv').value; newGame(); };
    $('#chFlip').onclick = () => { flipped = !flipped; paint(); };
    $('#chHint').onclick = showHint;
    const lg = $('#chLegend'); try { lg.open = localStorage.getItem(KEY + '-leg') !== 'closed'; } catch (e) { lg.open = true; }
    lg.addEventListener('toggle', () => { try { localStorage.setItem(KEY + '-leg', lg.open ? 'open' : 'closed'); } catch (e) { /* ignore */ } });
  }
  function open() { if (!root) build(); root.hidden = false; document.body.classList.add('chOn'); open_ = true; prof = loadProf(); userSide = +$('#chSide').value; level = +$('#chLv').value; newGame(); }
  function stop() { open_ = false; busy = false; if (root) root.hidden = true; document.body.classList.remove('chOn'); }
  function perft(p, d) { if (!d) return 1; let n = 0; for (const m of gen(p, false)) { make(p, m); if (!illegal(p)) n += perft(p, d - 1); unmake(p); } return n; }
  const _t = { setFen, START, perft, legal, analyze, describe, review, san, threatened, newPos, evalPos, material, pos: () => pos, uci, S, topLine, set: (fen, sd) => { userSide = sd || 1; pos = setFen(fen); hist = []; keys = [posKey(pos)]; over = null; an = null; anKey = ''; fb = null; pending = null; hint = null; hintLvl = 0; busy = false; flipped = userSide === -1; paint(); }, plan: null };
  return { open, stop, _t };
}
