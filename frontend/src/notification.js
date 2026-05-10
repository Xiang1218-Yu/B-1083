import { readJson, writeJson, uid, nowIso } from "./storage.js";
import { findUserById, publicUser } from "./db.js";

// 通知类型常量
export const NOTIFICATION_TYPES = {
  LIKE: "like",
  COMMENT: "comment",
  BOOKMARK: "bookmark",
  FOLLOW: "follow",
  NEW_FOLLOWER: "newFollower",
};

// 通知类型的显示文本
export const NOTIFICATION_TYPE_LABELS = {
  [NOTIFICATION_TYPES.LIKE]: "赞了你的故事",
  [NOTIFICATION_TYPES.COMMENT]: "评论了你的故事",
  [NOTIFICATION_TYPES.BOOKMARK]: "收藏了你的故事",
  [NOTIFICATION_TYPES.FOLLOW]: "关注了你",
  [NOTIFICATION_TYPES.NEW_FOLLOWER]: "成为了你的粉丝",
};

const NOTIFICATIONS_KEY = "notifications";

/**
 * 从本地存储获取所有通知
 * @returns {Array} 通知列表
 */
function getNotifications() {
  return readJson(NOTIFICATIONS_KEY, []);
}

/**
 * 将通知列表保存到本地存储
 * @param {Array} notifications - 通知列表
 */
function setNotifications(notifications) {
  writeJson(NOTIFICATIONS_KEY, notifications);
}

/**
 * 创建一条通知
 * @param {Object} params - 通知参数
 * @param {string} params.type - 通知类型 (使用 NOTIFICATION_TYPES 常量)
 * @param {string} params.toUserId - 接收通知的用户ID
 * @param {string} params.fromUserId - 发送通知的用户ID
 * @param {string} [params.storyId] - 关联的故事ID (点赞、评论、收藏时需要)
 * @param {string} [params.storyTitle] - 关联的故事标题
 * @param {string} [params.commentContent] - 评论内容 (评论通知时)
 * @returns {Object} 创建的通知对象
 */
export function createNotification({
  type,
  toUserId,
  fromUserId,
  storyId = null,
  storyTitle = null,
  commentContent = null,
}) {
  if (!type || !toUserId || !fromUserId) {
    throw new Error("通知类型、接收用户ID和发送用户ID不能为空");
  }

  // 自己操作自己的内容不产生通知
  if (toUserId === fromUserId) {
    return null;
  }

  const notifications = getNotifications();
  const notification = {
    id: uid("n"),
    type,
    toUserId,
    fromUserId,
    storyId,
    storyTitle,
    commentContent,
    read: false,
    createdAt: nowIso(),
  };

  notifications.unshift(notification);
  setNotifications(notifications);
  return notification;
}

/**
 * 获取指定用户的所有通知
 * @param {string} userId - 用户ID
 * @returns {Array} 该用户的通知列表（按时间倒序）
 */
export function getNotificationsByUserId(userId) {
  const notifications = getNotifications();
  return notifications.filter((n) => n.toUserId === userId);
}

/**
 * 获取指定用户的未读通知数量
 * @param {string} userId - 用户ID
 * @returns {number} 未读通知数量
 */
export function getUnreadCount(userId) {
  const notifications = getNotifications();
  return notifications.filter((n) => n.toUserId === userId && !n.read).length;
}

/**
 * 将一条通知标记为已读
 * @param {string} notificationId - 通知ID
 * @param {string} userId - 操作的用户ID（用于权限校验）
 * @returns {boolean} 是否成功
 */
export function markAsRead(notificationId, userId) {
  const notifications = getNotifications();
  const idx = notifications.findIndex((n) => n.id === notificationId);
  if (idx < 0) return false;
  if (notifications[idx].toUserId !== userId) return false;

  notifications[idx].read = true;
  setNotifications(notifications);
  return true;
}

/**
 * 将指定用户的所有通知标记为已读
 * @param {string} userId - 用户ID
 */
export function markAllAsRead(userId) {
  const notifications = getNotifications();
  const updated = notifications.map((n) =>
    n.toUserId === userId ? { ...n, read: true } : n
  );
  setNotifications(updated);
}

/**
 * 删除一条通知
 * @param {string} notificationId - 通知ID
 * @param {string} userId - 操作的用户ID（用于权限校验）
 * @returns {boolean} 是否成功
 */
export function deleteNotification(notificationId, userId) {
  const notifications = getNotifications();
  const idx = notifications.findIndex(
    (n) => n.id === notificationId && n.toUserId === userId
  );
  if (idx < 0) return false;

  notifications.splice(idx, 1);
  setNotifications(notifications);
  return true;
}

/**
 * 删除指定用户的所有通知
 * @param {string} userId - 用户ID
 */
export function clearAllNotifications(userId) {
  const notifications = getNotifications();
  const filtered = notifications.filter((n) => n.toUserId !== userId);
  setNotifications(filtered);
}

/**
 * 构建通知的完整消息文本
 * @param {Object} notification - 通知对象
 * @returns {string} 格式化的通知消息
 */
export function formatNotificationMessage(notification) {
  const fromUser = publicUser(findUserById(notification.fromUserId));
  const userName = fromUser?.displayName || "匿名用户";

  switch (notification.type) {
    case NOTIFICATION_TYPES.LIKE:
      return `${userName} 赞了你的故事《${notification.storyTitle || "未知"}》`;
    case NOTIFICATION_TYPES.COMMENT:
      return `${userName} 评论了你的故事《${notification.storyTitle || "未知"}》：${notification.commentContent || ""}`;
    case NOTIFICATION_TYPES.BOOKMARK:
      return `${userName} 收藏了你的故事《${notification.storyTitle || "未知"}》`;
    case NOTIFICATION_TYPES.FOLLOW:
    case NOTIFICATION_TYPES.NEW_FOLLOWER:
      return `${userName} 关注了你`;
    default:
      return `${userName} 有新动态`;
  }
}
