import { el } from "./ui.js";
import {
  NOTIFICATION_TYPES,
  formatNotificationMessage,
  getNotificationsByUserId,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
} from "./notification.js";
import { findUserById, publicUser } from "./db.js";

/**
 * 获取通知类型对应的图标
 * @param {string} type - 通知类型
 * @returns {string} 图标字符
 */
function getNotificationIcon(type) {
  switch (type) {
    case NOTIFICATION_TYPES.LIKE:
      return "❤️";
    case NOTIFICATION_TYPES.COMMENT:
      return "💬";
    case NOTIFICATION_TYPES.BOOKMARK:
      return "⭐";
    case NOTIFICATION_TYPES.FOLLOW:
    case NOTIFICATION_TYPES.NEW_FOLLOWER:
      return "👤";
    default:
      return "🔔";
  }
}

/**
 * 格式化时间显示
 * @param {string} dateStr - ISO 日期字符串
 * @returns {string} 格式化的时间文本
 */
function formatTime(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  if (days < 7) return `${days} 天前`;
  return date.toLocaleDateString();
}

/**
 * 单个通知项组件
 * @param {Object} notification - 通知对象
 * @param {string} userId - 当前用户ID
 * @param {Object} callbacks - 回调函数集合
 * @param {Function} callbacks.onMarkRead - 标记已读回调
 * @param {Function} callbacks.onDelete - 删除通知回调
 * @param {Function} callbacks.onClick - 点击通知回调
 * @returns {HTMLElement} 通知项 DOM 元素
 */
export function renderNotificationItem(notification, userId, callbacks = {}) {
  const fromUser = publicUser(findUserById(notification.fromUserId));
  const message = formatNotificationMessage(notification);
  const icon = getNotificationIcon(notification.type);

  const item = el(
    "div",
    {
      class: `notification-item ${notification.read ? "" : "unread"}`,
      dataset: { id: notification.id },
    },
    [
      el("div", { class: "notification-icon" }, icon),
      el("div", { class: "notification-content" }, [
        el("div", { class: "notification-message" }, message),
        el("div", { class: "notification-meta" }, [
          el("span", { class: "notification-time" }, formatTime(notification.createdAt)),
          fromUser
            ? el("span", { class: "notification-user" }, `@${fromUser.username}`)
            : null,
        ]),
      ]),
      el("div", { class: "notification-actions" }, [
        !notification.read
          ? el(
              "button",
              {
                class: "icon-btn notification-action-btn",
                type: "button",
                aria: { label: "标记为已读" },
                title: "标记为已读",
                onclick: (e) => {
                  e.stopPropagation();
                  markAsRead(notification.id, userId);
                  callbacks.onMarkRead?.(notification.id);
                },
              },
              "✓"
            )
          : null,
        el(
          "button",
          {
            class: "icon-btn notification-action-btn",
            type: "button",
            aria: { label: "删除通知" },
            title: "删除",
            onclick: (e) => {
              e.stopPropagation();
              deleteNotification(notification.id, userId);
              callbacks.onDelete?.(notification.id);
            },
          },
          "✕"
        ),
      ]),
    ]
  );

  item.addEventListener("click", () => {
    if (!notification.read) {
      markAsRead(notification.id, userId);
      callbacks.onMarkRead?.(notification.id);
    }
    callbacks.onClick?.(notification);
  });

  return item;
}

/**
 * 通知列表组件
 * @param {string} userId - 当前用户ID
 * @param {Object} callbacks - 回调函数集合
 * @param {Function} callbacks.onNotificationChange - 通知变化回调
 * @returns {Object} 包含 DOM 元素和方法的对象
 */
export function renderNotificationList(userId, callbacks = {}) {
  const container = el("div", { class: "notification-list-container" }, []);

  const refresh = () => {
    const notifications = getNotificationsByUserId(userId);

    if (notifications.length === 0) {
      container.innerHTML = "";
      container.appendChild(
        el("div", { class: "notification-empty" }, [
          el("div", { class: "notification-empty-icon" }, "📭"),
          el("h3", { class: "notification-empty-title" }, "暂无通知"),
          el("p", { class: "notification-empty-desc" }, "当有人互动时，会在这里显示"),
        ])
      );
      return;
    }

    container.innerHTML = "";
    for (const notification of notifications) {
      container.appendChild(
        renderNotificationItem(notification, userId, {
          onMarkRead: (id) => {
            callbacks.onNotificationChange?.();
          },
          onDelete: (id) => {
            callbacks.onNotificationChange?.();
          },
          onClick: (n) => {
            callbacks.onNotificationChange?.();
          },
        })
      );
    }
  };

  refresh();

  return {
    element: container,
    refresh,
  };
}

/**
 * 通知中心头部组件
 * @param {string} userId - 当前用户ID
 * @param {Object} callbacks - 回调函数集合
 * @returns {HTMLElement} 头部 DOM 元素
 */
export function renderNotificationCenterHeader(userId, callbacks = {}) {
  const header = el("div", { class: "notification-center-header" }, [
    el("div", { class: "notification-title" }, [
      el("h2", {}, "通知中心"),
      el(
        "span",
        { class: "notification-badge", id: "notificationCenterBadge" },
        String(getUnreadCount(userId))
      ),
    ]),
    el("div", { class: "notification-header-actions" }, [
      el(
        "button",
        {
          class: "btn text-btn",
          type: "button",
          onclick: () => {
            markAllAsRead(userId);
            callbacks.onAction?.("markAllRead");
          },
        },
        "全部已读"
      ),
      el(
        "button",
        {
          class: "btn text-btn text-danger",
          type: "button",
          onclick: () => {
            clearAllNotifications(userId);
            callbacks.onAction?.("clearAll");
          },
        },
        "清空全部"
      ),
    ]),
  ]);

  return header;
}

/**
 * 通知中心页面组件
 * @param {string} userId - 当前用户ID
 * @param {Object} callbacks - 回调函数集合
 * @param {Function} [callbacks.onNotificationChange] - 通知变化时的回调
 * @returns {Object} 包含 DOM 元素和方法的对象
 */
export function renderNotificationCenter(userId, callbacks = {}) {
  const container = el("div", { class: "notification-center" }, []);

  const refresh = () => {
    container.innerHTML = "";
    container.appendChild(renderNotificationCenterHeader(userId, {
      onAction: (action) => {
        refresh();
        callbacks.onNotificationChange?.();
      },
    }));

    const newList = renderNotificationList(userId, {
      onNotificationChange: () => {
        refresh();
        callbacks.onNotificationChange?.();
      },
    });
    container.appendChild(newList.element);
  };

  const list = renderNotificationList(userId, {
    onNotificationChange: () => {
      refresh();
      callbacks.onNotificationChange?.();
    },
  });

  const header = renderNotificationCenterHeader(userId, {
    onAction: (action) => {
      refresh();
      callbacks.onNotificationChange?.();
    },
  });

  container.appendChild(header);
  container.appendChild(list.element);

  return {
    element: container,
    refresh,
  };
}

/**
 * 导航栏通知图标组件
 * @param {string} userId - 当前用户ID
 * @param {Function} onClick - 点击回调
 * @returns {Object} 包含 DOM 元素和方法的对象
 */
export function renderNotificationIcon(userId, onClick) {
  const unreadCount = getUnreadCount(userId);

  const iconBtn = el(
    "button",
    {
      class: "notification-icon-btn",
      type: "button",
      aria: { label: "通知中心", haspopup: "dialog" },
      id: "notificationIconBtn",
      onclick: onClick,
    },
    [
      el("span", { class: "notification-icon-emoji" }, "🔔"),
      unreadCount > 0
        ? el("span", { class: "notification-dot-badge" }, String(unreadCount))
        : null,
    ]
  );

  const updateBadge = () => {
    const count = getUnreadCount(userId);
    const existingBadge = iconBtn.querySelector(".notification-dot-badge");
    if (count > 0) {
      if (existingBadge) {
        existingBadge.textContent = String(count);
      } else {
        iconBtn.appendChild(
          el("span", { class: "notification-dot-badge" }, String(count))
        );
      }
    } else if (existingBadge) {
      existingBadge.remove();
    }
  };

  return {
    element: iconBtn,
    updateBadge,
  };
}
