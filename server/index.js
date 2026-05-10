import { WebSocketServer } from "ws";

const PORT = Number(process.env.WS_PORT || 3100);

const wss = new WebSocketServer({ port: PORT });

const clients = new Map();

wss.on("connection", (ws) => {
  let userId = null;

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === "auth" && msg.userId) {
      userId = msg.userId;
      if (!clients.has(userId)) clients.set(userId, new Set());
      clients.get(userId).add(ws);
    }

    if (msg.type === "notification" && msg.to && msg.payload) {
      deliverNotification(msg.to, msg.payload);
    }
  });

  ws.on("close", () => {
    if (userId && clients.has(userId)) {
      clients.get(userId).delete(ws);
      if (clients.get(userId).size === 0) clients.delete(userId);
    }
  });
});

function deliverNotification(toUserId, payload) {
  const sockets = clients.get(toUserId);
  if (!sockets || !sockets.size) return;
  const data = JSON.stringify({
    type: "notification",
    payload,
  });
  for (const ws of sockets) {
    if (ws.readyState === 1) {
      ws.send(data);
    }
  }
}

console.log(`Notification WebSocket server running on ws://localhost:${PORT}`);
