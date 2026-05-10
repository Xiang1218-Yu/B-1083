import { el } from "./ui.js";
import { escapeHtml, formatDate } from "./storage.js";
import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
  TYPE_LABELS,
  TYPE_ICONS,
  NOTIFICATION_TYPES,
} from "./notificationStore.js";
import { findUserById, publicUser } from "./db.js";

export function renderBellButton(userId) {
  const unread = getUnreadCount(userId);
  const btn = el("button", {
    id: "notificationBellBtn",
    class: "bell-btn",
    type: "button",
    aria: { label: "通知" },
    onclick: () => toggleDropdown(userId),
  }, [
    el("span", { class: "bell-icon" }, "🔔"),
    unread > 0
      ? el("span", { class: "bell-badge" }, unread > 99 ? "99+" : String(unread))
      : null,
  ]);
  return btn;
}

let dropdownVisible = false;

function toggleDropdown(userId) {
  dropdownVisible = !dropdownVisible;
  const dropdown = document.getElementById("notificationDropdown");
  if (!dropdown) return;
  if (dropdownVisible) {
    dropdown.hidden = false;
    dropdown.innerHTML = "";
    dropdown.appendChild(renderDropdownContent(userId));
  } else {
    dropdown.hidden = true;
  }
}

export function closeDropdown() {
  dropdownVisible = false;
  const dropdown = document.getElementById("notificationDropdown");
  if (dropdown) dropdown.hidden = true;
}

export function refreshBellBadge(userId) {
  const btn = document.getElementById("notificationBellBtn");
  if (!btn) return;
  const unread = getUnreadCount(userId);
  const existing = btn.querySelector(".bell-badge");
  if (existing) existing.remove();
  if (unread > 0) {
    btn.appendChild(
      el("span", { class: "bell-badge" }, unread > 99 ? "99+" : String(unread))
    );
  }
}

function renderDropdownContent(userId) {
  const notifications = getNotifications(userId).slice(0, 10);
  const unread = getUnreadCount(userId);
  const container = el("div", { class: "notif-dropdown-inner" }, []);

  const header = el("div", { class: "notif-dropdown-header" }, [
    el("span", { class: "notif-dropdown-title" }, "通知"),
    unread > 0
      ? el(
          "button",
          {
            class: "notif-mark-read-btn",
            type: "button",
            onclick: () => {
              markAllAsRead(userId);
              refreshDropdown(userId);
              refreshBellBadge(userId);
            },
          },
          "全部已读"
        )
      : null,
  ]);
  container.appendChild(header);

  if (!notifications.length) {
    container.appendChild(
      el("div", { class: "notif-empty" }, "暂无通知")
    );
    return container;
  }

  const list = el("div", { class: "notif-dropdown-list" }, []);
  for (const n of notifications) {
    list.appendChild(renderNotificationItem(n, userId, true));
  }
  container.appendChild(list);

  const footer = el("div", { class: "notif-dropdown-footer" }, [
    el(
      "a",
      {
        class: "notif-view-all",
        href: "#/notifications",
        onclick: () => closeDropdown(),
      },
      "查看全部通知"
    ),
  ]);
  container.appendChild(footer);

  return container;
}

function refreshDropdown(userId) {
  const dropdown = document.getElementById("notificationDropdown");
  if (!dropdown || dropdown.hidden) return;
  dropdown.innerHTML = "";
  dropdown.appendChild(renderDropdownContent(userId));
}

function renderNotificationItem(notification, userId, compact = false) {
  const fromUser = publicUser(findUserById(notification.fromUserId));
  const icon = TYPE_ICONS[notification.type] || "ℹ️";
  const label = TYPE_LABELS[notification.type] || "通知";
  const displayName = fromUser?.displayName || "某用户";

  let desc = "";
  if (notification.type === NOTIFICATION_TYPES.LIKE) {
    desc = `${displayName} 赞了你的故事`;
  } else if (notification.type === NOTIFICATION_TYPES.BOOKMARK) {
    desc = `${displayName} 收藏了你的故事`;
  } else if (notification.type === NOTIFICATION_TYPES.COMMENT) {
    desc = `${displayName} 评论了你的故事`;
  } else if (notification.type === NOTIFICATION_TYPES.FOLLOW) {
    desc = `${displayName} 关注了你`;
  }

  const item = el(
    "div",
    {
      class: `notif-item${notification.read ? "" : " notif-item--unread"}`,
      onclick: () => {
        if (!notification.read) {
          markAsRead(notification.id);
          refreshDropdown(userId);
          refreshBellBadge(userId);
        }
        if (notification.storyId) {
          closeDropdown();
          location.hash = "#/s/" + notification.storyId;
        }
      },
    },
    [
      el("span", { class: "notif-item-icon" }, icon),
      el("div", { class: "notif-item-body" }, [
        el("p", { class: "notif-item-desc" }, desc),
        notification.storyTitle
          ? el("p", { class: "notif-item-story" }, escapeHtml(notification.storyTitle))
          : null,
        notification.commentBody
          ? el("p", { class: "notif-item-comment" }, `"${escapeHtml(notification.commentBody)}"`)
          : null,
        compact
          ? null
          : el("span", { class: "notif-item-time" }, formatDate(notification.createdAt)),
      ]),
      el("button", {
        class: "notif-item-delete",
        type: "button",
        aria: { label: "删除" },
        onclick: (e) => {
          e.stopPropagation();
          deleteNotification(notification.id);
          refreshDropdown(userId);
          refreshBellBadge(userId);
        },
      }, "✕"),
    ]
  );
  return item;
}

export function renderNotificationCenter(userId) {
  const notifications = getNotifications(userId);
  const unread = getUnreadCount(userId);

  const section = el("div", { class: "notif-center" }, []);

  const header = el("div", { class: "notif-center-header" }, [
    el("h2", { class: "notif-center-title" }, "通知中心"),
    el("div", { class: "notif-center-actions" }, [
      unread > 0
        ? el(
            "button",
            {
              class: "btn",
              type: "button",
              onclick: () => {
                markAllAsRead(userId);
                refreshNotificationCenter(userId);
                refreshBellBadge(userId);
              },
            },
            "全部标记已读"
          )
        : null,
      notifications.length > 0
        ? el(
            "button",
            {
              class: "btn danger",
              type: "button",
              onclick: () => {
                clearAllNotifications(userId);
                refreshNotificationCenter(userId);
                refreshBellBadge(userId);
              },
            },
            "清空通知"
          )
        : null,
    ]),
  ]);
  section.appendChild(header);

  const filterBar = el("div", { class: "notif-filter-bar" }, [
    renderFilterChip("全部", null, userId),
    renderFilterChip("❤️ 点赞", NOTIFICATION_TYPES.LIKE, userId),
    renderFilterChip("⭐ 收藏", NOTIFICATION_TYPES.BOOKMARK, userId),
    renderFilterChip("💬 评论", NOTIFICATION_TYPES.COMMENT, userId),
    renderFilterChip("👤 关注", NOTIFICATION_TYPES.FOLLOW, userId),
  ]);
  section.appendChild(filterBar);

  const listContainer = el("div", {
    id: "notifCenterList",
    class: "notif-center-list",
  }, []);

  renderNotificationList(listContainer, notifications, userId);
  section.appendChild(listContainer);

  return section;
}

let currentFilter = null;

function renderFilterChip(label, type, userId) {
  const isActive = currentFilter === type;
  return el(
    "button",
    {
      class: `notif-filter-chip${isActive ? " active" : ""}`,
      type: "button",
      onclick: () => {
        currentFilter = type;
        refreshNotificationCenter(userId);
      },
    },
    label
  );
}

function renderNotificationList(container, notifications, userId) {
  container.innerHTML = "";
  const filtered = currentFilter
    ? notifications.filter((n) => n.type === currentFilter)
    : notifications;

  if (!filtered.length) {
    container.appendChild(
      el("div", { class: "notif-empty notif-empty--center" }, [
        el("div", { class: "notif-empty-icon" }, "📭"),
        el("p", {}, currentFilter ? "该类型暂无通知" : "暂无通知"),
      ])
    );
    return;
  }

  for (const n of filtered) {
    container.appendChild(renderNotificationItem(n, userId, false));
  }
}

function refreshNotificationCenter(userId) {
  const container = document.getElementById("notifCenterList");
  if (!container) return;
  const notifications = getNotifications(userId);
  const parent = container.closest(".notif-center");
  if (!parent) return;

  parent.innerHTML = "";
  parent.appendChild(renderNotificationCenter(userId));
}

export function renderNotificationToast(payload) {
  const icon = TYPE_ICONS[payload.type] || "ℹ️";
  const label = TYPE_LABELS[payload.type] || "通知";
  const fromUser = publicUser(findUserById(payload.fromUserId));
  const displayName = fromUser?.displayName || "某用户";

  let desc = "";
  if (payload.type === NOTIFICATION_TYPES.LIKE) {
    desc = `${displayName} 赞了你的故事`;
  } else if (payload.type === NOTIFICATION_TYPES.BOOKMARK) {
    desc = `${displayName} 收藏了你的故事`;
  } else if (payload.type === NOTIFICATION_TYPES.COMMENT) {
    desc = `${displayName} 评论了你`;
  } else if (payload.type === NOTIFICATION_TYPES.FOLLOW) {
    desc = `${displayName} 关注了你`;
  }

  const toastRoot = document.getElementById("toastRoot");
  if (!toastRoot) return null;

  const node = el("div", { class: "toast notif-toast", role: "status" }, [
    el("div", { class: "toast-icon" }, icon),
    el("div", { class: "toast-content" }, [
      el("p", { class: "toast-title" }, label),
      el("p", { class: "toast-desc" }, desc),
    ]),
  ]);
  toastRoot.appendChild(node);

  requestAnimationFrame(() => {
    node.classList.add("show");
  });

  setTimeout(() => {
    node.classList.remove("show");
    node.addEventListener("transitionend", () => node.remove());
  }, 3600);

  return node;
}
