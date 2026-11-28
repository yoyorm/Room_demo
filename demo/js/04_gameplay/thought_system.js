/* ============================================================
   04_gameplay/thought_system.js
   通道 A：轻量世界内头顶浮动气泡系统
   监听 thought:show，支持打字机逐字浮现、自动淡出与点击快进/关闭
   （视觉渲染交由 07_ui/ui_overlays.js，保持逻辑与绘制分离）
   ============================================================ */
(function (G) {
  "use strict";

  class ThoughtSystem {
    /**
     * @param {G.EventBus} [events]
     */
    constructor(events) {
      this.events = events || null;
      this.charsPerSec = 28;
      this.fadeOutDuration = 0.42;

      /** @type {Object|null} */
      this.active = null;
      /** @type {Array<Object>} */
      this.queue = [];

      if (this.events) {
        this._unsub = this.events.on("thought:show", (payload) => {
          this.show(payload);
        });
        // 语言热切换时同步重译当前与队列中的气泡文本
        this._unsubLang = this.events.on("i18n:change", () => {
          const retranslate = (entry) => {
            if (!entry || !entry.rawText) return;
            entry.text = G.I18N ? G.I18N.t(entry.rawText) : entry.rawText;
            entry.revealed = Math.min(entry.revealed, entry.text.length);
          };
          retranslate(this.active);
          for (let i = 0; i < this.queue.length; i++) {
            retranslate(this.queue[i]);
          }
        });
      }
    }

    /**
     * 显示一条轻量气泡
     * @param {string|{ text:string, duration?:number, worldPos?:{x:number,y:number}, queue?:boolean }} payload
     */
    show(payload) {
      if (!payload) return;
      // 保留 worldPos 对象引用（传入动态 NPC 的 headPos 时气泡每帧实时跟随移动）
      const worldPosRef =
        typeof payload !== "string" &&
        payload.worldPos &&
        typeof payload.worldPos === "object"
          ? payload.worldPos
          : null;

      const rawText =
        typeof payload === "string" ? payload : String(payload.text || "");
      const text = G.I18N ? G.I18N.t(rawText) : rawText;

      const item =
        typeof payload === "string"
          ? { text: text, rawText: rawText, worldPos: null }
          : {
              text: text,
              rawText: rawText,
              duration: payload.duration,
              worldPos: worldPosRef,
              queue: Boolean(payload.queue),
            };
      if (!item.text) return;

      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const charTime = isEn ? 0.032 : 0.085;
      const autoDur = Math.max(2.2, Math.min(5.6, 1.4 + item.text.length * charTime));
      const baseDur = typeof item.duration === "number" ? item.duration : autoDur;
      // 英文长句略增可读停留时长，同时加快逐字显现速度
      const finalDur = isEn ? Math.max(baseDur, Math.min(5.8, 1.6 + item.text.length * 0.028)) : baseDur;

      const entry = {
        rawText: item.rawText,
        text: item.text,
        duration: finalDur,
        worldPos: item.worldPos,
        elapsed: 0,
        revealed: 0,
      };

      if (item.queue && this.active) {
        this.queue.push(entry);
      } else {
        this.active = entry;
      }
    }

    /** 获取当前语言下的打字机速率 */
    _getCharsPerSec(entry) {
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      if (!isEn || !entry) return this.charsPerSec;
      const minRate = Math.ceil(entry.text.length / Math.max(0.75, entry.duration * 0.48));
      return Math.max(58, minRate);
    }

    /** 每帧更新打字机进度与自动淡出 */
    update(dt) {
      if (!this.active) {
        if (this.queue.length > 0) {
          this.active = this.queue.shift();
        }
        return;
      }

      const cur = this.active;
      const cps = this._getCharsPerSec(cur);
      cur.elapsed += dt;
      cur.revealed = Math.min(
        cur.text.length,
        Math.floor(cur.elapsed * cps)
      );

      if (cur.elapsed >= cur.duration + this.fadeOutDuration) {
        this.active = this.queue.length > 0 ? this.queue.shift() : null;
      }
    }

    /** 点击推进：未打完则瞬间补全，已打完则提前淡出/切换下一条 */
    advanceOrDismiss() {
      if (!this.active) return false;
      const cur = this.active;
      const cps = this._getCharsPerSec(cur);
      if (cur.revealed < cur.text.length) {
        cur.revealed = cur.text.length;
        cur.elapsed = Math.max(cur.elapsed, cur.text.length / cps);
      } else {
        this.active = this.queue.length > 0 ? this.queue.shift() : null;
      }
      return true;
    }

    /** 清空全部气泡 */
    clear() {
      this.active = null;
      this.queue.length = 0;
    }

    /** 供 OverlaysUI 读取的当前渲染快照 */
    getVisibleState() {
      if (!this.active) return null;
      const cur = this.active;
      let alpha = 1;
      if (cur.elapsed < 0.14) {
        alpha = cur.elapsed / 0.14;
      } else if (cur.elapsed > cur.duration) {
        alpha = 1 - (cur.elapsed - cur.duration) / this.fadeOutDuration;
      }
      alpha = G.Math.clamp(alpha, 0, 1);

      return {
        fullText: cur.text,
        visibleText: cur.text.slice(0, Math.max(1, cur.revealed)),
        alpha: alpha,
        worldPos: cur.worldPos,
      };
    }
  }

  G.ThoughtSystem = ThoughtSystem;
})(window.G = window.G || {});
