import {
  createNotification,
  NOTIFICATION_TYPES,
} from "./notification.js";

/**
 * 模拟 WebSocket 类
 * 用于在纯前端环境中模拟实时通知推送功能
 * 当有新通知时，通过事件通知 UI 更新
 */
class MockWebSocket {
  constructor() {
    this.listeners = new Map();
    this.connected = false;
    this.userId = null;
  }

  /**
   * 连接到模拟 WebSocket 服务
   * @param {string} userId - 当前用户ID
   */
  connect(userId) {
    if (this.connected) return;
    this.userId = userId;
    this.connected = true;
    this._emit("connected", { userId });
  }

  /**
   * 断开连接
   */
  disconnect() {
    this.connected = false;
    this.userId = null;
    this._emit("disconnected", {});
  }

  /**
   * 添加事件监听器
   * @param {string} event - 事件名
   * @param {Function} callback - 回调函数
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
  }

  /**
   * 移除事件监听器
   * @param {string} event - 事件名
   * @param {Function} callback - 要移除的回调函数
   */
  off(event, callback) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.delete(callback);
    }
  }

  /**
   * 触发事件
   * @param {string} event - 事件名
   * @param {*} data - 事件数据
   */
  _emit(event, data) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach((cb) => {
        try {
          cb(data);
        } catch (e) {
            console.error(`MockWebSocket 事件处理错误 [${event}]:`, e);
          }
      });
    }
  }

  /**
   * 发送通知（模拟服务端推送）
   * 当其他用户执行了某些操作时调用此方法
   * @param {Object} notificationData - 通知数据
   * @param {string} notificationData.type - 通知类型
   * @param {string} notificationData.toUserId - 接收用户ID
   * @param {string} notificationData.fromUserId - 发送用户ID
   * @param {string} [notificationData.storyId] - 关联故事ID
   * @param {string} [notificationData.storyTitle] - 关联故事标题
   * @param {string} [notificationData.commentContent] - 评论内容
   */
  pushNotification(notificationData) {
    const notification = createNotification(notificationData);
    if (notification) {
      this._emit("notification", notification);
    }
    return notification;
  }
}

// 创建单例实例
export const mockWebSocket = new MockWebSocket();

export { NOTIFICATION_TYPES };

export default mockWebSocket;
