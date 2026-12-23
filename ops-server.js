// Pocket Ops online: one WebSocket endpoint, many small rooms. All game rules live in public/ops-sim.mjs; this file only moves messages.
const { WebSocketServer } = require('ws');
const crypto = require('crypto');

module.exports = function attachOps(httpServer, OPS) {
  const rooms = new Map(), perIp = new Map(), MAX_ROOMS = 12, PER_IP = 12, LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  const wss = new WebSocketServer({ noServer: true, maxPayload: 24 * 1024 });
  const newCode = () => { let c; do { c = Array.from(crypto.randomBytes(4), b => LETTERS[b % LETTERS.length]).join(''); } while (rooms.has(c)); return c; };
  let timer = null, last = 0;
  function tick() {   // runs only while somebody is playing
    const now = Date.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    for (const [code, r] of rooms) {
      try { r.game.step(dt); } catch (e) { console.error('ops room failed', e); for (const ws of r.socks.values()) ws.close(1011); rooms.delete(code); continue; }
      if (!r.socks.size) rooms.delete(code);
    }
    if (!rooms.size) { clearInterval(timer); timer = null; }
  }
  function makeRoom(o) {
    if (rooms.size >= MAX_ROOMS) return null; const code = newCode(), socks = new Map();
    const game = OPS.createRoom({ ...o, code, send: (id, m) => { const ws = socks.get(id); if (!ws || ws.readyState !== 1) return; if (m.t === 's' && ws.bufferedAmount > 65536 && !m.e.length) return; ws.send(JSON.stringify(m)); } });
    const r = { code, game, socks }; rooms.set(code, r); if (!timer) { last = Date.now(); timer = setInterval(tick, 33); } return r;
  }
  let ids = 1000;
  wss.on('connection', (ws, req, ip) => {
    let room = null, pid = 0, n = 0, since = Date.now(); ws.alive = true; ws.on('pong', () => { ws.alive = true; });
    const joinTimer = setTimeout(() => { if (!room) ws.close(4000); }, 15000);
    ws.on('message', (raw, bin) => {
      if (bin) return ws.close(1003); const now = Date.now(); if (now - since > 1000) { since = now; n = 0; } if (++n > 160) return ws.close(1008);
      let m; try { m = JSON.parse(raw); } catch (e) { return; } if (!m || typeof m !== 'object') return;
      if (!room) {
        if (m.t !== 'join') return; let r = null;
        if (m.code) { r = rooms.get(String(m.code).toUpperCase().slice(0, 4)); if (!r) return ws.send(JSON.stringify({ t: 'err', m: 'No room with that code. It may have closed.' })); if (r.game.full) return ws.send(JSON.stringify({ t: 'err', m: 'That room is full.' })); }
        else if (!m.priv) r = [...rooms.values()].filter(x => !x.game.R.priv && !x.game.full && x.socks.size).sort((a, b) => (b.game.R.phase === 'lobby') - (a.game.R.phase === 'lobby') || b.socks.size - a.socks.size)[0];
        if (!r) r = makeRoom({ priv: !!m.priv }); if (!r) return ws.send(JSON.stringify({ t: 'err', m: 'The server is full right now. Try solo, or come back in a bit.' }));
        pid = ids++; r.socks.set(pid, ws); const p = r.game.join(m.name, m.op, pid); if (!p) { r.socks.delete(pid); return ws.send(JSON.stringify({ t: 'err', m: 'That room just filled up.' })); } room = r; clearTimeout(joinTimer); return;
      }
      try { room.game.recv(pid, m); } catch (e) { console.error('ops message failed', e); }
    });
    ws.on('close', () => { clearTimeout(joinTimer); perIp.set(ip, perIp.get(ip) - 1); if (perIp.get(ip) <= 0) perIp.delete(ip); if (room) { room.socks.delete(pid); try { room.game.leave(pid); } catch (e) { console.error('ops leave failed', e); } } });
    ws.on('error', () => {});
  });
  setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 25000).unref();
  httpServer.on('upgrade', (req, sock, head) => {
    const bad = c => { sock.write(`HTTP/1.1 ${c}\r\nConnection: close\r\n\r\n`); sock.destroy(); };
    if ((req.url || '').split('?')[0] !== '/ws/ops') return bad('404 Not Found');
    let host = ''; try { host = new URL(req.headers.origin).host; } catch (e) { /* no origin */ } if (host !== req.headers.host) return bad('403 Forbidden');
    const ip = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress, c = perIp.get(ip) || 0; if (c >= PER_IP) return bad('429 Too Many Requests'); perIp.set(ip, c + 1);
    wss.handleUpgrade(req, sock, head, ws => wss.emit('connection', ws, req, ip));
  });
  return { rooms };
};
