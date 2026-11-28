/* ============================================================
   05_interactions/mi_curtain.js
   场景内直接拖拽控制器：卧室窗帘（G.CurtainController）
   - 第二幕断电后支持鼠标按住窗帘水平拖拽，平滑映射到 state.flags.curtainProgress (0..1)
   - 同时支持无拖拽点击一键开合，降低操作门槛
   - 第二幕首次拉过 0.7 时触发轻量感悟并在月光光束中爆发飘浮微尘
   ============================================================ */
(function (G) {
  "use strict";

  class CurtainController {
    /**
     * @param {G.RoomScene} scene 所属房间场景
     * @param {{ x: number, y: number, w: number, h: number }} windowRect 窗户世界矩形
     */
    constructor(scene, windowRect) {
      this.scene = scene || null;
      this.windowRect = windowRect || { x: 160, y: 16, w: 80, h: 44 };

      this.dragging = false;
      this._startX = 0;
      this._startProgress = 0;
      this._grabSide = 1; // -1=左半帘（向左拉为开）, +1=右半帘（向右拉为开）
      this._moved = false;
      this._act2OpenedNotified = false;
    }

    /** 更新窗户交互矩形 */
    setWindowRect(rect) {
      if (rect) this.windowRect = rect;
    }

    /** 当前是否正在拖拽窗帘 */
    isDragging() {
      return this.dragging;
    }

    /** 重置拖拽状态（切房或重进场景时调用） */
    reset() {
      this.dragging = false;
      this._moved = false;
    }

    /** 获取当前窗帘进度 [0..1] */
    _getProgress(state) {
      if (!state || !state.flags) return 0;
      if (typeof state.flags.curtainProgress === "number") {
        return G.Math.clamp(state.flags.curtainProgress, 0, 1);
      }
      return state.flags.curtainOpen ? 1 : 0;
    }

    /** 写入窗帘进度并处理第二幕首次拉开的叙事反馈与微尘爆发 */
    _applyProgress(nextProgress) {
      if (!this.scene || !this.scene.engine) return;
      const engine = this.scene.engine;
      const state = engine.state;
      if (!state || !state.flags) return;

      const p = G.Math.clamp(nextProgress, 0, 1);
      state.flags.curtainProgress = p;
      state.flags.curtainOpen = p > 0.65;

      // 第二幕断电夜首次拉开超过 0.7：冷月光落入房间 + 光束微尘爆发
      if (
        state.act === 2 &&
        !state.power &&
        !this._act2OpenedNotified &&
        p > 0.7
      ) {
        this._act2OpenedNotified = true;
        engine.events.emit("thought:show", {
          text: "电机没动静。你攥住拉绳往外一拽，窗帘哗啦滑开，冷月光铺了一地。",
          duration: 3.6,
        });
        this._spawnLightShaftDust(engine);
      }
    }

    /** 在窗户投下的月光光束中爆发飘浮微尘粒子 */
    _spawnLightShaftDust(engine) {
      if (!engine || !engine.particles) return;
      const r = this.windowRect;
      const cx = r.x + r.w * 0.5;
      const topY = r.y + r.h + 4;

      for (let i = 0; i < 18; i++) {
        const depth = Math.random(); // 0=窗台附近, 1=地板光斑处
        const halfSpread = 22 + depth * 28;
        engine.particles.emit("dustMote", {
          x: cx + (Math.random() - 0.5) * halfSpread * 2,
          y: topY + depth * 96,
          vx: (Math.random() - 0.5) * 6,
          vy: -2 - Math.random() * 3.5,
          color: i % 3 === 0 ? G.CONFIG.PAL.cream1 : G.CONFIG.PAL.night4,
          alpha: 0.75,
          life: 3.2 + Math.random() * 2.4,
        });
      }
    }

    /**
     * 世界坐标按下检测
     * @returns {boolean} true 表示由窗帘控制器消费本次输入
     */
    onPointerDown(wx, wy) {
      if (!this.scene || !this.scene.engine) return false;
      if (!G.Math.rectContains(this.windowRect, wx, wy)) return false;

      const engine = this.scene.engine;
      const state = engine.state;
      if (!state) return false;

      // 第一幕通电时窗帘由智能中控或热点触发，不启用手动强拉
      if (state.act === 1 && state.power) {
        return false;
      }

      // 第二幕需走近窗边才能动手拉窗帘（与 bedroom_window 热点使用完全一致的锚点与距离）
      const anchor = {
        x: this.windowRect.x + this.windowRect.w * 0.5,
        y: 74,
      };
      if (
        typeof this.scene.isInRange === "function" &&
        !this.scene.isInRange({ rect: this.windowRect, anchor: anchor, interactDist: 48 })
      ) {
        engine.events.emit("thought:show", {
          text: "够不着拉绳，得再走近窗边两步。",
          duration: 2.0,
        });
        return true;
      }

      this.dragging = true;
      this._startX = wx;
      this._startProgress = this._getProgress(state);
      // 抓住左半边向左拖为开，抓住右半边向右拖为开
      const midX = this.windowRect.x + this.windowRect.w * 0.5;
      this._grabSide = wx < midX ? -1 : 1;
      this._moved = false;
      return true;
    }

    /** 世界坐标移动更新 */
    onPointerMove(wx) {
      if (!this.dragging) return false;
      const dx = wx - this._startX;
      if (!this._moved && Math.abs(dx) >= 3) {
        this._moved = true;
        if (this.scene && this.scene.engine && this.scene.engine.events) {
          this.scene.engine.events.emit("audio:sfx", { id: "curtain" });
        }
      }

      const span = Math.max(24, this.windowRect.w * 0.52);
      const signedDelta = dx * this._grabSide;
      const next = G.Math.clamp(this._startProgress + signedDelta / span, 0, 1);
      this._applyProgress(next);
      return true;
    }

    /** 世界坐标松开：若未明显拖拽则按点击一键开合 */
    onPointerUp(_wx, _wy, wasDrag) {
      if (!this.dragging) return false;
      this.dragging = false;

      const engine = this.scene ? this.scene.engine : null;
      const state = engine ? engine.state : null;
      if (!state) return true;

      const cur = this._getProgress(state);
      if (!this._moved && !wasDrag) {
        // 无拖拽点击：直接切换开/合
        const target = cur > 0.5 ? 0 : 1;
        this._applyProgress(target);
        if (engine && engine.events) {
          engine.events.emit("audio:sfx", { id: "curtain" });
        }
      } else {
        // 拖拽松手时轻微吸附至两端，保持视觉利落
        if (cur < 0.08) this._applyProgress(0);
        else if (cur > 0.92) this._applyProgress(1);
      }
      return true;
    }
  }

  G.CurtainController = CurtainController;
})(window.G = window.G || {});
