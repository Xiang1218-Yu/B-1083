import {
  NOTIFICATION_TYPES,
  createNotification,
  getUserNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  clearAllNotifications,
} from "./db.js";

const CHANNEL_NAME = "notification_channel";
const WS_SIMULATE = true;

class NotificationService {
  constructor() {
    this.listeners = new Map();
    this.unreadCountListeners = new Set();
    this.userId = null;
    this.broadcastChannel = null;
    this.websocket = null;
    this.isConnected = false;
  }

  init(userId) {
    this.userId = userId;
    this.setupBroadcastChannel();
    if (WS_SIMULATE) {
      this.simulateWebSocket();
    } else {
      this.connectWebSocket();
    }
  }

  setupBroadcastChannel() {
    if (this.broadcastChannel) {
      this.broadcastChannel.close();
    }
    this.broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    this.broadcastChannel.onmessage = (event) => {
      const { type, payload } = event.data;
      if (type === "NEW_NOTIFICATION" && payload.toUserId === this.userId) {
        this.notifyListeners("new", payload);
        this.notifyUnreadCountListeners();
      }
      if (type === "NOTIFICATION_UPDATED" && payload.toUserId === this.userId) {
        this.notifyListeners("updated", payload);
        this.notifyUnreadCountListeners();
      }
    };
  }

  simulateWebSocket() {
    setTimeout(() => {
      this.isConnected = true;
      this.notifyListeners("connected", null);
    }, 100);
  }

  connectWebSocket() {
    try {
      this.websocket = new WebSocket("wss://your-websocket-server.com");
      
      this.websocket.onopen = () => {
        this.isConnected = true;
        this.notifyListeners("connected", null);
        this.websocket.send(JSON.stringify({ type: "AUTH", userId: this.userId }));
      };

      this.websocket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === "NEW_NOTIFICATION") {
          this.notifyListeners("new", data.payload);
          this.notifyUnreadCountListeners();
        }
      };

      this.websocket.onclose = () => {
        this.isConnected = false;
        this.notifyListeners("disconnected", null);
        setTimeout(() => this.connectWebSocket(), 3000);
      };

      this.websocket.onerror = (error) => {
        console.error("WebSocket error:", error);
        this.notifyListeners("error", error);
      };
    } catch (error) {
      console.error("Failed to connect WebSocket:", error);
    }
  }

  sendNotification(type, fromUserId, toUserId, options = {}) {
    if (fromUserId === toUserId) return null;

    const notification = createNotification({
      type,
      fromUserId,
      toUserId,
      storyId: options.storyId,
      commentId: options.commentId,
      content: options.content,
    });

    this.broadcastChannel.postMessage({
      type: "NEW_NOTIFICATION",
      payload: notification,
    });

    if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
      this.websocket.send(JSON.stringify({
        type: "SEND_NOTIFICATION",
        payload: notification,
      }));
    }

    return notification;
  }

  notifyLike(fromUserId, toUserId, storyId) {
    return this.sendNotification(NOTIFICATION_TYPES.LIKE, fromUserId, toUserId, { storyId });
  }

  notifyBookmark(fromUserId, toUserId, storyId) {
    return this.sendNotification(NOTIFICATION_TYPES.BOOKMARK, fromUserId, toUserId, { storyId });
  }

  notifyComment(fromUserId, toUserId, storyId, commentId, content) {
    return this.sendNotification(NOTIFICATION_TYPES.COMMENT, fromUserId, toUserId, {
      storyId,
      commentId,
      content,
    });
  }

  notifyFollow(fromUserId, toUserId) {
    return this.sendNotification(NOTIFICATION_TYPES.FOLLOW, fromUserId, toUserId);
  }

  notifyNewFollower(fromUserId, toUserId) {
    return this.sendNotification(NOTIFICATION_TYPES.NEW_FOLLOWER, fromUserId, toUserId);
  }

  getNotifications(userId) {
    return getUserNotifications(userId);
  }

  getUnreadCount(userId) {
    return getUnreadCount(userId);
  }

  markAsRead(notificationId) {
    const notification = markNotificationAsRead(notificationId);
    if (notification) {
      this.broadcastChannel.postMessage({
        type: "NOTIFICATION_UPDATED",
        payload: notification,
      });
      this.notifyUnreadCountListeners();
    }
    return notification;
  }

  markAllAsRead(userId) {
    markAllNotificationsAsRead(userId);
    this.notifyUnreadCountListeners();
  }

  delete(notificationId) {
    deleteNotification(notificationId);
    this.notifyListeners("deleted", { id: notificationId });
    this.notifyUnreadCountListeners();
  }

  clearAll(userId) {
    clearAllNotifications(userId);
    this.notifyListeners("cleared", { userId });
    this.notifyUnreadCountListeners();
  }

  addListener(eventType, callback) {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType).add(callback);
    return () => this.removeListener(eventType, callback);
  }

  removeListener(eventType, callback) {
    if (this.listeners.has(eventType)) {
      this.listeners.get(eventType).delete(callback);
    }
  }

  notifyListeners(eventType, payload) {
    if (this.listeners.has(eventType)) {
      this.listeners.get(eventType).forEach((callback) => {
        try {
          callback(payload);
        } catch (error) {
          console.error("Notification listener error:", error);
        }
      });
    }
  }

  addUnreadCountListener(callback) {
    this.unreadCountListeners.add(callback);
    return () => this.unreadCountListeners.delete(callback);
  }

  notifyUnreadCountListeners() {
    if (!this.userId) return;
    const count = this.getUnreadCount(this.userId);
    this.unreadCountListeners.forEach((callback) => {
      try {
        callback(count);
      } catch (error) {
        console.error("Unread count listener error:", error);
      }
    });
  }

  destroy() {
    if (this.broadcastChannel) {
      this.broadcastChannel.close();
      this.broadcastChannel = null;
    }
    if (this.websocket) {
      this.websocket.close();
      this.websocket = null;
    }
    this.listeners.clear();
    this.unreadCountListeners.clear();
    this.userId = null;
    this.isConnected = false;
  }
}

export const notificationService = new NotificationService();
export { NOTIFICATION_TYPES };
