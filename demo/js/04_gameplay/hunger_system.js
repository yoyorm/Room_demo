/* ============================================================
   04_gameplay/hunger_system.js
   饥饿与核心叙事动线系统
   - 第二幕随移动与体力动作极温和下降，最低钳制在 15（永不致死）
   - 食用热罐头饭恢复 +35 饥饿，并与 Day 1 安心入睡条件联动
   ============================================================ */
(function (G) {
  "use strict";

  class HungerSystem {
    /**
     * @param {G.Engine} [engine]
     */
    constructor(engine) {
      this.engine = engine || null;
      this.FLOOR = 15;
      this.MEAL_RESTORE = 35;
      this.SLEEP_MIN_HUNGER = 60;

      // 第二幕每移动约 340 世界像素温和扣减 1 点饱腹度
      this.PIXELS_PER_POINT = 340;
      this._moveAccum = 0;
    }

    /**
     * 角色移动时由 RoomScene 调用
     * @param {number} distPx 本帧移动距离（世界像素）
     * @param {number} _dt
     * @param {G.GameState} state
     */
    onPlayerMove(distPx, _dt, state) {
      if (!state || state.act !== 2 || state.power) return;
      if (distPx <= 0 || state.hunger <= this.FLOOR) return;

      this._moveAccum += distPx;
      if (this._moveAccum >= this.PIXELS_PER_POINT) {
        const drop = Math.floor(this._moveAccum / this.PIXELS_PER_POINT);
        this._moveAccum -= drop * this.PIXELS_PER_POINT;
        state.addHunger(-drop, this.FLOOR);
      }
    }

    /**
     * 体力动作（如手动开罐、搬动物件、撬锁）的轻量饥饿消耗
     * @param {number} amount 正整数消耗量
     * @param {G.GameState} state
     */
    drainAction(amount, state) {
      if (!state || state.act !== 2 || state.power) return;
      const loss = Math.max(0, amount || 0);
      if (loss > 0) {
        state.addHunger(-loss, this.FLOOR);
      }
    }

    /**
     * 食用一份热食（hot_meal）
     * @param {G.GameState} state
     * @param {G.EventBus} [events]
     * @returns {boolean} 是否成功食用
     */
    consumeMeal(state, events) {
      if (!state) return false;
      if (state.hasItem("hot_meal")) {
        state.removeItem("hot_meal", 1);
      }

      state.addHunger(this.MEAL_RESTORE, this.FLOOR);
      if (state.day === 1) {
        state.flags.ateMealDay1 = true;
      }

      if (events) {
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text: "热气扑得眼前发花，一口咸汤落进空胃里，手脚跟着一点点回暖。",
          duration: 3.2,
        });
        if (typeof state.tryEmitSleepCue === "function") {
          state.tryEmitSleepCue(events, { queue: true });
        }
      }
      return true;
    }

    /**
     * 检查当前是否满足 Day 1 夜晚安心入睡的条件
     * @param {G.GameState} state
     * @returns {boolean}
     */
    canSleepComfortably(state) {
      if (!state) return false;
      return Boolean(state.flags.ateMealDay1 || state.hunger >= this.SLEEP_MIN_HUNGER);
    }
  }

  G.HungerSystem = HungerSystem;
})(window.G = window.G || {});
