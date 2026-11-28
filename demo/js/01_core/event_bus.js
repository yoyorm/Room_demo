/* ============================================================
   01_core/event_bus.js
   发布-订阅事件总线（Observer 模式，类比 Qt Signal/Slot）
   ============================================================ */
(function (G) {
  "use strict";

  class EventBus {
    constructor() {
      /** @type {Map<string, Set<Function>>} */
      this._listeners = new Map();
    }

    /**
     * 订阅事件
     * @param {string} event 事件名（如 "state:changed", "audio:sfx"）
     * @param {Function} handler 回调函数
     * @returns {Function} 取消订阅函数
     */
    on(event, handler) {
      if (typeof handler !== "function") return function () {};
      let set = this._listeners.get(event);
      if (!set) {
        set = new Set();
        this._listeners.set(event, set);
      }
      set.add(handler);
      return () => this.off(event, handler);
    }

    /**
     * 取消订阅
     * @param {string} event
     * @param {Function} handler
     */
    off(event, handler) {
      const set = this._listeners.get(event);
      if (!set) return;
      set.delete(handler);
      if (set.size === 0) {
        this._listeners.delete(event);
      }
    }

    /**
     * 发布事件
     * @param {string} event
     * @param {*} payload
     */
    emit(event, payload) {
      const set = this._listeners.get(event);
      if (!set || set.size === 0) return;
      // 拷贝快照遍历，避免回调中增删监听器导致遗漏
      const list = Array.from(set);
      for (let i = 0; i < list.length; i++) {
        list[i](payload);
      }
    }

    /** 清空指定事件或全部监听 */
    clear(event) {
      if (typeof event === "string") {
        this._listeners.delete(event);
      } else {
        this._listeners.clear();
      }
    }
  }

  G.EventBus = EventBus;
})(window.G = window.G || {});
