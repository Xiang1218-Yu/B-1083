import { escapeHtml, formatDate } from "./storage.js";
import { snippetFromText, toSafeHtmlFromPlainText } from "./format.js";
import { findUserById, publicUser } from "./db.js";

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined) continue;
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (k === "aria") {
      for (const [ak, av] of Object.entries(v)) node.setAttribute(`aria-${ak}`, av);
    } else node.setAttribute(k, v);
  }
  for (const c of Array.isArray(children) ? children : [children]) {
    if (c === null || c === undefined) continue;
    if (typeof c === "string") node.appendChild(document.createTextNode(c));
    else node.appendChild(c);
  }
  return node;
}

export function toast({ title, desc, timeoutMs = 2400 } = {}) {
  const root = document.getElementById("toastRoot");
  const node = el("div", { class: "toast", role: "status" }, [
    el("div", { class: "toast-icon" }, title.includes("成功") ? "✅" : title.includes("失败") || title.includes("错误") ? "❌" : "ℹ️"),
    el("div", { class: "toast-content" }, [
      el("p", { class: "toast-title" }, title || "提示"),
      desc ? el("p", { class: "toast-desc" }, desc) : null,
    ]),
  ]);
  root.appendChild(node);
  
  // Force layout for animation
  requestAnimationFrame(() => {
    node.classList.add("show");
  });

  window.setTimeout(() => {
    node.classList.remove("show");
    node.addEventListener("transitionend", () => node.remove());
  }, timeoutMs);
}

export function confirmDialog(message) {
  return new Promise((resolve) => {
    const dlg = document.createElement("dialog");
    dlg.className = "dialog";
    dlg.innerHTML = `
      <form method="dialog" class="dialog-inner">
        <div class="dialog-head">
          <h2 class="dialog-title">确认</h2>
          <button class="icon-btn" value="cancel" aria-label="关闭"><span class="icon" aria-hidden="true">✕</span></button>
        </div>
        <div class="dialog-body">
          <p class="hint">${escapeHtml(message)}</p>
        </div>
        <div class="dialog-foot">
          <button class="btn" value="cancel">取消</button>
          <button class="btn primary" value="ok">确定</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => {
      const v = dlg.returnValue;
      dlg.remove();
      resolve(v === "ok");
    });
    dlg.showModal();
  });
}

export function renderMiniCard(story, onOpen) {
  const author = publicUser(findUserById(story.userId));
  const node = el("button", { class: "mini-card", type: "button", aria: { label: story.title } }, [
    el("h3", { class: "mini-title" }, story.title),
    el("p", { class: "mini-sub" }, snippetFromText(story.content, 72)),
    el("div", { class: "mini-meta" }, [
      el("span", {}, `${author?.displayName || "匿名"} · ${story.category}`),
      el("span", {}, `❤ ${story.likes.length} · 💬 ${story.comments.length} · →`),
    ]),
  ]);
  node.addEventListener("click", () => onOpen(story.id));
  return node;
}

export function renderStoryCard({
  story,
  viewer,
  isLiked,
  isBookmarked,
  onLike,
  onBookmark,
  onShare,
  onTag,
  onAuthor,
  onComment,
  onDeleteComment,
}) {
  const author = publicUser(findUserById(story.userId));

  const header = el("div", { class: "card-head" }, [
    el("div", {}, [
      el("h3", { class: "card-title" }, story.title),
      el("div", { class: "card-meta" }, [
        el(
          "a",
          {
            class: "author",
            href: "#/u/" + story.userId,
            onclick: (e) => {
              e.preventDefault();
              onAuthor(story.userId);
            },
          },
          author?.displayName || "匿名",
        ),
        el("span", {}, story.category),
        el("span", {}, formatDate(story.createdAt)),
      ]),
    ]),
    el(
      "button",
      {
        class: "share-btn",
        type: "button",
        aria: { label: "分享" },
        onclick: () => onShare(story.id),
      },
      [el("span", { class: "share-icon", "aria-hidden": "true" }, "⤴"), el("span", { class: "share-text" }, "分享")],
    ),
  ]);

  const tagRow = el("div", { class: "tag-row" }, [
    ...story.tags.map((t) =>
      el(
        "button",
        {
          type: "button",
          class: "tag",
          onclick: () => onTag(t),
        },
        "#" + t,
      ),
    ),
  ]);

  const content = el("div", { class: "content", html: toSafeHtmlFromPlainText(story.content) });

  const images = el("div", { class: "image-grid" }, []);
  if (story.images?.length) {
    for (const [idx, dataUrl] of story.images.slice(0, 6).entries()) {
      images.appendChild(
        el("img", {
          alt: `${escapeHtml(story.title)} 图片 ${idx + 1}`,
          loading: "lazy",
          decoding: "async",
          dataset: { src: dataUrl },
        }),
      );
    }
  }

  const commentInput = el("input", {
    class: "input",
    placeholder: viewer ? "写下你的真实感受…" : "登录后可评论",
    disabled: viewer ? null : "disabled",
    maxLength: "160",
    dataset: { role: "commentInput" },
  });
  const commentBtn = el(
    "button",
    {
      class: "btn primary",
      type: "button",
      onclick: () => onComment(story.id, commentInput.value),
      disabled: viewer ? null : "disabled",
    },
    "发送",
  );
  const commentForm = el("div", { class: "comment-form" }, [commentInput, commentBtn]);

  const actions = el("div", { class: "actions" }, [
    el(
      "button",
      {
        class: "action-btn action-like",
        type: "button",
        aria: { pressed: String(isLiked) },
        onclick: () => onLike(story.id),
      },
      `❤ 点赞 ${story.likes.length}`,
    ),
    el(
      "button",
      {
        class: "action-btn action-bookmark",
        type: "button",
        aria: { pressed: String(isBookmarked) },
        onclick: () => onBookmark(story.id),
      },
      `★ 收藏 ${story.bookmarks.length}`,
    ),
    el(
      "button",
      {
        class: "action-btn action-comment",
        type: "button",
        onclick: () => commentInput.focus(),
      },
      `💬 评论 ${story.comments.length}`,
    ),
  ]);

  const commentList = el("div", { class: "comment-list" }, []);
  for (const c of story.comments.slice(0, 6)) {
    const cu = publicUser(findUserById(c.userId));
    const canDel = viewer && viewer.id === c.userId;
    const meta = el("div", { class: "comment-meta" }, [
      el("span", {}, cu?.displayName || "匿名"),
      el("span", {}, formatDate(c.createdAt)),
      canDel
        ? el(
            "button",
            {
              class: "btn danger",
              type: "button",
              onclick: () => onDeleteComment(story.id, c.id),
            },
            "删除",
          )
        : null,
    ]);
    commentList.appendChild(
      el("div", { class: "comment" }, [
        meta,
        el("p", { class: "comment-body" }, c.body),
      ]),
    );
  }

  const comments = el("div", { class: "comments" }, [
    el("h4", { class: "panel-title" }, "评论"),
    commentForm,
    commentList,
  ]);

  const node = el("article", { class: "card", id: story.id }, [
    header,
    story.tags?.length ? tagRow : null,
    content,
    story.images?.length ? images : null,
    actions,
    comments,
  ]);
  return node;
}

export function mountLazyImages(container) {
  const imgs = Array.from(container.querySelectorAll('img[data-src]:not([data-lazy="1"])'));
  for (const img of imgs) img.dataset.lazy = "1";
  if (!imgs.length) return;

  if (!("IntersectionObserver" in window)) {
    for (const img of imgs) img.src = img.dataset.src;
    return;
  }

  const obs = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const img = e.target;
        img.src = img.dataset.src;
        img.removeAttribute("data-src");
        obs.unobserve(img);
      }
    },
    { rootMargin: "180px 0px" },
  );

  for (const img of imgs) obs.observe(img);
}
