/* ============================================================
   04_gameplay/monologue_system.js
   通道 B：极乐迪斯科式右侧文学观察独白系统
   - 监听 monologue:open / monologue:close
   - 根据 GameState（通电 / 断电之夜 / 停电清晨）自动选择对应文本变体
   - 记录 readLore 已读状态，管理段落推进与侧栏滑入动画
   ============================================================ */
(function (G) {
  "use strict";

  class MonologueSystem {
    /**
     * @param {G.Engine} engine
     */
    constructor(engine) {
      this.engine = engine || null;
      this.ui = null;

      this.open = false;
      this.loreId = null;
      this.title = "";
      /** @type {Array<{ voice: string, text: string }>} */
      this.beats = [];
      this.beatIndex = 0;
      this.onCloseCallback = null;

      // 侧栏平滑滑入进度（0=完全收起，1=完全展开）
      this.slideProgress = 0;

      if (this.engine && this.engine.events) {
        this.engine.events.on("monologue:open", (payload) => {
          this.openLore(payload);
        });
        this.engine.events.on("monologue:close", () => {
          this.close();
        });
        // 语言切换时，若当前正打开着观察独白，即时热切换对应语言文本并保持阅读进度
        this.engine.events.on("i18n:change", () => {
          if (!this.open || !this.loreId) return;
          const state = this.engine ? this.engine.state : null;
          const bank =
            G.I18N && G.I18N.isEn() && G.LORE_DATA_EN
              ? G.LORE_DATA_EN
              : G.LORE_DATA;
          const entry =
            (bank && bank[this.loreId]) ||
            (G.LORE_DATA && G.LORE_DATA[this.loreId]) ||
            null;
          if (entry) {
            const nextBeats = this._pickVariant(entry.variants, state);
            if (nextBeats && nextBeats.length > 0) {
              this.title = entry.title || this.loreId;
              this.beats = nextBeats;
              this.beatIndex = Math.min(this.beatIndex, nextBeats.length - 1);
            }
          }
        });
      }
    }

    /** 绑定右侧渲染 UI */
    setUI(ui) {
      this.ui = ui;
    }

    /** 是否处于打开状态 */
    isOpen() {
      return this.open;
    }

    /**
     * 打开一条观察独白
     * @param {string|{ loreId?:string, title?:string, beats?:Array, onClose?:Function }} payload
     */
    openLore(payload) {
      if (!payload) return;
      const p = typeof payload === "string" ? { loreId: payload } : payload;
      const loreId = p.loreId || null;
      const state = this.engine ? this.engine.state : null;

      let title = p.title || "";
      let beats = Array.isArray(p.beats) ? p.beats : null;

      // 从当前语言独白库（EN -> G.LORE_DATA_EN，ZH -> G.LORE_DATA）查找状态感知文本，缺失时回退中文库
      if (!beats && loreId) {
        const bank =
          G.I18N && G.I18N.isEn() && G.LORE_DATA_EN
            ? G.LORE_DATA_EN
            : G.LORE_DATA;
        const entry =
          (bank && bank[loreId]) ||
          (G.LORE_DATA && G.LORE_DATA[loreId]) ||
          null;
        if (entry) {
          title = title || entry.title || loreId;
          beats = this._pickVariant(entry.variants, state);
        }
      }

      if (!beats || beats.length === 0) {
        const isEn = Boolean(G.I18N && G.I18N.isEn());
        title = title || (isEn ? "Inspection" : "观察");
        beats = [
          {
            voice: "寂静",
            text: isEn
              ? "It rests there quietly, making no sound at all."
              : "它静静地停在那里，没有发出任何声音。",
          },
        ];
      }

      this.loreId = loreId;
      this.title = title;
      this.beats = beats;
      this.beatIndex = 0;
      this.onCloseCallback = typeof p.onClose === "function" ? p.onClose : null;
      this.open = true;

      if (loreId && state) {
        state.markLoreRead(loreId);
      }
      if (this.engine && this.engine.events) {
        this.engine.events.emit("audio:sfx", { id: "monologue" });
      }
    }

    /** 根据通电/断电/Day 2 状态选取最贴合的独白变体 */
    _pickVariant(variants, state) {
      if (!variants) return null;
      if (Array.isArray(variants)) return variants;

      const order = [];
      if (state && state.power) {
        order.push("power_on", "default", "power_off");
      } else if (state && state.day >= 2) {
        order.push("day2_morning", "power_off", "default", "power_on");
      } else {
        order.push("power_off", "default", "day2_morning", "power_on");
      }

      for (let i = 0; i < order.length; i++) {
        const key = order[i];
        if (Array.isArray(variants[key]) && variants[key].length > 0) {
          return variants[key];
        }
      }

      const keys = Object.keys(variants);
      for (let i = 0; i < keys.length; i++) {
        if (Array.isArray(variants[keys[i]]) && variants[keys[i]].length > 0) {
          return variants[keys[i]];
        }
      }
      return null;
    }

    /** 推进到下一段独白；若已是最后一段则关闭 */
    advance() {
      if (!this.open) return;
      if (this.beatIndex < this.beats.length - 1) {
        this.beatIndex += 1;
        if (this.engine && this.engine.events) {
          this.engine.events.emit("audio:sfx", { id: "monologue" });
        }
      } else {
        this.close();
      }
    }

    /** 关闭独白栏并触发回调 */
    close() {
      if (!this.open) return;
      this.open = false;
      const cb = this.onCloseCallback;
      this.onCloseCallback = null;
      if (cb) {
        cb();
      }
    }

    /** 每帧更新滑入/滑出缓动 */
    update(dt) {
      const target = this.open ? 1 : 0;
      const t = 1 - Math.exp(-12 * dt);
      this.slideProgress = G.Math.lerp(this.slideProgress, target, t);
      if (Math.abs(this.slideProgress - target) < 0.005) {
        this.slideProgress = target;
      }
    }

    /** Pass 6 渲染入口（委托给 G.MonologueUI） */
    render(sctx, time, engine) {
      if (!this.ui && G.MonologueUI) {
        this.ui = new G.MonologueUI(this);
      }
      if (this.ui && (this.open || this.slideProgress > 0.01)) {
        this.ui.render(sctx, time, engine || this.engine);
      }
    }

    /** 处理指针点击：点栏内推进，点栏外收起 */
    handlePointerDown(sx, sy) {
      if (!this.open) return false;
      const panelW = this.ui ? this.ui.panelWidth : 380;
      const panelX = G.CONFIG.SCREEN_W - panelW;

      if (sx >= panelX) {
        this.advance();
      } else {
        this.close();
      }
      return true;
    }

    /** 键盘推进与关闭 */
    handleKeyDown(code) {
      if (!this.open) return false;
      if (code === "Space" || code === "Enter") {
        this.advance();
        return true;
      }
      if (code === "Escape") {
        this.close();
        return true;
      }
      return false;
    }
  }

  G.MonologueSystem = MonologueSystem;
})(window.G = window.G || {});
