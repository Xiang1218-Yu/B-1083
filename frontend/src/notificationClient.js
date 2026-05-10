const WS_URL = "ws://localhost:3100";

const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 30000;

let socket = null;
let userId = null;
let retryCount = 0;
let retryTimer = null;
let intentionalClose = false;

const listeners = new Set();

export function connectNotificationClient(currentUserId) {
  userId = currentUserId;
  intentionalClose = false;
  retryCount = 0;
  doConnect();
}

export function disconnectNotificationClient() {
  intentionalClose = true;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (socket) {
    socket.close();
    socket = null;
  }
}

export function onNotification(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function sendNotificationToUser(toUserId, payload) {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  socket.send(
    JSON.stringify({
      type: "notification",
      to: toUserId,
      payload,
    })
  );
}

function doConnect() {
  if (intentionalClose) return;

  try {
    socket = new WebSocket(WS_URL);
  } catch {
    scheduleRetry();
    return;
  }

  socket.onopen = () => {
    retryCount = 0;
    socket.send(JSON.stringify({ type: "auth", userId }));
  };

  socket.onmessage = (event) => {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (msg.type === "notification" && msg.payload) {
      for (const cb of listeners) {
        try {
          cb(msg.payload);
        } catch {}
      }
    }
  };

  socket.onclose = () => {
    socket = null;
    if (!intentionalClose) scheduleRetry();
  };

  socket.onerror = () => {
    socket = null;
  };
}

function scheduleRetry() {
  if (intentionalClose) return;
  const delay = Math.min(RETRY_BASE_MS * Math.pow(2, retryCount), RETRY_MAX_MS);
  retryCount++;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    doConnect();
  }, delay);
}
