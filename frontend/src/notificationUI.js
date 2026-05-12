import { escapeHtml, formatDate } from "./storage.js";
import { el } from "./ui.js";
import { findUserById, publicUser } from "./db.js";
import { notificationService, NOTIFICATION_TYPES } from "./notificationService.js";

function getNotificationIcon(type) {
  const icons = {
    [NOTIFICATION_TYPES.LIKE]: "❤️",
    [NOTIFICATION_TYPES.BOOKMARK]: "⭐",
    [NOTIFICATION_TYPES.COMMENT]: "💬",
    [NOTIFICATION_TYPES.FOLLOW]: "👤",
    [NOTIFICATION_TYPES.NEW_FOLLOWER]: "🎉",
  };
  return icons[type] || "🔔";
}

function getNotificationText(type, fromUser, content) {
  const userName = fromUser?.displayName || fromUser?.username || "匿名用户";
  const texts = {
    [NOTIFICATION_TYPES.LIKE]: `${userName} 赞了你的故事`,
    [NOTIFICATION_TYPES.BOOKMARK]: `${userName} 收藏了你的故事`,
    [NOTIFICATION_TYPES.COMMENT]: `${userName} 评论了你的故事`,
    [NOTIFICATION_TYPES.FOLLOW]: `${userName} 关注了你`,
    [NOTIFICATION_TYPES.NEW_FOLLOWER]: `${userName} 成为了你的新粉丝`,
  };
  return texts[type] || `${userName} 给你发送了通知`;
}

export function renderNotificationBadge(count) {
  const badge = document.getElementById("notificationBadge");
  if (!badge) return;
  
  badge.textContent = count > 99 ? "99+" : count;
  badge.hidden = count === 0;
  badge.classList.toggle("animate-pulse", count > 0);
}

export function renderNotificationItem(notification, options = {}) {
  const fromUser = publicUser(findUserById(notification.fromUserId));
  const icon = getNotificationIcon(notification.type);
  const text = getNotificationText(notification.type, fromUser, notification.content);
  
  const avatar = fromUser?.avatarDataUrl
    ? `<img class="notification-avatar" src="${fromUser.avatarDataUrl}" alt="" />`
    : `<div class="notification-avatar notification-avatar--placeholder">${
        fromUser?.displayName?.[0]?.toUpperCase() || "?"
      }</div>`;

  const item = el(
    "div",
    {
      class: `notification-item ${notification.isRead ? "is-read" : "is-unread"}`,
      dataset: { id: notification.id },
      onclick: () => {
        if (!notification.isRead) {
          notificationService.markAsRead(notification.id);
        }
        if (options.onClick) {
          options.onClick(notification);
        }
      },
    },
    [
      el("div", { class: "notification-icon" }, icon),
      el("div", { class: "notification-avatar-wrap", html: avatar }),
      el("div", { class: "notification-content" }, [
        el("p", { class: "notification-text" }, text),
        notification.content && notification.type === NOTIFICATION_TYPES.COMMENT
          ? el("p", { class: "notification-quote" }, `"${escapeHtml(notification.content)}"`)
          : null,
        el("span", { class: "notification-time" }, formatDate(notification.createdAt)),
      ]),
      !notification.isRead ? el("div", { class: "notification-dot" }) : null,
      el(
        "button",
        {
          class: "notification-delete",
          type: "button",
          aria: { label: "删除通知" },
          onclick: (e) => {
            e.stopPropagation();
            notificationService.delete(notification.id);
            if (options.onDelete) {
              options.onDelete(notification.id);
            }
          },
        },
        "✕"
      ),
    ]
  );

  return item;
}

export function renderNotificationList(notifications, options = {}) {
  const list = el("div", { class: "notification-list" });

  if (!notifications.length) {
    list.appendChild(
      el("div", { class: "notification-empty" }, [
        el("div", { class: "notification-empty-icon" }, "🔔"),
        el("p", { class: "notification-empty-text" }, "暂无通知"),
        el("p", { class: "notification-empty-desc" }, "当有人点赞、评论或关注你时，会在这里显示"),
      ])
    );
    return list;
  }

  notifications.forEach((notification) => {
    list.appendChild(
      renderNotificationItem(notification, {
        onClick: options.onNotificationClick,
        onDelete: options.onNotificationDelete,
      })
    );
  });

  return list;
}

export function renderNotificationCenter(userId, options = {}, notifications = null) {
  const container = el("div", { class: "notification-center" });

  const header = el("div", { class: "notification-header" }, [
    el("h2", { class: "notification-title" }, "通知中心"),
    el("div", { class: "notification-actions" }, [
      el(
        "button",
        {
          class: "btn text-btn",
          type: "button",
          onclick: () => {
            notificationService.markAllAsRead(userId);
            if (options.onMarkAllRead) {
              options.onMarkAllRead();
            }
          },
        },
        "全部已读"
      ),
      el(
        "button",
        {
          class: "btn text-btn danger",
          type: "button",
          onclick: () => {
            notificationService.clearAll(userId);
            if (options.onClearAll) {
              options.onClearAll();
            }
          },
        },
        "清空通知"
      ),
    ]),
  ]);

  const tabs = el("div", { class: "notification-tabs" }, [
    el(
      "button",
      {
        class: "notification-tab",
        type: "button",
        dataset: { tab: "all" },
        onclick: () => options.onTabChange?.("all"),
      },
      "全部"
    ),
    el(
      "button",
      {
        class: "notification-tab",
        type: "button",
        dataset: { tab: "unread" },
        onclick: () => options.onTabChange?.("unread"),
      },
      "未读"
    ),
  ]);

  const listContainer = el("div", { class: "notification-list-container" });
  const finalNotifications = notifications || notificationService.getNotifications(userId);
  listContainer.appendChild(
    renderNotificationList(finalNotifications, {
      onNotificationClick: options.onNotificationClick,
      onNotificationDelete: options.onNotificationDelete,
    })
  );

  container.appendChild(header);
  container.appendChild(tabs);
  container.appendChild(listContainer);

  return container;
}

export function renderNotificationToast(notification) {
  const fromUser = publicUser(findUserById(notification.fromUserId));
  const icon = getNotificationIcon(notification.type);
  const text = getNotificationText(notification.type, fromUser, notification.content);

  const toast = el("div", { class: "notification-toast", role: "alert" }, [
    el("div", { class: "notification-toast-icon" }, icon),
    el("div", { class: "notification-toast-content" }, [
      el("p", { class: "notification-toast-title" }, text),
      notification.content && notification.type === NOTIFICATION_TYPES.COMMENT
        ? el("p", { class: "notification-toast-desc" }, `"${escapeHtml(notification.content)}"`)
        : null,
    ]),
  ]);

  const root = document.getElementById("toastRoot");
  if (root) {
    root.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("show"));
    setTimeout(() => {
      toast.classList.remove("show");
      toast.addEventListener("transitionend", () => toast.remove());
    }, 4000);
  }

  return toast;
}

export class NotificationUI {
  constructor(userId) {
    this.userId = userId;
    this.currentTab = "all";
    this.container = null;
    this.unsubscribeListeners = [];
  }

  init() {
    this.setupBadgeListener();
    this.setupNewNotificationListener();
    this.updateBadge();
  }

  setupBadgeListener() {
    const unsubscribe = notificationService.addUnreadCountListener((count) => {
      renderNotificationBadge(count);
    });
    this.unsubscribeListeners.push(unsubscribe);
  }

  setupNewNotificationListener() {
    const unsubscribe = notificationService.addListener("new", (notification) => {
      renderNotificationToast(notification);
      this.updateBadge();
    });
    this.unsubscribeListeners.push(unsubscribe);
  }

  updateBadge() {
    const count = notificationService.getUnreadCount(this.userId);
    renderNotificationBadge(count);
  }

  renderCenter(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    this.container = container;
    this.refreshCenter();

    const updateUnsubscribe = notificationService.addUnreadCountListener(() => {
      this.refreshCenter();
    });
    this.unsubscribeListeners.push(updateUnsubscribe);

    const deleteUnsubscribe = notificationService.addListener("deleted", () => {
      this.refreshCenter();
    });
    this.unsubscribeListeners.push(deleteUnsubscribe);

    const clearedUnsubscribe = notificationService.addListener("cleared", () => {
      this.refreshCenter();
    });
    this.unsubscribeListeners.push(clearedUnsubscribe);
  }

  refreshCenter() {
    if (!this.container) return;

    let notifications = notificationService.getNotifications(this.userId);
    if (this.currentTab === "unread") {
      notifications = notifications.filter((n) => !n.isRead);
    }

    this.container.innerHTML = "";
    const center = renderNotificationCenter(
      this.userId,
      {
        onTabChange: (tab) => {
          this.currentTab = tab;
          this.refreshCenter();
        },
        onMarkAllRead: () => {
          this.refreshCenter();
        },
        onClearAll: () => {
          this.refreshCenter();
        },
        onNotificationClick: (notification) => {
          this.handleNotificationClick(notification);
        },
        onNotificationDelete: () => {
          this.refreshCenter();
        },
      },
      notifications
    );

    this.container.appendChild(center);

    const tabs = this.container.querySelectorAll(".notification-tab");
    tabs.forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.tab === this.currentTab);
    });
  }

  handleNotificationClick(notification) {
    if (notification.storyId) {
      location.hash = "#/s/" + notification.storyId;
    } else if (notification.fromUserId) {
      location.hash = "#/u/" + notification.fromUserId;
    }
  }

  destroy() {
    this.unsubscribeListeners.forEach((unsubscribe) => unsubscribe());
    this.unsubscribeListeners = [];
    this.container = null;
  }
}
