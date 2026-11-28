/* ============================================================
   01_core/game_state.js
   单一事实数据源（Single Source of Truth）
   严格遵循《架构设计文档》3.2 节数据结构定义
   ============================================================ */
(function (G) {
  "use strict";

  function createInitialData() {
    return {
      // 宏观阶段
      act: 1, // 1=第一幕便利(通电) | 2=第二幕失效(断电) | 3=第三幕离开
      day: 1, // 1=断电之夜 | 2=停电清晨
      timeLabel: "07:00",
      power: true, // 仅第一幕为 true，进入第二幕永久 false
      currentRoom: "bedroom",

      // 唯一核心生存数值（0~100）
      hunger: 75,

      // 背包数组：每项 { id, name, icon, count }
      inventory: [],
      equipped: null, // 当前手持物品 id（如 "flashlight"）

      // 剧情与解谜标志位
      flags: {
        act1CurtainDone: false,
        act1BreakfastDone: false,
        act1VideoWatched: false,

        curtainOpen: false, // 布尔或 [0..1] 进度；兼容渐进拖拽
        curtainProgress: 0, // 0~1 窗帘开启平滑进度
        hasFlashlight: false,
        robotDisassembled: false,
        radioTuned: false,
        mealsCooked: 0,
        ateMealDay1: false,
        sleepHintShown: false,

        neighborMet: false,
        neighborFed: false,
        neighborToolTaken: false,

        matLifted: false,
        lockCoverPried: false,
        doorUnlocked: false,
      },

      // 已阅读过的环境观察物件集合 { [loreId]: true }
      readLore: {},
    };
  }

  class GameState {
    /**
     * @param {G.EventBus} [eventBus] 可选事件总线，用于广播状态/物品变化
     */
    constructor(eventBus) {
      this._bus = eventBus || null;
      this.reset();
    }

    /** 绑定事件总线 */
    setEventBus(eventBus) {
      this._bus = eventBus;
    }

    /** 重置为初始开局状态 */
    reset() {
      const init = createInitialData();
      this.act = init.act;
      this.day = init.day;
      this.timeLabel = init.timeLabel;
      this.power = init.power;
      this.currentRoom = init.currentRoom;
      this.hunger = init.hunger;
      this.inventory = init.inventory;
      this.equipped = init.equipped;
      this.flags = init.flags;
      this.readLore = init.readLore;
      this._emitChanged("reset");
    }

    /** 广播状态变更 */
    _emitChanged(reason) {
      if (this._bus) {
        this._bus.emit("state:changed", { reason: reason || "update", state: this });
      }
    }

    /**
     * 调整饥饿值并钳制在 [minVal, 100]
     * @param {number} delta 增量
     * @param {number} [minVal=15] 最低下限（不致死设计）
     */
    addHunger(delta, minVal) {
      const floor = typeof minVal === "number" ? minVal : 15;
      const prev = this.hunger;
      this.hunger = G.Math.clamp(Math.round(this.hunger + delta), floor, 100);
      if (this._bus && this.hunger !== prev) {
        this._bus.emit("hunger:delta", {
          prev: prev,
          next: this.hunger,
          delta: this.hunger - prev,
        });
        this._emitChanged("hunger");
      }
      return this.hunger;
    }

    /**
     * 添加物品到背包（相同 id 自动叠加）
     * @param {{ id: string, name: string, icon?: string, count?: number }} item
     */
    addItem(item) {
      if (!item || !item.id) return false;
      const addCount = Math.max(1, item.count || 1);
      const existing = this.getItem(item.id);
      if (existing) {
        existing.count += addCount;
      } else {
        this.inventory.push({
          id: item.id,
          name: item.name || item.id,
          icon: item.icon || item.id,
          count: addCount,
        });
      }
      if (this._bus) {
        this._bus.emit("item:acquired", {
          id: item.id,
          name: item.name || item.id,
          count: addCount,
        });
      }
      this._emitChanged("item:add");
      return true;
    }

    /** 查询物品对象 */
    getItem(id) {
      for (let i = 0; i < this.inventory.length; i++) {
        if (this.inventory[i].id === id) return this.inventory[i];
      }
      return null;
    }

    /** 是否拥有指定数量物品 */
    hasItem(id, minCount) {
      const need = typeof minCount === "number" ? minCount : 1;
      return this.getItemCount(id) >= need;
    }

    /** 获取指定物品数量 */
    getItemCount(id) {
      const item = this.getItem(id);
      return item ? item.count : 0;
    }

    /**
     * 消耗/移除物品
     * @param {string} id
     * @param {number} [count=1]
     */
    removeItem(id, count) {
      const n = Math.max(1, count || 1);
      for (let i = 0; i < this.inventory.length; i++) {
        if (this.inventory[i].id === id) {
          const item = this.inventory[i];
          if (item.count < n) return false;
          item.count -= n;
          if (item.count <= 0) {
            this.inventory.splice(i, 1);
            if (this.equipped === id) {
              this.equipped = null;
            }
          }
          if (this._bus) {
            this._bus.emit("item:consumed", { id: id, name: item.name, count: n });
          }
          this._emitChanged("item:remove");
          return true;
        }
      }
      return false;
    }

    /** 标记某条环境观察独白已读 */
    markLoreRead(loreId) {
      if (!loreId) return;
      if (!this.readLore[loreId]) {
        this.readLore[loreId] = true;
        this._emitChanged("lore:read");
      }
    }

    /** 检查独白是否已读 */
    isLoreRead(loreId) {
      return Boolean(this.readLore[loreId]);
    }

    /**
     * 是否已完成 Day 1 断电之夜的核心探索与温饱，可以安心回卧室入睡推进至清晨
     * @returns {boolean}
     */
    isReadyForSleep() {
      if (!this.flags) return false;
      return Boolean(
        this.act === 2 &&
          !this.power &&
          this.day === 1 &&
          (this.flags.radioTuned || this.flags.neighborMet) &&
          (this.flags.ateMealDay1 || (this.flags.mealsCooked || 0) >= 1)
      );
    }

    /**
     * 若满足 Day 1 入睡条件且尚未提示过，仅触发一次温和的回卧室休息头顶气泡
     * 默认使用 queue: true，避免覆盖刚触发的吃饭/递餐等重要气泡
     * @param {G.EventBus} events
     * @param {{ queue?: boolean }} [opts]
     * @returns {boolean}
     */
    tryEmitSleepCue(events, opts) {
      if (!events || !this.isReadyForSleep() || this.flags.sleepHintShown) {
        return false;
      }
      this.flags.sleepHintShown = true;
      const shouldQueue = opts && typeof opts.queue === "boolean" ? opts.queue : true;
      events.emit("thought:show", {
        text: "今晚能弄明白的都差不多了，眼皮也沉得厉害。回卧室床上睡一觉，等天亮再想办法出门吧。",
        duration: 4.8,
        queue: shouldQueue,
      });
      return true;
    }

    /**
     * 叙事时间线显示标题（与内部 day=1/2 逻辑解耦，保证既有触发器与 URL 参数零回归）
     * - 第一幕通电托管日：DAY 00 · 托管日
     * - 第二幕断电之夜（day===1）：停摆第 4 天
     * - 第二幕次日清晨及以上（day>=2）：停摆第 5 天
     */
    getDayHeader() {
      if (this.act === 1 && this.power) {
        return "DAY 00 · 托管日";
      }
      if (this.day === 1) {
        return "停摆第 4 天";
      }
      return "停摆第 5 天";
    }

    /**
     * 解析 URL 调试参数（如 ?room=living_kitchen&day=1&act=2&flashlight=1）
     * 方便开发验收与录屏直达任意测试点
     */
    applyUrlOverrides() {
      if (typeof window === "undefined" || !window.location) return;
      let params;
      try {
        params = new URLSearchParams(window.location.search);
      } catch (_err) {
        return;
      }

      const actParam = params.get("act");
      if (actParam !== null) {
        const parsedAct = parseInt(actParam, 10);
        if (parsedAct >= 1 && parsedAct <= 3) {
          this.act = parsedAct;
          this.power = parsedAct === 1;
          if (parsedAct === 2) {
            this.timeLabel = this.day === 2 ? "06:30" : "22:15";
            this.hunger = 48;
          }
        }
      }

      const dayParam = params.get("day");
      if (dayParam !== null) {
        const parsedDay = parseInt(dayParam, 10);
        if (parsedDay === 1 || parsedDay === 2) {
          this.day = parsedDay;
          if (parsedDay === 2) {
            this.act = Math.max(this.act, 2);
            this.power = false;
            this.timeLabel = "06:30";
          } else if (this.act === 2) {
            this.timeLabel = "22:15";
          }
        }
      }

      const roomParam = params.get("room");
      if (roomParam) {
        this.currentRoom = roomParam;
        if (roomParam === "ending") {
          this.act = 3;
          this.day = 2;
          this.power = false;
          this.timeLabel = "07:10";
        } else if (roomParam === "stairwell") {
          this.act = 3;
          this.day = 2;
          this.power = false;
          this.timeLabel = "07:05";
        } else if (roomParam === "devlab") {
          // 幕后工坊独立展区：保持干净默认战役状态，不误改第一幕供电标记
        } else if (roomParam !== "bedroom" && this.act === 1) {
          // 如果直接跳往非卧室房间，自动切到第二幕断电状态
          this.act = 2;
          this.power = false;
          this.timeLabel = this.day === 2 ? "06:30" : "22:15";
          this.hunger = 48;
        }
      }

      if (params.get("flashlight") === "1") {
        this.flags.hasFlashlight = true;
        if (!this.hasItem("flashlight")) {
          this.addItem({ id: "flashlight", name: "手电筒", icon: "flashlight", count: 1 });
        }
        this.equipped = "flashlight";
      }

      if (params.get("curtain") === "1") {
        this.flags.curtainOpen = true;
        this.flags.curtainProgress = 1;
      }

      if (params.get("fed") === "1") {
        this.flags.neighborFed = true;
      }

      const mealsParam = params.get("meals");
      if (mealsParam !== null) {
        const mealsCount = parseInt(mealsParam, 10);
        if (mealsCount > 0) {
          this.addItem({
            id: "hot_meal",
            name: "热罐头饭",
            icon: "hot_meal",
            count: mealsCount,
          });
        }
      }

      if (params.get("tools") === "1") {
        this.flags.hasKitchenTools = true;
        if (!this.hasItem("opener")) {
          this.addItem({ id: "opener", name: "手动开罐器", icon: "opener", count: 1 });
        }
        if (!this.hasItem("matches")) {
          this.addItem({ id: "matches", name: "火柴盒", icon: "matches", count: 1 });
        }
      }

      if (params.get("battery") === "1") {
        if (!this.hasItem("battery")) {
          this.addItem({ id: "battery", name: "旧电池", icon: "battery", count: 1 });
        }
      }

      if (params.get("key") === "1") {
        this.flags.matLifted = true;
        if (!this.hasItem("key")) {
          this.addItem({ id: "key", name: "备用钥匙", icon: "key", count: 1 });
        }
      }

      const toolParam = params.get("tool");
      if (toolParam === "screwdriver") {
        this.flags.neighborFed = true;
        this.flags.neighborToolTaken = true;
        if (!this.hasItem("screwdriver")) {
          this.addItem({ id: "screwdriver", name: "小螺丝刀", icon: "screwdriver", count: 1 });
        }
      } else if (toolParam === "coin") {
        if (!this.hasItem("coin")) {
          this.addItem({ id: "coin", name: "厚硬币", icon: "coin", count: 1 });
        }
      }

      this._emitChanged("urlOverrides");
    }
  }

  G.GameState = GameState;
})(window.G = window.G || {});
