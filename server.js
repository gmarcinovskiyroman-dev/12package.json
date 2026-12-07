const WebSocket = require('ws');

const port = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port });

const rooms = new Map();

function broadcastToRoom(roomName, senderId, data) {
  const room = rooms.get(roomName);
  if (!room) return;
  const raw = JSON.stringify(data);
  for (const [id, client] of room.entries()) {
    if (id !== senderId && client.readyState === WebSocket.OPEN) {
      client.send(raw);
    }
  }
}

wss.on('connection', (ws) => {
  const clientId = Math.random().toString(36).slice(2, 9);
  let currentRoom = null;

  ws.on('message', (message) => {
    let msg;
    try {
      msg = JSON.parse(message.toString());
    } catch {
      return;
    }

    if (msg.type === 'join') {
      const nextRoom = String(msg.room || 'room1').slice(0, 32);

      if (currentRoom && rooms.has(currentRoom)) {
        rooms.get(currentRoom).delete(clientId);
        broadcastToRoom(currentRoom, clientId, { type: 'player_left', id: clientId });
      }

      currentRoom = nextRoom;
      if (!rooms.has(currentRoom)) {
        rooms.set(currentRoom, new Map());
      }
      rooms.get(currentRoom).set(clientId, ws);
      return;
    }

    if (!currentRoom) return;

    broadcastToRoom(currentRoom, clientId, {
      ...msg,
      id: clientId,
      room: currentRoom
    });
  });

  ws.on('close', () => {
    if (currentRoom && rooms.has(currentRoom)) {
      rooms.get(currentRoom).delete(clientId);
      broadcastToRoom(currentRoom, clientId, { type: 'player_left', id: clientId });
      if (rooms.get(currentRoom).size === 0) {
        rooms.delete(currentRoom);
      }
    }
  });
});

console.log('WebSocket server running on port', port);
