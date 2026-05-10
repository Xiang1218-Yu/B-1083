import "./styles.css";

import {
  CATEGORIES,
  ensureSeedData,
  listStories,
  getSession,
  clearSession,
  findUserById,
  publicUser,
  register,
  login,
  updateProfile,
  createStory,
  toggleLike,
  toggleBookmark,
  addComment,
  deleteComment,
  followUser,
  getDraft,
  setDraft,
  clearDraft,
  getPrefs,
  setPrefs,
} from "./db.js";
import { compressImageToDataUrl } from "./crypto.js";
import { debounce, escapeHtml } from "./storage.js";
import { normalizeTags, snippetFromText } from "./format.js";
import { el, toast, renderStoryCard, renderMiniCard, mountLazyImages, confirmDialog } from "./ui.js";
import {
  renderNotificationCenter,
  renderNotificationIcon,
} from "./notificationComponents.js";
import { mockWebSocket, NOTIFICATION_TYPES } from "./mockWebSocket.js";

const seedReady = ensureSeedData();

const dom = {
  landing: document.getElementById("landingPage"),
  app: document.getElementById("app"),
  landingAuthForm: document.getElementById("landingAuthForm"),
  landingInputs: document.getElementById("landingInputs"),
  sidebar: document.getElementById("leftSidebar"),
  navCategoryBtn: document.getElementById("navCategoryBtn"),
  categoryMenu: document.getElementById("categoryMenu"),
  tagList: document.getElementById("tagList"),
  hotList: document.getElementById("hotList"),
  feed: document.getElementById("feed"),
  pagination: document.getElementById("pagination"),
  empty: document.getElementById("emptyState"),
  emptyComposeBtn: document.getElementById("emptyComposeBtn"),
  pageTitle: document.getElementById("pageTitle"),
  heroSection: document.getElementById("heroSection"),
  sortNew: document.getElementById("sortNew"),
  sortHot: document.getElementById("sortHot"),
  sortFollow: document.getElementById("sortFollow"),
  recCards: document.getElementById("recCards"),
  year: document.getElementById("year"),
  userBtn: document.getElementById("userBtn"),
  composeBtn: document.getElementById("composeBtn"),
  searchForm: document.getElementById("searchForm"),
  searchInput: document.getElementById("searchInput"),
  authDialog: document.getElementById("authDialog"),
  authTitle: document.getElementById("authTitle"),
  authBody: document.getElementById("authBody"),
  authHint: document.getElementById("authHint"),
  authSubmit: document.getElementById("authSubmit"),
  tabLogin: document.getElementById("tabLogin"),
  tabRegister: document.getElementById("tabRegister"),
  profileDialog: document.getElementById("profileDialog"),
  profileBody: document.getElementById("profileBody"),
  profileSaveBtn: document.getElementById("profileSaveBtn"),
  logoutBtn: document.getElementById("logoutBtn"),
  composerDialog: document.getElementById("composerDialog"),
  storyTitle: document.getElementById("storyTitle"),
  storyCategory: document.getElementById("storyCategory"),
  storyContent: document.getElementById("storyContent"),
  storyTags: document.getElementById("storyTags"),
  storyImages: document.getElementById("storyImages"),
  imagePreview: document.getElementById("imagePreview"),
  draftBadge: document.getElementById("draftBadge"),
  clearDraftBtn: document.getElementById("clearDraftBtn"),
  storySubmitBtn: document.getElementById("storySubmitBtn"),
  notificationIconContainer: document.getElementById("notificationIconContainer"),
};

dom.year.textContent = String(new Date().getFullYear());

const state = {
  filterCategory: null,
  filterTag: null,
  search: "",
  sort: "new",
  route: { name: "home" },
  recSeed: 0,
  page: 1,
  pageSize: 3,
};

// 通知系统全局状态
let notificationIconComponent = null;
let notificationCenterComponent = null;

function viewer() {
  const s = getSession();
  if (!s?.userId) return null;
  return publicUser(findUserById(s.userId));
}

function requireLogin() {
  const u = viewer();
  if (u) return u;
  dom.landing.dataset.mode = "login";
  renderLoginPage();
  throw new Error("需要登录");
}

function parseHash() {
  const raw = location.hash || "#/";
  const path = raw.replace(/^#/, "");
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) return { name: "home" };
  if (parts[0] === "hot") return { name: "hot" };
  if (parts[0] === "notifications") return { name: "notifications" };
  if (parts[0] === "u" && parts[1]) return { name: "user", userId: parts[1] };
  if (parts[0] === "s" && parts[1]) return { name: "story", storyId: parts[1] };
  if (parts[0] === "about") return { name: "about" };
  if (parts[0] === "privacy") return { name: "privacy" };
  if (parts[0] === "help") return { name: "help" };
  return { name: "home" };
}

function buildStoryUrl(storyId) {
  const u = new URL(location.href);
  u.hash = "#/s/" + storyId;
  return u.toString();
}

async function copyText(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "true");
  ta.style.position = "fixed";
  ta.style.top = "-1000px";
  ta.style.left = "-1000px";
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand("copy");
  ta.remove();
  return Boolean(ok);
}

async function shareStoryLink({ storyId, title }) {
  const url = buildStoryUrl(storyId);
  if (navigator.share) {
    try {
      await navigator.share({ title: title || "微光故事", url });
      return;
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
  }
  try {
    await copyText(url);
    toast({ title: "链接已复制", desc: url });
  } catch (e) {
    toast({ title: "复制失败", desc: e?.message || "请手动复制链接。" });
  }
}

function setRoute(route) {
  state.route = route;

  if (route.name === "home") {
    state.filterCategory = null;
    state.filterTag = null;
    state.search = "";
    if (dom.searchInput) dom.searchInput.value = "";
    state.sort = "new";
    state.page = 1;
  }

  if (route.name === "hot") {
    state.filterCategory = null;
    state.filterTag = null;
    state.search = "";
    if (dom.searchInput) dom.searchInput.value = "";
    state.sort = "hot";
    state.page = 1;
  }

  if (route.name === "story" && route.storyId) {
    state.filterCategory = null;
    state.filterTag = null;
    state.search = "";
    if (dom.searchInput) dom.searchInput.value = "";
    const me = viewer();
    const stories = listStories();
    const all = filteredStories({
      stories,
      filterCategory: null,
      filterTag: null,
      search: "",
      sort: state.sort,
      viewer: me,
    });
    const idx = all.findIndex((s) => s.id === route.storyId);
    if (idx >= 0) state.page = Math.floor(idx / state.pageSize) + 1;
  }

  render();
  if (route.name === "home" || route.name === "hot") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (route.name === "story") {
    window.setTimeout(() => {
      const el = document.getElementById(route.storyId);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      el?.animate([{ boxShadow: "var(--shadow-sm)" }, { boxShadow: "0 0 0 6px rgba(22,93,255,0.16)" }, { boxShadow: "var(--shadow-sm)" }], {
        duration: 900,
        easing: "ease",
      });
    }, 80);
  }
}

function scoreStory(s) {
  const likes = s.likes?.length || 0;
  const c = s.comments?.length || 0;
  const b = s.bookmarks?.length || 0;
  const ageHours = (Date.now() - new Date(s.createdAt).getTime()) / (1000 * 60 * 60);
  const freshness = Math.max(0.2, 1.6 - ageHours / 48);
  return (likes + c * 2 + b * 3) * freshness + (s.images?.length ? 0.35 : 0);
}

function computeHot(stories) {
  return [...stories].sort((a, b) => scoreStory(b) - scoreStory(a)).slice(0, 6);
}

function computeTagCounts(stories) {
  const m = new Map();
  for (const s of stories) {
    for (const t of s.tags || []) m.set(t, (m.get(t) || 0) + 1);
  }
  return m;
}

function computeCategories(stories) {
  const m = new Map();
  for (const c of CATEGORIES) m.set(c, 0);
  for (const s of stories) m.set(s.category, (m.get(s.category) || 0) + 1);
  return m;
}

function filteredStories({ stories, filterCategory, filterTag, search, sort, viewer }) {
  let out = stories;
  if (filterCategory) out = out.filter((s) => s.category === filterCategory);
  if (filterTag) out = out.filter((s) => (s.tags || []).includes(filterTag));

  const q = String(search || "").trim().toLowerCase();
  if (q) {
    out = out.filter((s) => {
      const author = publicUser(findUserById(s.userId));
      const hay = `${s.title} ${s.content} ${(s.tags || []).join(" ")} ${author?.displayName || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }

  if (sort === "new") out = [...out].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (sort === "hot") out = [...out].sort((a, b) => scoreStory(b) - scoreStory(a));
  if (sort === "follow") {
    if (!viewer) out = [];
    else {
      const me = findUserById(viewer.id);
      const following = new Set(me?.following || []);
      out = out.filter((s) => following.has(s.userId));
    }
  }

  return out;
}

function setFilter({ category = state.filterCategory, tag = state.filterTag, search = state.search } = {}) {
  state.filterCategory = category;
  state.filterTag = tag;
  state.search = search;
  state.page = 1;
  if (!["home", "hot"].includes(state.route.name)) {
    location.hash = "#/";
    return;
  }
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openAuth(mode) {
  dom.authDialog.returnValue = "";
  dom.authDialog.dataset.mode = mode;
  dom.tabLogin.setAttribute("aria-selected", String(mode === "login"));
  dom.tabRegister.setAttribute("aria-selected", String(mode === "register"));
  dom.authTitle.textContent = mode === "login" ? "登录" : "注册";
  dom.authHint.textContent =
    mode === "login" ? "也可以用邮箱登录。密码仅在本地保存哈希值。" : "注册信息仅存储在本地浏览器。";

  if (mode === "login") {
    dom.authBody.innerHTML = `
      <label class="field">
        <span class="field-label">用户名或邮箱</span>
        <input id="authIdentifier" class="input" autocomplete="username" required />
      </label>
      <label class="field">
        <span class="field-label">密码</span>
        <input id="authPassword" class="input" type="password" autocomplete="current-password" required />
      </label>
      <p class="hint">提示：此演示为本地存储版本，请勿用于真实密码。</p>
    `;
  } else {
    dom.authBody.innerHTML = `
      <label class="field">
        <span class="field-label">用户名</span>
        <input id="authUsername" class="input" autocomplete="username" required />
      </label>
      <label class="field">
        <span class="field-label">邮箱</span>
        <input id="authEmail" class="input" type="email" autocomplete="email" required />
      </label>
      <label class="field">
        <span class="field-label">密码（至少 6 位）</span>
        <input id="authPassword" class="input" type="password" autocomplete="new-password" required />
      </label>
    `;
  }

  dom.authDialog.showModal();
  const first = dom.authDialog.querySelector("input");
  first?.focus();
}

function openProfileDialog(userId) {
  const me = viewer();
  if (!me) {
    dom.landing.dataset.mode = "login";
    renderLoginPage();
    return;
  }

  const u = publicUser(findUserById(userId || me.id));
  if (!u) {
    toast({ title: "用户不存在", desc: "该用户可能已被删除。" });
    return;
  }

  const isMe = me.id === u.id;
  const meFull = findUserById(me.id);
  const following = new Set(meFull?.following || []);
  const isFollowing = !isMe && following.has(u.id);

  const avatar = u.avatarDataUrl
    ? `<img class="profile-avatar" src="${u.avatarDataUrl}" alt="" />`
    : `<div class="profile-avatar profile-avatar--placeholder">ST</div>`;

  dom.profileBody.innerHTML = `
    <section class="profile-top">
      ${avatar}
      <div class="profile-main">
        <div class="profile-row">
          <div class="profile-ident">
            <div class="profile-name">${escapeHtml(u.displayName)}</div>
            <div class="profile-handle">@${escapeHtml(u.username)}</div>
          </div>
          ${
            isMe
              ? ""
              : `<button id="followBtn" class="btn primary" type="button" aria-pressed="${isFollowing}">${
                  isFollowing ? "已关注" : "关注"
                }</button>`
          }
        </div>
        <p class="profile-bio">${escapeHtml(u.bio || "这个人还没有写简介。")}</p>
      </div>
    </section>
    ${
      isMe
        ? `
        <section class="profile-edit">
          <div class="grid-2">
            <label class="field">
              <span class="field-label">显示名称</span>
              <input id="pfDisplayName" class="input" value="${escapeHtml(u.displayName)}" maxlength="24" />
            </label>
            <label class="field">
              <span class="field-label">头像</span>
              <input id="pfAvatar" class="input-file" type="file" accept="image/*" />
            </label>
          </div>
          <label class="field">
            <span class="field-label">简介</span>
            <textarea id="pfBio" class="textarea" rows="4" maxlength="160" placeholder="一句话介绍自己…">${escapeHtml(
              u.bio,
            )}</textarea>
          </label>
        </section>
      `
        : ""
    }
  `;

  if (!isMe) {
    dom.profileSaveBtn.style.display = "none";
    dom.logoutBtn.style.display = "none";
  } else {
    dom.profileSaveBtn.style.display = "";
    dom.logoutBtn.style.display = "";
  }

  dom.profileDialog.dataset.userId = u.id;
  dom.profileDialog.showModal();

  if (!isMe) {
    dom.profileBody.querySelector("#followBtn")?.addEventListener("click", () => {
      try {
        const me2 = requireLogin();
        const meFull2 = findUserById(me2.id);
        const following2 = new Set(meFull2?.following || []);
        const on = !following2.has(u.id);
        followUser(me2.id, u.id, on);
        // 如果是新关注（取消关注不通知），发送关注通知
        if (on) {
          mockWebSocket.pushNotification({
            type: NOTIFICATION_TYPES.FOLLOW,
            toUserId: u.id,
            fromUserId: me2.id,
          });
          // 同时也发送新粉丝通知
          mockWebSocket.pushNotification({
            type: NOTIFICATION_TYPES.NEW_FOLLOWER,
            toUserId: u.id,
            fromUserId: me2.id,
          });
        }
        toast({ title: on ? "已关注" : "已取消关注", desc: on ? `将优先看到 ${u.displayName} 的更新。` : "" });
        dom.profileDialog.close();
        render();
      } catch (e) {
        toast({ title: "操作失败", desc: e.message });
      }
    });
  }
}

function openComposer() {
  const me = requireLogin();
  dom.composerDialog.dataset.userId = me.id;
  dom.storyCategory.innerHTML = CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join(
    "",
  );
  dom.imagePreview.innerHTML = "";
  dom.storyImages.value = "";

  const draft = getDraft();
  if (draft?.userId === me.id) {
    dom.storyTitle.value = draft.title || "";
    dom.storyCategory.value = draft.category || CATEGORIES[0];
    dom.storyContent.value = draft.content || "";
    dom.storyTags.value = draft.tags || "";
    renderImagePreview(draft.images || []);
    dom.composerDialog.dataset.images = JSON.stringify(draft.images || []);
    dom.draftBadge.hidden = false;
  } else {
    dom.storyTitle.value = "";
    dom.storyCategory.value = CATEGORIES[0];
    dom.storyContent.value = "";
    dom.storyTags.value = "";
    dom.composerDialog.dataset.images = JSON.stringify([]);
    dom.draftBadge.hidden = true;
  }

  clearComposerNotice();
  dom.composerDialog.showModal();
  dom.storyTitle.focus();
}

let composerNoticeTimer = null;
function setComposerNotice({ title, desc, kind = "info", timeoutMs = 2600 } = {}) {
  const el = dom.composerDialog.querySelector("#composerNotice");
  if (!el) return;
  window.clearTimeout(composerNoticeTimer);
  el.dataset.kind = kind;
  el.textContent = desc ? `${title}：${desc}` : title || "";
  el.hidden = !el.textContent;
  if (!el.hidden && timeoutMs) {
    composerNoticeTimer = window.setTimeout(() => clearComposerNotice(), timeoutMs);
  }
}

function clearComposerNotice() {
  const el = dom.composerDialog.querySelector("#composerNotice");
  if (!el) return;
  window.clearTimeout(composerNoticeTimer);
  el.textContent = "";
  el.hidden = true;
  el.dataset.kind = "info";
}

function renderImagePreview(images) {
  dom.imagePreview.innerHTML = "";
  images.slice(0, 6).forEach((src, idx) => {
    const tile = el("div", { class: "preview-tile" }, [
      el("img", { src, alt: `预览 ${idx + 1}` }),
      el(
        "button",
        {
          type: "button",
          aria: { label: "移除图片" },
          onclick: () => {
            const current = JSON.parse(dom.composerDialog.dataset.images || "[]");
            current.splice(idx, 1);
            dom.composerDialog.dataset.images = JSON.stringify(current);
            renderImagePreview(current);
            queueDraftSave();
          },
        },
        "✕",
      ),
    ]);
    dom.imagePreview.appendChild(tile);
  });
}

const queueDraftSave = debounce(() => {
  const me = viewer();
  if (!me) return;
  if (!dom.composerDialog.open) return;
  const images = JSON.parse(dom.composerDialog.dataset.images || "[]");
  const draft = {
    userId: me.id,
    title: dom.storyTitle.value,
    category: dom.storyCategory.value,
    content: dom.storyContent.value,
    tags: dom.storyTags.value,
    images,
    updatedAt: new Date().toISOString(),
  };
  setDraft(draft);
  dom.draftBadge.hidden = false;
}, 300);

function applyTool(tool) {
  const textarea = dom.storyContent;
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const before = textarea.value.slice(0, start);
  const selected = textarea.value.slice(start, end);
  const after = textarea.value.slice(end);

  let insert = "";
  let cursorShift = 0;
  if (tool === "bold") {
    insert = `**${selected || "加粗"}**`;
    cursorShift = selected ? 4 : 2;
  } else if (tool === "italic") {
    insert = `*${selected || "斜体"}*`;
    cursorShift = selected ? 2 : 1;
  } else if (tool === "quote") {
    const lines = (selected || "引用内容").split("\n").map((l) => `> ${l}`);
    insert = lines.join("\n");
    cursorShift = 0;
  } else if (tool === "ul") {
    const lines = (selected || "列表项").split("\n").map((l) => `- ${l}`);
    insert = lines.join("\n");
    cursorShift = 0;
  } else if (tool === "h2") {
    insert = `## ${selected || "小标题"}`;
    cursorShift = 0;
  }

  textarea.value = before + insert + after;
  const newPos = start + insert.length - cursorShift;
  textarea.setSelectionRange(newPos, newPos);
  textarea.focus();
  queueDraftSave();
}

function renderLoginPage() {
  dom.app.hidden = true;
  dom.landing.hidden = false;
  
  const mode = dom.landing.dataset.mode || "login";
  const btns = dom.landing.querySelectorAll(".seg-btn");
  btns.forEach(b => b.setAttribute("aria-selected", b.dataset.mode === mode));

  if (mode === "login") {
      dom.landingInputs.innerHTML = `
        <input name="identifier" class="input input-lg" placeholder="用户名或邮箱" required autocomplete="username" />
        <input name="password" class="input input-lg" type="password" placeholder="密码" required autocomplete="current-password" />
        <div class="demo-account-hint">
          <p><strong>测试账号：</strong> seed@example.com</p>
        </div>
      `;
    } else {
    dom.landingInputs.innerHTML = `
      <input name="username" class="input input-lg" placeholder="用户名" required autocomplete="username" />
      <input name="email" class="input input-lg" type="email" placeholder="邮箱" required autocomplete="email" />
      <input name="password" class="input input-lg" type="password" placeholder="密码（至少6位）" required autocomplete="new-password" />
    `;
  }
}

dom.landing.querySelectorAll(".seg-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    dom.landing.dataset.mode = btn.dataset.mode;
    renderLoginPage();
  });
});

dom.landingAuthForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const mode = dom.landing.dataset.mode || "login";
  const formData = new FormData(e.target);
  
  try {
    await seedReady;
    let user;
    if (mode === "login") {
      user = await login({ identifier: formData.get("identifier"), password: formData.get("password") });
      toast({ title: "登录成功" });
    } else {
      user = await register({ 
        username: formData.get("username"), 
        email: formData.get("email"), 
        password: formData.get("password") 
      });
      toast({ title: "注册成功" });
    }
    // 登录/注册成功后连接 WebSocket
    if (user) {
      mockWebSocket.connect(user.id);
    }
    render();
  } catch (err) {
    toast({ title: "操作失败", desc: err.message });
  }
});

function render() {
  const me = viewer();
  
  // 强制登录逻辑：如果是首页且未登录，显示全屏登录页
  if (!me && !["about", "privacy", "help"].includes(state.route.name)) {
    renderLoginPage();
    return;
  }

  dom.app.hidden = false;
  dom.landing.hidden = true;

  const homeNav = dom.sidebar.querySelector('a.nav-item[href="#/"]');
  const hotNav = dom.sidebar.querySelector('a.nav-item[href="#/hot"]');
  homeNav?.classList.remove("active");
  hotNav?.classList.remove("active");
  if (state.route.name === "hot") hotNav?.classList.add("active");
  else if (state.route.name === "home") homeNav?.classList.add("active");

  // 更新用户信息区
  if (me) {
    dom.userBtn.style.backgroundImage = me.avatarDataUrl ? `url(${me.avatarDataUrl})` : "none";
    dom.userBtn.textContent = me.avatarDataUrl ? "" : me.displayName[0].toUpperCase();
  } else {
    dom.userBtn.textContent = "登录";
    dom.userBtn.style.background = "var(--primary)";
    dom.userBtn.style.color = "#fff";
  }

  // 更新筛选按钮状态
  [dom.sortNew, dom.sortHot, dom.sortFollow].forEach(b => b.classList.remove("active"));
  if (state.sort === "new") dom.sortNew.classList.add("active");
  if (state.sort === "hot") dom.sortHot.classList.add("active");
  if (state.sort === "follow") dom.sortFollow.classList.add("active");

  // 更新通知图标
  if (me) {
    if (!notificationIconComponent) {
      notificationIconComponent = renderNotificationIcon(me.id, () => {
        location.hash = "#/notifications";
      });
      dom.notificationIconContainer.innerHTML = "";
      dom.notificationIconContainer.appendChild(notificationIconComponent.element);
    } else {
      notificationIconComponent.updateBadge();
    }
  } else {
    dom.notificationIconContainer.innerHTML = "";
    notificationIconComponent = null;
  }

  // 更新左侧导航栏激活状态
  const notifNav = dom.sidebar.querySelector('a.nav-item[href="#/notifications"]');
  [homeNav, hotNav, notifNav].forEach(n => n?.classList.remove("active"));
  if (state.route.name === "notifications") notifNav?.classList.add("active");
  else if (state.route.name === "hot") hotNav?.classList.add("active");
  else if (state.route.name === "home") homeNav?.classList.add("active");

  const stories = listStories();
  const tagCounts = computeTagCounts(stories);
  const catCounts = computeCategories(stories);
  const hot = computeHot(stories);

  // 渲染分类菜单
  dom.categoryMenu.innerHTML = "";
  dom.categoryMenu.appendChild(
    el(
      "button",
      {
        class: "sub-item",
        aria: { pressed: String(!state.filterCategory) },
        onclick: () => setFilter({ category: null }),
      },
      [
        el("span", { class: "sub-item-label" }, "全部"),
        el("span", { class: "sub-item-count" }, String(stories.length)),
      ],
    ),
  );
  
  for (const c of CATEGORIES) {
    const count = catCounts.get(c) || 0;
    const pressed = state.filterCategory === c;
    dom.categoryMenu.appendChild(
      el(
        "button",
        {
          class: "sub-item",
          aria: { pressed: String(pressed) },
          onclick: () => setFilter({ category: pressed ? null : c, tag: null }),
        },
        [
          el("span", { class: "sub-item-label" }, c),
          el("span", { class: "sub-item-count" }, String(count)),
        ],
      ),
    );
  }

  // 渲染标签云
  const popularTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  dom.tagList.innerHTML = "";
  for (const [tag] of popularTags) {
    const pressed = state.filterTag === tag;
    dom.tagList.appendChild(
      el(
        "button",
        {
          class: "chip",
          aria: { pressed: String(pressed) },
          onclick: () => setFilter({ tag: pressed ? null : tag, category: null }),
        },
        "#" + tag,
      ),
    );
  }

  // 渲染右侧推荐列表
  dom.recCards.innerHTML = "";
  const rec = computeRecommended({ stories, viewer: me, seed: state.recSeed }).slice(0, 5);
  for (const s of rec) {
    dom.recCards.appendChild(
      renderMiniCard(s, (id) => {
        state.filterCategory = null;
        state.filterTag = null;
        state.search = "";
        dom.searchInput.value = "";
        const nextHash = "#/s/" + id;
        if (location.hash === nextHash) setRoute(parseHash());
        else location.hash = nextHash;
        toast({ title: "已定位到故事", desc: "已为你滚动到该故事位置。" });
      }),
    );
  }

  // 路由处理
  if (state.route.name === "notifications") {
    dom.pageTitle.textContent = "通知中心";
    dom.heroSection.hidden = true;
    renderNotificationCenterPage(me);
    return;
  }

  if (state.route.name === "user" && state.route.userId) {
    dom.pageTitle.textContent = "个人主页";
    dom.heroSection.hidden = true;
    renderUserPage(state.route.userId, { stories, viewer: me });
    return;
  }

  if (["about", "privacy", "help"].includes(state.route.name)) {
    dom.pageTitle.textContent = {about: "关于", privacy: "隐私", help: "帮助"}[state.route.name];
    dom.heroSection.hidden = true;
    dom.feed.innerHTML = "";
    // ... 简单的静态内容渲染 ...
    dom.feed.appendChild(el("div", { class: "card content" }, 
      state.route.name === "about" ? "这是一个微光故事的演示项目。" :
      state.route.name === "privacy" ? "数据仅保存在本地。" : "点击右下角发布故事。"
    ));
    return;
  }

  // 首页 Feed
  dom.pageTitle.textContent = state.search
    ? `搜索: ${state.search}`
    : state.filterCategory
      ? `分类: ${state.filterCategory}`
      : state.filterTag
        ? `标签: ${state.filterTag}`
        : state.sort === "hot"
          ? "热门故事"
          : state.sort === "follow"
            ? "关注故事"
            : "最新故事";

  const feedStories = filteredStories({
    stories,
    filterCategory: state.filterCategory,
    filterTag: state.filterTag,
    search: state.search,
    sort: state.sort,
    viewer: me,
  });

  dom.feed.innerHTML = "";
  dom.empty.hidden = feedStories.length > 0;

  const pageSize = Math.max(1, Number(state.pageSize) || 3);
  const totalPages = Math.max(1, Math.ceil(feedStories.length / pageSize));
  state.page = Math.min(totalPages, Math.max(1, Number(state.page) || 1));

  const start = (state.page - 1) * pageSize;
  const pageStories = feedStories.slice(start, start + pageSize);

  for (const s of pageStories) {
    // 复用之前的 Card 渲染逻辑，稍作调整
    const isLiked = me ? s.likes.includes(me.id) : false;
    const isBookmarked = me ? s.bookmarks.includes(me.id) : false;
    dom.feed.appendChild(renderStoryCard({
      story: s, viewer: me, isLiked, isBookmarked,
      onLike: (id) => {
        try {
          const currentUser = requireLogin();
          const wasLiked = s.likes.includes(currentUser.id);
          toggleLike(id, currentUser.id);
          // 如果是新点赞（取消点赞不通知），发送通知
          if (!wasLiked && s.userId !== currentUser.id) {
            mockWebSocket.pushNotification({
              type: NOTIFICATION_TYPES.LIKE,
              toUserId: s.userId,
              fromUserId: currentUser.id,
              storyId: s.id,
              storyTitle: s.title,
            });
          }
          render();
        } catch(e){ toast({title: e.message}) }
      },
      onBookmark: (id) => {
        try {
          const currentUser = requireLogin();
          const wasBookmarked = s.bookmarks.includes(currentUser.id);
          toggleBookmark(id, currentUser.id);
          // 如果是新收藏（取消收藏不通知），发送通知
          if (!wasBookmarked && s.userId !== currentUser.id) {
            mockWebSocket.pushNotification({
              type: NOTIFICATION_TYPES.BOOKMARK,
              toUserId: s.userId,
              fromUserId: currentUser.id,
              storyId: s.id,
              storyTitle: s.title,
            });
          }
          render();
        } catch(e){ toast({title: e.message}) }
      },
      onShare: (id) => shareStoryLink({ storyId: id, title: s.title }),
      onTag: (t) => setFilter({ tag: t }),
      onAuthor: (uid) => location.hash = "#/u/" + uid,
      onComment: (id, body) => {
        try {
          const currentUser = requireLogin();
          addComment(id, currentUser.id, body);
          // 发送评论通知
          if (s.userId !== currentUser.id) {
            mockWebSocket.pushNotification({
              type: NOTIFICATION_TYPES.COMMENT,
              toUserId: s.userId,
              fromUserId: currentUser.id,
              storyId: s.id,
              storyTitle: s.title,
              commentContent: body,
            });
          }
          render();
        } catch(e){ toast({title: e.message}) }
      },
      onDeleteComment: (sid, cid) => { deleteComment(sid, cid, me.id); render(); }
    }));
  }
  mountLazyImages(dom.feed);

  // 通知中心页面不显示分页
  if (state.route.name === "notifications") {
    dom.pagination.innerHTML = "";
    dom.pagination.hidden = true;
    return;
  }

  dom.pagination.innerHTML = "";
  dom.pagination.hidden = !(feedStories.length > 0 && totalPages > 1);
  if (!dom.pagination.hidden) {
    const mkBtn = ({ label, page, disabled = false, active = false }) =>
      el(
        "button",
        {
          type: "button",
          class: active ? "page-btn active" : "page-btn",
          disabled: disabled ? "disabled" : null,
          onclick: () => {
            if (disabled) return;
            state.page = page;
            render();
            window.scrollTo({ top: 0, behavior: "smooth" });
          },
        },
        label,
      );

    dom.pagination.appendChild(
      mkBtn({ label: "上一页", page: Math.max(1, state.page - 1), disabled: state.page <= 1 }),
    );

    const maxButtons = 7;
    let startPage = Math.max(1, state.page - Math.floor(maxButtons / 2));
    let endPage = Math.min(totalPages, startPage + maxButtons - 1);
    startPage = Math.max(1, endPage - maxButtons + 1);

    if (startPage > 1) {
      dom.pagination.appendChild(mkBtn({ label: "1", page: 1, active: state.page === 1 }));
      if (startPage > 2) dom.pagination.appendChild(el("span", { class: "page-ellipsis" }, "…"));
    }

    for (let p = startPage; p <= endPage; p++) {
      dom.pagination.appendChild(mkBtn({ label: String(p), page: p, active: state.page === p }));
    }

    if (endPage < totalPages) {
      if (endPage < totalPages - 1) dom.pagination.appendChild(el("span", { class: "page-ellipsis" }, "…"));
      dom.pagination.appendChild(
        mkBtn({ label: String(totalPages), page: totalPages, active: state.page === totalPages }),
      );
    }

    dom.pagination.appendChild(
      mkBtn({ label: "下一页", page: Math.min(totalPages, state.page + 1), disabled: state.page >= totalPages }),
    );
  }
}

// 绑定新事件
dom.navCategoryBtn.addEventListener("click", () => {
  dom.categoryMenu.hidden = !dom.categoryMenu.hidden;
});

dom.sortNew.addEventListener("click", () => { state.sort = "new"; state.page = 1; render(); });
dom.sortHot.addEventListener("click", () => { state.sort = "hot"; state.page = 1; render(); });
dom.sortFollow.addEventListener("click", () => { state.sort = "follow"; state.page = 1; render(); });

// 保留原有的事件绑定...


function computeRecommended({ stories, viewer, seed }) {
  const hot = computeHot(stories);
  if (!viewer) return hot;

  const me = findUserById(viewer.id);
  const liked = new Set();
  const bookmarked = new Set();
  for (const s of stories) {
    if (s.likes?.includes(viewer.id)) for (const t of s.tags || []) liked.add(t);
    if (s.bookmarks?.includes(viewer.id)) for (const t of s.tags || []) bookmarked.add(t);
  }
  const interest = new Set([...liked, ...bookmarked]);
  const following = new Set(me?.following || []);

  const scored = stories.map((s) => {
    let score = scoreStory(s);
    if (s.userId === viewer.id) score -= 4;
    if (following.has(s.userId)) score += 2.2;
    for (const t of s.tags || []) if (interest.has(t)) score += 1.2;
    score += ((seed + s.id.length) % 5) * 0.05;
    return { s, score };
  });

  return scored.sort((a, b) => b.score - a.score).map((x) => x.s).slice(0, 8);
}

/**
 * 渲染通知中心页面
 * @param {Object} me - 当前用户对象
 */
function renderNotificationCenterPage(me) {
  dom.feed.innerHTML = "";
  dom.empty.hidden = true;

  notificationCenterComponent = renderNotificationCenter(me.id, {
    onNotificationChange: () => {
      // 通知变化时重新渲染，更新导航栏角标
      render();
    },
  });
  dom.feed.appendChild(notificationCenterComponent.element);
}

function renderUserPage(userId, { stories, viewer }) {
  const u = publicUser(findUserById(userId));
  if (!u) {
    renderStaticPage("用户不存在", `<p>该用户可能已被删除。</p>`);
    return;
  }

  dom.feed.innerHTML = "";
  dom.empty.hidden = true;

  const mine = stories.filter((s) => s.userId === userId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const likes = mine.reduce((sum, s) => sum + (s.likes?.length || 0), 0);
  const comments = mine.reduce((sum, s) => sum + (s.comments?.length || 0), 0);

  const meFull = viewer ? findUserById(viewer.id) : null;
  const following = new Set(meFull?.following || []);
  const isMe = viewer?.id === userId;
  const isFollowing = !isMe && viewer ? following.has(userId) : false;

  const header = el("article", { class: "card" }, [
    el("h2", { class: "card-title" }, u.displayName),
    el("div", { class: "card-meta" }, [
      el("span", {}, "@" + u.username),
      el("span", {}, `${mine.length} 篇故事`),
      el("span", {}, `❤ ${likes} · 💬 ${comments}`),
    ]),
    el("div", { class: "content" }, u.bio ? u.bio : "这个人还没有写简介。"),
    el("div", { class: "actions" }, [
      el(
        "button",
        {
          class: "action-btn",
          type: "button",
          onclick: () => openProfileDialog(userId),
        },
        isMe ? "编辑资料" : "查看资料",
      ),
      isMe
        ? null
        : el(
            "button",
            {
              class: "action-btn",
              type: "button",
              aria: { pressed: String(isFollowing) },
              onclick: () => {
                try {
                  const me = requireLogin();
                  const on = !isFollowing;
                  followUser(me.id, userId, on);
                  // 如果是新关注（取消关注不通知），发送关注通知
                  if (on) {
                    mockWebSocket.pushNotification({
                      type: NOTIFICATION_TYPES.FOLLOW,
                      toUserId: userId,
                      fromUserId: me.id,
                    });
                    // 同时也发送新粉丝通知
                    mockWebSocket.pushNotification({
                      type: NOTIFICATION_TYPES.NEW_FOLLOWER,
                      toUserId: userId,
                      fromUserId: me.id,
                    });
                  }
                  toast({ title: on ? "已关注" : "已取消关注", desc: on ? "关注后可在“关注”排序中查看。" : "" });
                  render();
                } catch (e) {
                  toast({ title: "操作失败", desc: e.message });
                }
              },
            },
            isFollowing ? "已关注" : "关注",
          ),
      el(
        "button",
        {
          class: "action-btn",
          type: "button",
          onclick: () => {
            location.hash = "#/";
          },
        },
        "返回故事流",
      ),
    ]),
  ]);
  dom.feed.appendChild(header);

  if (!mine.length) {
    dom.feed.appendChild(
      el("article", { class: "card" }, [
        el("h3", { class: "card-title" }, "作品集为空"),
        el("p", { class: "hint" }, isMe ? "发布第一篇故事，让生活的细节有处安放。" : "TA 还没有发布故事。"),
        isMe
          ? el(
              "button",
              {
                class: "btn primary",
                type: "button",
                onclick: () => openComposer(),
              },
              "发布故事",
            )
          : null,
      ]),
    );
    return;
  }

  for (const s of mine) {
    dom.feed.appendChild(
      el("article", { class: "card" }, [
        el("h3", { class: "card-title" }, s.title),
        el("div", { class: "card-meta" }, [
          el("span", {}, s.category),
          el("span", {}, new Date(s.createdAt).toLocaleString()),
          el("span", {}, `❤ ${s.likes.length} · ★ ${s.bookmarks.length} · 💬 ${s.comments.length}`),
        ]),
        el("p", { class: "hint" }, snippetFromText(s.content, 120)),
        el(
          "button",
          {
            class: "btn",
            type: "button",
            onclick: () => {
              location.hash = "#/s/" + s.id;
            },
          },
          "查看详情",
        ),
      ]),
    );
  }
}

dom.searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const q = dom.searchInput.value.trim();
  setFilter({ search: q });
  toast({ title: q ? "已应用搜索" : "已清空搜索", desc: q ? `关键词：${q}` : "" });
});

dom.userBtn.addEventListener("click", () => {
  const me = viewer();
  if (!me) {
    dom.landing.dataset.mode = "login";
    renderLoginPage();
    return;
  }
  openProfileDialog(me.id);
});

dom.composeBtn.addEventListener("click", () => {
  try {
    openComposer();
  } catch (e) {
    toast({ title: "请先登录", desc: "登录后即可发布故事。" });
  }
});

dom.emptyComposeBtn.addEventListener("click", () => {
  try {
    openComposer();
  } catch (e) {
    toast({ title: "请先登录", desc: "登录后即可发布故事。" });
  }
});

dom.logoutBtn.addEventListener("click", async () => {
  const ok = await confirmDialog("确定退出登录吗？");
  if (!ok) return;
  clearSession();
  // 退出登录时断开 WebSocket 并重置通知状态
  mockWebSocket.disconnect();
  notificationIconComponent = null;
  notificationCenterComponent = null;
  dom.profileDialog.close();
  render();
  toast({ title: "已退出登录", desc: "本地会话已清除。" });
});

dom.profileDialog.querySelector("form").addEventListener("submit", async (e) => {
  if (e.submitter?.value === "cancel") return;
  e.preventDefault();
  const me = viewer();
  if (!me) {
    dom.landing.dataset.mode = "login";
    renderLoginPage();
    return;
  }
  try {
    dom.profileSaveBtn.disabled = true;
    const displayName = dom.profileBody.querySelector("#pfDisplayName")?.value || me.displayName;
    const bio = dom.profileBody.querySelector("#pfBio")?.value || "";
    const avatarInput = dom.profileBody.querySelector("#pfAvatar");
    let avatarDataUrl = undefined;
    if (avatarInput?.files?.[0]) {
      avatarDataUrl = await compressImageToDataUrl(avatarInput.files[0], { maxW: 400, maxH: 400, quality: 0.84 });
    }
    updateProfile(me.id, { displayName, bio, avatarDataUrl });
    dom.profileDialog.close();
    toast({ title: "已保存", desc: "个人资料已更新。" });
    render();
  } catch (err) {
    toast({ title: "保存失败", desc: err.message || "请稍后重试。" });
  } finally {
    dom.profileSaveBtn.disabled = false;
  }
});

dom.storyImages.addEventListener("change", async () => {
  const files = Array.from(dom.storyImages.files || []).slice(0, 6);
  if (!files.length) return;

  const current = JSON.parse(dom.composerDialog.dataset.images || "[]");
  const remaining = Math.max(0, 6 - current.length);
  if (remaining <= 0) {
    setComposerNotice({ title: "已达上限", desc: "最多上传 6 张图片。", kind: "error" });
    dom.storyImages.value = "";
    return;
  }

  const picked = files.slice(0, remaining);
  dom.storySubmitBtn.disabled = true;
  try {
    for (const f of picked) {
      if (f.size > 8 * 1024 * 1024) {
        setComposerNotice({ title: "图片过大", desc: "单张图片建议小于 8MB。", kind: "error" });
        continue;
      }
      const dataUrl = await compressImageToDataUrl(f);
      current.push(dataUrl);
    }
    dom.composerDialog.dataset.images = JSON.stringify(current);
    renderImagePreview(current);
    queueDraftSave();
  } catch (e) {
    setComposerNotice({ title: "图片处理失败", desc: e.message || "请换一张图片试试。", kind: "error" });
  } finally {
    dom.storySubmitBtn.disabled = false;
    dom.storyImages.value = "";
  }
});

dom.storyTitle.addEventListener("input", queueDraftSave);
dom.storyCategory.addEventListener("change", queueDraftSave);
dom.storyContent.addEventListener("input", queueDraftSave);
dom.storyTags.addEventListener("input", queueDraftSave);

dom.clearDraftBtn.addEventListener("click", async () => {
  const ok = await confirmDialog("确定清空草稿吗？");
  if (!ok) return;
  clearDraft();
  dom.draftBadge.hidden = true;
  dom.storyTitle.value = "";
  dom.storyCategory.value = CATEGORIES[0];
  dom.storyContent.value = "";
  dom.storyTags.value = "";
  dom.composerDialog.dataset.images = JSON.stringify([]);
  renderImagePreview([]);
  setComposerNotice({ title: "已清空草稿", desc: "你可以重新开始。", kind: "info" });
});

document.querySelectorAll(".tool-btn").forEach((b) => {
  b.addEventListener("click", () => applyTool(b.dataset.tool));
});

dom.composerDialog.querySelector("form").addEventListener("submit", async (e) => {
  if (e.submitter?.value === "cancel") return;
  e.preventDefault();
  try {
    const me = requireLogin();
    dom.storySubmitBtn.disabled = true;

    const title = dom.storyTitle.value.trim();
    const category = dom.storyCategory.value;
    const content = dom.storyContent.value.trim();
    const tags = dom.storyTags.value;
    const images = JSON.parse(dom.composerDialog.dataset.images || "[]");

    if (!title) throw new Error("标题不能为空");
    if (!content) throw new Error("正文不能为空");
    if (content.length < 16) throw new Error("正文至少 16 个字符");

    createStory({
      userId: me.id,
      title,
      category,
      content,
      tags,
      images,
    });

    clearDraft();
    dom.composerDialog.close();
    toast({ title: "发布成功", desc: "你的真实故事已出现在故事流里。" });
    state.filterCategory = null;
    state.filterTag = null;
    state.search = "";
    state.sort = "new";
    dom.searchInput.value = "";
    location.hash = "#/";
    render();
  } catch (err) {
    setComposerNotice({ title: "发布失败", desc: err.message || "请检查内容后重试。", kind: "error", timeoutMs: 0 });
  } finally {
    dom.storySubmitBtn.disabled = false;
  }
});

window.addEventListener("hashchange", () => setRoute(parseHash()));

/**
 * 监听 WebSocket 通知事件
 * 当收到新通知时，更新通知图标和通知中心页面
 */
mockWebSocket.on("notification", (notification) => {
  const me = viewer();
  // 只处理发给当前用户的通知
  if (me && notification.toUserId === me.id) {
    // 重新渲染以更新通知图标角标
    // 如果当前不在通知中心页面，直接调用 render
    if (state.route.name !== "notifications") {
      render();
    } else if (notificationCenterComponent) {
      // 在通知中心页面，刷新列表同时更新角标
      notificationCenterComponent.refresh();
      if (notificationIconComponent) {
        notificationIconComponent.updateBadge();
      }
    }
    // 显示 toast 提示新通知
    const msg = formatNotificationMessageForToast(notification);
    if (msg) {
      toast({
        title: "新通知",
        desc: msg,
        timeoutMs: 4000,
      });
    }
  }
});

/**
 * 格式化通知消息用于 toast 显示（精简版）
 */
function formatNotificationMessageForToast(notification) {
  const fromUser = publicUser(findUserById(notification.fromUserId));
  const userName = fromUser?.displayName || "有人";

  switch (notification.type) {
    case NOTIFICATION_TYPES.LIKE:
      return `${userName} 赞了你的故事`;
    case NOTIFICATION_TYPES.COMMENT:
      return `${userName} 评论了你的故事`;
    case NOTIFICATION_TYPES.BOOKMARK:
      return `${userName} 收藏了你的故事`;
    case NOTIFICATION_TYPES.FOLLOW:
    case NOTIFICATION_TYPES.NEW_FOLLOWER:
      return `${userName} 关注了你`;
    default:
      return null;
  }
}

seedReady.finally(() => {
  const r = parseHash();
  state.route = r;
  const me = viewer();
  // 如果用户已经登录，自动连接 WebSocket
  if (me) {
    mockWebSocket.connect(me.id);
  }
  if (!me && !["about", "privacy", "help"].includes(r.name)) {
    dom.landing.dataset.mode = "login";
    renderLoginPage();
    return;
  }
  setRoute(r);
});
