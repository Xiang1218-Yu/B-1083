import { readJson, writeJson, uid, nowIso } from "./storage.js";

const NOTIFICATIONS_KEY = "notifications";
const MAX_NOTIFICATIONS = 200;

export const NOTIFICATION_TYPES = {
  LIKE: "like",
  BOOKMARK: "bookmark",
  COMMENT: "comment",
  FOLLOW: "follow",
};

export const TYPE_LABELS = {
  [NOTIFICATION_TYPES.LIKE]: "点赞",
  [NOTIFICATION_TYPES.BOOKMARK]: "收藏",
  [NOTIFICATION_TYPES.COMMENT]: "评论",
  [NOTIFICATION_TYPES.FOLLOW]: "关注",
};

export const TYPE_ICONS = {
  [NOTIFICATION_TYPES.LIKE]: "❤️",
  [NOTIFICATION_TYPES.BOOKMARK]: "⭐",
  [NOTIFICATION_TYPES.COMMENT]: "💬",
  [NOTIFICATION_TYPES.FOLLOW]: "👤",
};

export function getNotifications(userId) {
  const all = readJson(NOTIFICATIONS_KEY, []);
  return all
    .filter((n) => n.toUserId === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export function addNotification({ toUserId, fromUserId, type, storyId, storyTitle, commentBody }) {
  const all = readJson(NOTIFICATIONS_KEY, []);
  const notification = {
    id: uid("ntf"),
    toUserId,
    fromUserId,
    type,
    storyId: storyId || null,
    storyTitle: storyTitle || null,
    commentBody: commentBody || null,
    read: false,
    createdAt: nowIso(),
  };
  all.unshift(notification);
  if (all.length > MAX_NOTIFICATIONS) all.length = MAX_NOTIFICATIONS;
  writeJson(NOTIFICATIONS_KEY, all);
  return notification;
}

export function markAsRead(notificationId) {
  const all = readJson(NOTIFICATIONS_KEY, []);
  const idx = all.findIndex((n) => n.id === notificationId);
  if (idx >= 0) {
    all[idx].read = true;
    writeJson(NOTIFICATIONS_KEY, all);
  }
}

export function markAllAsRead(userId) {
  const all = readJson(NOTIFICATIONS_KEY, []);
  let changed = false;
  for (const n of all) {
    if (n.toUserId === userId && !n.read) {
      n.read = true;
      changed = true;
    }
  }
  if (changed) writeJson(NOTIFICATIONS_KEY, all);
}

export function getUnreadCount(userId) {
  const all = readJson(NOTIFICATIONS_KEY, []);
  return all.filter((n) => n.toUserId === userId && !n.read).length;
}

export function deleteNotification(notificationId) {
  const all = readJson(NOTIFICATIONS_KEY, []);
  const filtered = all.filter((n) => n.id !== notificationId);
  writeJson(NOTIFICATIONS_KEY, filtered);
}

export function clearAllNotifications(userId) {
  const all = readJson(NOTIFICATIONS_KEY, []);
  writeJson(
    NOTIFICATIONS_KEY,
    all.filter((n) => n.toUserId !== userId)
  );
}
