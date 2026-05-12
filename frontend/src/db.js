import { readJson, writeJson, uid, nowIso } from "./storage.js";
import { randomSalt, hashPassword } from "./crypto.js";
import { normalizeTags } from "./format.js";

const USERS_KEY = "users";
const STORIES_KEY = "stories";
const SESSION_KEY = "session";
const PREFS_KEY = "prefs";
const DRAFT_KEY = "draft";
const NOTIFICATIONS_KEY = "notifications";

const SEED_USER_ID = "u_seed";
const SEED_SALT = "seed";
const SEED_PASS_HASH = "eb062ade1e7aabf4a82f32fbe660247bca2364d7c3e89598487678d6f39e7ce5";

export const CATEGORIES = [
  "日常",
  "工作",
  "家庭",
  "城市",
  "他乡",
];

export function getPrefs() {
  return readJson(PREFS_KEY, { feedMode: "comfortable" });
}

export function setPrefs(prefs) {
  writeJson(PREFS_KEY, prefs);
}

export function getDraft() {
  return readJson(DRAFT_KEY, null);
}

export function setDraft(draft) {
  writeJson(DRAFT_KEY, draft);
}

export function clearDraft() {
  localStorage.removeItem("ss_" + DRAFT_KEY);
}

function getUsers() {
  return readJson(USERS_KEY, []);
}

function setUsers(users) {
  writeJson(USERS_KEY, users);
}

function getStories() {
  return readJson(STORIES_KEY, []);
}

function setStories(stories) {
  writeJson(STORIES_KEY, stories);
}

export function getSession() {
  return readJson(SESSION_KEY, null);
}

export function setSession(session) {
  writeJson(SESSION_KEY, session);
}

export function clearSession() {
  localStorage.removeItem("ss_" + SESSION_KEY);
}

export function findUserById(userId) {
  return getUsers().find((u) => u.id === userId) || null;
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName || user.username,
    bio: user.bio || "",
    avatarDataUrl: user.avatarDataUrl || "",
    createdAt: user.createdAt,
  };
}

export async function register({ username, email, password }) {
  const users = getUsers();
  const u = String(username || "").trim();
  const e = String(email || "").trim().toLowerCase();
  if (!u || u.length < 2) throw new Error("用户名至少 2 个字符");
  if (!/^[\w.-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(e)) throw new Error("请输入有效邮箱");
  if (String(password || "").length < 6) throw new Error("密码至少 6 位");
  if (users.some((x) => x.username.toLowerCase() === u.toLowerCase())) throw new Error("用户名已被占用");
  if (users.some((x) => x.email === e)) throw new Error("邮箱已注册");

  const salt = randomSalt();
  const passHash = await hashPassword(password, salt);
  const user = {
    id: uid("u"),
    username: u,
    email: e,
    salt,
    passHash,
    displayName: u,
    bio: "",
    avatarDataUrl: "",
    following: [],
    createdAt: nowIso(),
  };
  users.unshift(user);
  setUsers(users);
  setSession({ userId: user.id });
  return publicUser(user);
}

export async function login({ identifier, password }) {
  const users = getUsers();
  const id = String(identifier || "").trim().toLowerCase();
  const user = users.find((u) => u.username.toLowerCase() === id || u.email === id);
  if (!user) throw new Error("账号不存在");
  const passHash = await hashPassword(password, user.salt);
  if (passHash !== user.passHash) throw new Error("密码错误");
  setSession({ userId: user.id });
  return publicUser(user);
}

export function updateProfile(userId, patch) {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx < 0) throw new Error("用户不存在");
  const current = users[idx];
  const next = {
    ...current,
    displayName: String(patch.displayName || current.displayName || "").slice(0, 24),
    bio: String(patch.bio || current.bio || "").slice(0, 160),
    avatarDataUrl: patch.avatarDataUrl ?? current.avatarDataUrl ?? "",
  };
  users[idx] = next;
  setUsers(users);
  return publicUser(next);
}

export async function ensureSeedData() {
  const seedUserId = SEED_USER_ID;
  const salt = SEED_SALT;
  const correctPassHash = SEED_PASS_HASH;
  const users = getUsers();
  const existingIdx = users.findIndex((u) => u.id === seedUserId);
  if (existingIdx < 0) {
    users.unshift({
      id: seedUserId,
      username: "路人甲",
      email: "seed@example.com",
      salt,
      passHash: correctPassHash,
      displayName: "路人甲",
      bio: "我写下街角的人和小事。",
      avatarDataUrl: "",
      following: [],
      createdAt: nowIso(),
    });
    setUsers(users);
  } else {
    const current = users[existingIdx];
    if (current.salt !== salt || current.passHash !== correctPassHash) {
      users[existingIdx] = { ...current, salt, passHash: correctPassHash };
      setUsers(users);
    }
  }

  const seeded = [
    {
      title: "凌晨四点的面包店",
      category: "工作",
      tags: ["夜班", "小店", "打工人"],
      content:
        "## 那盏灯一直亮着\n\n我在面包店打夜班。\n\n- 3:50 进烤箱\n- 4:20 第一炉出炉\n- 5:10 开始摆柜\n\n> 有人赶早班，有人赶生活。\n\n那天一个外卖小哥说：\n**“你们的热面包是我今天第一个温暖。”**",
    },
    {
      title: "地铁口的伞",
      category: "城市",
      tags: ["地铁", "雨", "陌生人"],
      content:
        "下雨的时候，我总走得很快，像要把世界甩开。\n\n可是地铁口有人把伞递给我，说：\n> 先用着，别淋着。\n\n我还没来得及谢，他已经转身进了雨里。\n\n那一刻我忽然觉得，城市也会轻轻抱人一下。",
    },
    {
      title: "我的第一份工资",
      category: "日常",
      tags: ["工资", "家庭", "成长"],
      content:
        "我把第一份工资转给了妈妈。\n\n她回了我一句：\n> 留着自己用。\n\n我没听，还是转了。\n\n后来她给我买了一个小电锅，说：**你在外面也要吃热的。**",
    },
    {
      title: "便利店门口的长椅",
      category: "城市",
      tags: ["便利店", "夜晚", "休息"],
      content:
        "夜里十一点，我坐在便利店门口的长椅上吃关东煮。\n\n店员把汤多盛了一点，说：\n> 今天冷，喝点热的。\n\n我忽然想起：\n很多时候，人撑过去不是靠勇敢，而是靠这些小小的温柔。",
    },
    {
      title: "出租屋的第一盏灯",
      category: "他乡",
      tags: ["租房", "独居", "归属感"],
      content:
        "搬进出租屋那天，我把灯泡拧上去。\n\n啪——亮起来的一瞬间，我觉得自己像是把生活从黑暗里捞出来。\n\n房间很小，但那盏灯告诉我：\n这里也可以成为“家”。",
    },
    {
      title: "加班后的麦当劳",
      category: "工作",
      tags: ["加班", "深夜", "疲惫"],
      content:
        "凌晨一点，公司楼下的麦当劳还亮着。\n\n我点了最便宜的套餐，坐在靠窗的位置。\n\n窗外车很少，我忽然很安静。\n\n也许成年人的崩溃，就是在一个灯光足够亮的地方，慢慢把自己拼回去。",
    },
    {
      title: "公交车最后一排",
      category: "城市",
      tags: ["公交", "通勤", "疲惫"],
      content:
        "我总喜欢坐公交最后一排。\n\n不是因为风景最好，而是那里最像一个临时的避难所。\n\n车一摇一晃，我的心也被摇得没那么硬了。",
    },
    {
      title: "妈妈的语音条",
      category: "家庭",
      tags: ["妈妈", "牵挂", "语音"],
      content:
        "手机弹出一条妈妈的语音：\n\n> 今天降温，记得加衣。\n\n我没回太多，只回了“嗯”。\n\n但那一刻我突然明白：\n被牵挂的人，是有底气的。",
    },
    {
      title: "校门口的炒粉摊",
      category: "校园",
      tags: ["校园", "小吃", "青春"],
      content:
        "校门口有个炒粉摊。\n\n老板记得我不吃辣，记得我总要多加鸡蛋。\n\n毕业那天我去告别，他只说：\n> 以后也要好好吃饭。\n\n这句比“前程似锦”更像祝福。",
    },
    {
      title: "被夸奖的一天",
      category: "日常",
      tags: ["夸奖", "自信", "微光"],
      content:
        "今天有人对我说：\n> 你做得很好。\n\n我愣了半秒，才想起自己已经很久没被认真夸过。\n\n原来一句肯定真的能让人亮起来，像口袋里的小灯。",
    },
    {
      title: "窗台上的薄荷",
      category: "松弛",
      tags: ["植物", "生活", "慢下来"],
      content:
        "我在窗台上种了一盆薄荷。\n\n它长得很慢，但每天都在变。\n\n我开始学着像它一样：\n不着急，把日子一寸一寸过好。",
    },
    {
      title: "地铁里的一本书",
      category: "日常",
      tags: ["阅读", "地铁", "安静"],
      content:
        "地铁里很吵，但我打开书的那一刻，世界就被按下了静音。\n\n人群像潮水，我像一块小小的礁石。\n\n我不需要赢过谁，只要守住自己的节奏。",
    },
  ];

  const stories = getStories();
  const existingSeedTitles = new Set(stories.filter((s) => s.userId === seedUserId).map((s) => s.title));
  const now = Date.now();
  const toAdd = seeded.filter((s) => !existingSeedTitles.has(s.title));
  if (!toAdd.length) return;

  const storyObjects = toAdd.map((s, i) => ({
    id: uid("st"),
    userId: seedUserId,
    title: s.title,
    category: s.category,
    tags: normalizeTags(s.tags.join(",")),
    content: s.content,
    images: [],
    likes: [],
    bookmarks: [],
    comments: [],
    createdAt: new Date(now - i * 1000 * 60 * 35).toISOString(),
    updatedAt: new Date(now - i * 1000 * 60 * 35).toISOString(),
  }));
  setStories([...storyObjects, ...stories]);
}

export function listStories() {
  return getStories();
}

export function createStory({ userId, title, category, content, tags, images }) {
  const stories = getStories();
  const story = {
    id: uid("st"),
    userId,
    title: String(title || "").trim().slice(0, 80),
    category,
    content: String(content || "").trim(),
    tags: normalizeTags(tags),
    images: images || [],
    likes: [],
    bookmarks: [],
    comments: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  stories.unshift(story);
  setStories(stories);
  return story;
}

export function toggleLike(storyId, userId) {
  return mutateStory(storyId, (s) => {
    const has = s.likes.includes(userId);
    s.likes = has ? s.likes.filter((x) => x !== userId) : [userId, ...s.likes];
  });
}

export function toggleBookmark(storyId, userId) {
  return mutateStory(storyId, (s) => {
    const has = s.bookmarks.includes(userId);
    s.bookmarks = has ? s.bookmarks.filter((x) => x !== userId) : [userId, ...s.bookmarks];
  });
}

export function addComment(storyId, userId, body) {
  const text = String(body || "").trim();
  if (!text) throw new Error("评论不能为空");
  if (text.length > 160) throw new Error("评论最多 160 字");
  return mutateStory(storyId, (s) => {
    s.comments.unshift({ id: uid("c"), userId, body: text, createdAt: nowIso() });
  });
}

export function deleteComment(storyId, commentId, userId) {
  return mutateStory(storyId, (s) => {
    const before = s.comments.length;
    s.comments = s.comments.filter((c) => !(c.id === commentId && c.userId === userId));
    if (s.comments.length === before) throw new Error("无法删除该评论");
  });
}

export function followUser(viewerId, targetId, on) {
  const users = getUsers();
  const idx = users.findIndex((u) => u.id === viewerId);
  if (idx < 0) throw new Error("用户不存在");
  const me = users[idx];
  const set = new Set(me.following || []);
  if (on) set.add(targetId);
  else set.delete(targetId);
  users[idx] = { ...me, following: Array.from(set) };
  setUsers(users);
  return publicUser(users[idx]);
}

export function mutateStory(storyId, mutator) {
  const stories = getStories();
  const idx = stories.findIndex((s) => s.id === storyId);
  if (idx < 0) throw new Error("故事不存在");
  const s = structuredClone(stories[idx]);
  mutator(s);
  s.updatedAt = nowIso();
  stories[idx] = s;
  setStories(stories);
  return s;
}

export const NOTIFICATION_TYPES = {
  LIKE: "like",
  BOOKMARK: "bookmark",
  COMMENT: "comment",
  FOLLOW: "follow",
  NEW_FOLLOWER: "newFollower",
};

function getNotifications() {
  return readJson(NOTIFICATIONS_KEY, []);
}

function setNotifications(notifications) {
  writeJson(NOTIFICATIONS_KEY, notifications);
}

export function createNotification({ type, fromUserId, toUserId, storyId, commentId, content }) {
  const notifications = getNotifications();
  const notification = {
    id: uid("n"),
    type,
    fromUserId,
    toUserId,
    storyId: storyId || null,
    commentId: commentId || null,
    content: content || null,
    isRead: false,
    createdAt: nowIso(),
  };
  notifications.unshift(notification);
  setNotifications(notifications);
  return notification;
}

export function getUserNotifications(userId) {
  const notifications = getNotifications();
  return notifications.filter((n) => n.toUserId === userId);
}

export function getUnreadCount(userId) {
  const notifications = getNotifications();
  return notifications.filter((n) => n.toUserId === userId && !n.isRead).length;
}

export function markNotificationAsRead(notificationId) {
  const notifications = getNotifications();
  const idx = notifications.findIndex((n) => n.id === notificationId);
  if (idx < 0) return null;
  notifications[idx].isRead = true;
  setNotifications(notifications);
  return notifications[idx];
}

export function markAllNotificationsAsRead(userId) {
  const notifications = getNotifications();
  notifications.forEach((n) => {
    if (n.toUserId === userId) {
      n.isRead = true;
    }
  });
  setNotifications(notifications);
}

export function deleteNotification(notificationId) {
  const notifications = getNotifications();
  const filtered = notifications.filter((n) => n.id !== notificationId);
  setNotifications(filtered);
}

export function clearAllNotifications(userId) {
  const notifications = getNotifications();
  const filtered = notifications.filter((n) => n.toUserId !== userId);
  setNotifications(filtered);
}
