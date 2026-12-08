const http = require('http');
const WebSocket = require('ws');

const PORT = Number(process.env.PORT || 8080);

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Yellow Sky Arena WebSocket Server OK');
});

const wss = new WebSocket.Server({ server });

// Зберігаємо прив'язку кожного сокета до кімнати та id гравця
const clients = new Map(); // ws -> { room, id }

function broadcastToRoom(room, payloadObj, excludeWs = null) {
  const msgStr = JSON.stringify(payloadObj);
  wss.clients.forEach((client) => {
    if (client === excludeWs) return;
    if (client.readyState !== WebSocket.OPEN) return;
    const meta = clients.get(client);
    if (!meta || meta.room !== room) return;
    try {
      client.send(msgStr);
    } catch (_) {}
  });
}

wss.on('connection', (ws) => {
  clients.set(ws, { room: 'room1', id: null });
  ws.isAlive = true;

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (raw) => {
    let data = null;
    try {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      data = JSON.parse(text);
    } catch (_) {
      return;
    }

    if (!data || typeof data !== 'object') return;

    const room =
      typeof data.room === 'string' && data.room.trim()
        ? data.room.trim().slice(0, 40)
        : 'room1';
    const from =
      typeof data.from === 'string' && data.from.trim()
        ? data.from.trim().slice(0, 64)
        : null;

    if (!from) return;

    clients.set(ws, { room, id: from });

    const forwardPayload = { ...data, room, from };
    broadcastToRoom(room, forwardPayload, ws);
  });

  ws.on('close', () => {
    const meta = clients.get(ws);
    clients.delete(ws);
    if (meta && meta.id) {
      broadcastToRoom(
        meta.room,
        { type: 'leave', from: meta.id, room: meta.room },
        ws
      );
    }
  });

  ws.on('error', () => {
    try {
      ws.terminate();
    } catch (_) {}
  });
});

// Ping/pong кожні 25 сек, щоб прибирати мертві з'єднання без падіння сервера
const pingInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      try {
        return ws.terminate();
      } catch (_) {}
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch (_) {}
  });
}, 25000);

wss.on('close', () => {
  clearInterval(pingInterval);
});

process.on('uncaughtException', (err) => {
  console.error('uncaughtException:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('unhandledRejection:', reason);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on port ${PORT}`);
});
