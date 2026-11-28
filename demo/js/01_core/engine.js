/* ============================================================
   01_core/engine.js
   核心引擎总控（Game Loop + Scene FSM + Modal Stack + 统一转场）
   ============================================================ */
(function (G) {
  "use strict";

  class Engine {
    /**
     * @param {HTMLCanvasElement|string} canvasOrId 主画布或元素 ID
     */
    constructor(canvasOrId) {
      this.canvas =
        typeof canvasOrId === "string"
          ? document.getElementById(canvasOrId)
          : canvasOrId;

      // 核心子系统
      this.events = new G.EventBus();
      this.state = new G.GameState(this.events);
      this.camera = new G.Camera(G.CONFIG.WORLD_W, G.CONFIG.WORLD_H);
      this.input = new G.InputManager(this.camera);

      // 渲染子系统（在 init() 中装配）
      this.sprites = null;
      this.particles = null;
      this.pipeline = null;

      // 可选上层子系统挂载槽位（由装配层注入，保持下层零耦合）
      this.thought = null;
      this.monologue = null;
      this.hud = null;
      this.overlays = null;
      this.audio = null;

      // 场景注册表与当前场景
      /** @type {Map<string, Object>} */
      this._scenes = new Map();
      this.currentScene = null;
      this.currentSceneId = null;

      // Layer 2 弹窗栈（特写微交互等）
      /** @type {Array<Object>} */
      this._modalStack = [];

      // 统一黑屏转场状态机（idle | fade_out | hold | fade_in）
      this.transition = {
        phase: "idle",
        alpha: 0,
        timer: 0,
        fadeOutDuration: 0.38,
        fadeInDuration: 0.45,
        holdDuration: 0,
        text: null, // { title?, subtitle?, lines?: string[], duration? }
        targetId: null,
        targetOpts: null,
      };

      // 像素级 Glitch 后处理状态（监听 fx:glitch 事件驱动）
      this.glitch = {
        intensity: 0,
        timer: 0,
        duration: 0,
      };

      // 主循环状态
      this._running = false;
      this._rafId = 0;
      this._lastTime = 0;
      this.elapsed = 0;
      this.initialized = false;
    }

    /**
     * 初始化渲染管线、预烘焙资源与输入路由
     */
    init() {
      if (this.initialized) return this;
      if (!this.canvas) {
        throw new Error("Engine.init: 找不到主 Canvas 元素 #game");
      }

      // 初始化渲染层资源
      if (G.SpriteCache) {
        this.sprites = new G.SpriteCache();
        this.sprites.bakeAll();
      }
      if (G.ParticleSystem) {
        this.particles = new G.ParticleSystem(260);
      }
      if (G.RenderPipeline) {
        this.pipeline = new G.RenderPipeline(this.canvas, {
          particles: this.particles,
        });
      }

      // 挂载输入监听并连接统一路由
      this.input.attach(this.canvas);
      this.input.onPointerDown = (sx, sy, e) => this._handlePointerDown(sx, sy, e);
      this.input.onPointerMove = (sx, sy, e) => this._handlePointerMove(sx, sy, e);
      this.input.onPointerUp = (sx, sy, e, wasDrag) =>
        this._handlePointerUp(sx, sy, e, wasDrag);
      this.input.onKeyDown = (code, e, isRepeat) =>
        this._handleKeyDown(code, e, isRepeat);

      // 订阅故障像素特效事件
      this.events.on("fx:glitch", (payload) => {
        const p = payload || {};
        this.glitch.intensity = typeof p.intensity === "number" ? p.intensity : 1.0;
        this.glitch.duration = typeof p.duration === "number" ? p.duration : 0.65;
        this.glitch.timer = this.glitch.duration;
      });

      this.initialized = true;
      return this;
    }

    /** 注册场景实例 */
    registerScene(id, scene) {
      if (!id || !scene) return;
      scene.engine = this;
      this._scenes.set(id, scene);
    }

    /** 获取已注册的场景 */
    getScene(id) {
      return this._scenes.get(id) || null;
    }

    /**
     * 切换场景（支持统一黑屏 + 居中过渡文字淡出/停留/淡入）
     * @param {string} id 目标场景 ID
     * @param {Object} [opts]
     * @param {{ x: number, y: number }} [opts.spawnPos] 玩家出生点
     * @param {boolean} [opts.immediate=false] 是否跳过转场瞬间切换
     * @param {{ title?: string, subtitle?: string, lines?: string[], duration?: number }} [opts.transitionText] 居中过渡文字
     * @param {number} [opts.fadeOutDuration=0.38]
     * @param {number} [opts.fadeInDuration=0.45]
     */
    switchScene(id, opts) {
      const target = this._scenes.get(id);
      if (!target) {
        throw new Error("Engine.switchScene: 未注册的场景 " + id);
      }
      const options = opts || {};

      if (options.immediate || !this.currentScene) {
        this._performSceneSwap(id, options);
        if (options.transitionText) {
          this.transition.phase = "hold";
          this.transition.alpha = 1;
          this.transition.timer = 0;
          this.transition.text = options.transitionText;
          this.transition.holdDuration =
            typeof options.transitionText.duration === "number"
              ? options.transitionText.duration
              : 2.6;
          this.transition.fadeInDuration =
            typeof options.fadeInDuration === "number" ? options.fadeInDuration : 0.55;
        } else {
          this.transition.phase = "idle";
          this.transition.alpha = 0;
          this.transition.text = null;
        }
        return;
      }

      // 启动统一黑屏转场
      this.transition.phase = "fade_out";
      this.transition.timer = 0;
      this.transition.alpha = 0;
      this.transition.fadeOutDuration =
        typeof options.fadeOutDuration === "number" ? options.fadeOutDuration : 0.38;
      this.transition.fadeInDuration =
        typeof options.fadeInDuration === "number" ? options.fadeInDuration : 0.45;
      this.transition.text = options.transitionText || null;
      this.transition.holdDuration =
        options.transitionText && typeof options.transitionText.duration === "number"
          ? options.transitionText.duration
          : options.transitionText
          ? 2.6
          : 0.08;
      this.transition.targetId = id;
      this.transition.targetOpts = options;
    }

    /** 执行实际的场景退出与进入回调 */
    _performSceneSwap(id, options) {
      this.clearModals();

      if (this.currentScene && typeof this.currentScene.onExit === "function") {
        this.currentScene.onExit(this);
      }
      if (this.particles) {
        this.particles.clear();
      }

      this.currentSceneId = id;
      this.currentScene = this._scenes.get(id);
      if (this.state && options.updateRoomState !== false) {
        this.state.currentRoom = id;
      }

      if (this.currentScene && typeof this.currentScene.onEnter === "function") {
        this.currentScene.onEnter(options.spawnPos || null, this);
      }

      // 场景切换后平滑交叉淡入淡出环境音景
      if (this.audio && typeof this.audio.syncAmbience === "function") {
        this.audio.syncAmbience(id, this.state);
      }
    }

    // ==================== ModalManager 弹窗栈 ====================

    /** 压入顶层弹窗（特写微交互等） */
    pushModal(modal) {
      if (!modal) return;
      modal.engine = this;
      this._modalStack.push(modal);
      if (typeof modal.onOpen === "function") {
        modal.onOpen(this);
      }
    }

    /** 弹出栈顶弹窗 */
    popModal() {
      if (this._modalStack.length === 0) return null;
      const popped = this._modalStack.pop();
      if (typeof popped.onClose === "function") {
        popped.onClose(this);
      }
      return popped;
    }

    /** 查看栈顶弹窗 */
    topModal() {
      return this._modalStack.length > 0
        ? this._modalStack[this._modalStack.length - 1]
        : null;
    }

    /** 是否有打开的弹窗 */
    hasModal() {
      return this._modalStack.length > 0;
    }

    /** 清空弹窗栈 */
    clearModals() {
      while (this._modalStack.length > 0) {
        this.popModal();
      }
    }

    // ==================== 主循环控制 ====================

    /** 启动 requestAnimationFrame 循环 */
    start() {
      if (!this.initialized) this.init();
      if (this._running) return;
      this._running = true;
      this._lastTime = performance.now();
      const tick = (now) => {
        if (!this._running) return;
        this.loop(now);
        this._rafId = requestAnimationFrame(tick);
      };
      this._rafId = requestAnimationFrame(tick);
    }

    /** 停止循环 */
    stop() {
      this._running = false;
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = 0;
      }
    }

    /** 单帧调度：钳制 dt -> update -> render */
    loop(timestamp) {
      const rawDt = (timestamp - this._lastTime) / 1000;
      this._lastTime = timestamp;
      const dt = G.Math.clamp(rawDt, 0, G.CONFIG.MAX_DT);
      this.elapsed += dt;

      this.update(dt, this.elapsed);
      this.render(this.elapsed);
    }

    /** 更新逻辑 */
    update(dt, time) {
      // 1. 更新统一黑屏转场
      this._updateTransition(dt);

      // 2. 更新断电故障后处理衰减
      if (this.glitch.timer > 0) {
        this.glitch.timer = Math.max(0, this.glitch.timer - dt);
        if (this.glitch.timer === 0) {
          this.glitch.intensity = 0;
        }
      }

      // 3. 更新栈顶弹窗（弹窗打开时暂停场景角色更新，但允许粒子与背景微动）
      const modal = this.topModal();
      if (modal && typeof modal.update === "function") {
        modal.update(dt, time);
      } else if (
        this.transition.phase === "idle" ||
        this.transition.phase === "fade_in"
      ) {
        if (this.currentScene && typeof this.currentScene.update === "function") {
          this.currentScene.update(dt, time);
        }
      }

      // 4. 更新粒子与上层叙事/UI 动画
      if (this.particles) {
        this.particles.update(dt, time);
      }
      if (this.thought && typeof this.thought.update === "function") {
        this.thought.update(dt, time);
      }
      if (this.monologue && typeof this.monologue.update === "function") {
        this.monologue.update(dt, time);
      }
      if (this.hud && typeof this.hud.update === "function") {
        this.hud.update(dt, time);
      }

      // 同步镜头移动后的世界鼠标坐标
      this.input.syncWorldMouse();
    }

    /** 转场状态机推进 */
    _updateTransition(dt) {
      const tr = this.transition;
      if (tr.phase === "idle") return;

      tr.timer += dt;

      if (tr.phase === "fade_out") {
        const dur = Math.max(0.01, tr.fadeOutDuration);
        tr.alpha = G.Math.clamp(tr.timer / dur, 0, 1);
        if (tr.timer >= dur) {
          tr.alpha = 1;
          tr.timer = 0;
          if (tr.targetId) {
            this._performSceneSwap(tr.targetId, tr.targetOpts || {});
            tr.targetId = null;
            tr.targetOpts = null;
          }
          tr.phase = "hold";
        }
      } else if (tr.phase === "hold") {
        tr.alpha = 1;
        if (tr.timer >= tr.holdDuration) {
          tr.timer = 0;
          tr.phase = "fade_in";
        }
      } else if (tr.phase === "fade_in") {
        const dur = Math.max(0.01, tr.fadeInDuration);
        tr.alpha = 1 - G.Math.clamp(tr.timer / dur, 0, 1);
        if (tr.timer >= dur) {
          tr.alpha = 0;
          tr.timer = 0;
          tr.text = null;
          tr.phase = "idle";
        }
      }
    }

    /** 驱动 6-Pass 渲染管线 */
    render(time) {
      if (!this.pipeline) return;
      const glitchPower =
        this.glitch.duration > 0
          ? this.glitch.intensity * (this.glitch.timer / this.glitch.duration)
          : 0;

      this.pipeline.render({
        scene: this.currentScene,
        state: this.state,
        camera: this.camera,
        time: time,
        glitchIntensity: glitchPower,
        renderScreenUI: (sctx) => this._renderScreenUI(sctx, time),
      });
    }

    /** Pass 6：1440x810 原生高清 UI、弹窗与转场遮罩 */
    _renderScreenUI(sctx, time) {
      // 1. 场景自定义高清前景（如封面页按钮、结局字幕）
      if (
        this.currentScene &&
        typeof this.currentScene.renderScreenUI === "function"
      ) {
        this.currentScene.renderScreenUI(sctx, time);
      }

      // 2. 轻量头顶气泡 & 悬停提示
      if (this.thought && typeof this.thought.render === "function") {
        this.thought.render(sctx, time, this.camera);
      }
      if (this.overlays && typeof this.overlays.render === "function") {
        this.overlays.render(sctx, time, this);
      }

      // 3. HUD
      if (this.hud && typeof this.hud.render === "function") {
        this.hud.render(sctx, time, this);
      }

      // 4. 极乐迪斯科式右侧独白栏
      if (this.monologue && typeof this.monologue.render === "function") {
        this.monologue.render(sctx, time, this);
      }

      // 5. Layer 2 弹窗栈（自底向上渲染）
      for (let i = 0; i < this._modalStack.length; i++) {
        const m = this._modalStack[i];
        if (typeof m.render === "function") {
          m.render(sctx, time);
        }
      }

      // 6. 顶层统一黑屏转场与居中过渡文字
      this._renderTransition(sctx);
    }

    /** 绘制黑屏过渡与居中标题/多行叙事副文 */
    _renderTransition(sctx) {
      const tr = this.transition;
      if (tr.phase === "idle" && tr.alpha <= 0) return;

      const W = G.CONFIG.SCREEN_W;
      const H = G.CONFIG.SCREEN_H;

      sctx.save();
      sctx.fillStyle = "rgba(11, 10, 12, " + tr.alpha.toFixed(3) + ")";
      sctx.fillRect(0, 0, W, H);

      if (tr.text && tr.alpha > 0.25) {
        // 文字在 hold 阶段保持清晰，随 fade_in 淡出
        let textAlpha = tr.alpha;
        if (tr.phase === "fade_out") {
          textAlpha = Math.max(0, (tr.alpha - 0.5) * 2);
        }
        const clampedAlpha = G.Math.clamp(textAlpha, 0, 1);

        const t = (s) => (G.I18N ? G.I18N.t(s) : s);
        const isEn = Boolean(G.I18N && G.I18N.isEn());
        const bodyFont =
          (isEn ? '400 21px ' : '400 22px ') + '"Noto Serif SC", "Songti SC", serif';
        const maxLineW = 1080;

        // 统一汇总 lines 数组与 subtitle 字符串，英文超宽时自动按 1080px 优雅折行
        sctx.font = bodyFont;
        const bodyLines = [];
        const pushWrapped = (raw) => {
          const translated = t(String(raw));
          if (!translated) return;
          if (G.UI && typeof G.UI.wrapText === "function" && sctx.measureText(translated).width > maxLineW) {
            const wrapped = G.UI.wrapText(sctx, translated, maxLineW);
            for (let k = 0; k < wrapped.length; k++) {
              bodyLines.push(wrapped[k]);
            }
          } else {
            bodyLines.push(translated);
          }
        };

        if (Array.isArray(tr.text.lines)) {
          for (let i = 0; i < tr.text.lines.length; i++) {
            const line = tr.text.lines[i];
            if (line !== null && line !== undefined && String(line).length > 0) {
              pushWrapped(line);
            }
          }
        }
        if (tr.text.subtitle) {
          pushWrapped(tr.text.subtitle);
        }

        const titleText = tr.text.title ? t(String(tr.text.title)) : "";
        const hasTitle = Boolean(titleText);
        const lineStep = 34;
        const bodyCount = bodyLines.length;

        let titleY = Math.round(H / 2);
        let firstLineY = Math.round(H / 2);

        if (hasTitle && bodyCount > 0) {
          const titleGap = bodyCount > 1 ? 58 : 52;
          const totalH = titleGap + (bodyCount - 1) * lineStep;
          titleY = Math.round(H / 2 - totalH / 2);
          firstLineY = titleY + titleGap;
        } else if (bodyCount > 0) {
          const totalH = (bodyCount - 1) * lineStep;
          firstLineY = Math.round(H / 2 - totalH / 2);
        }

        sctx.globalAlpha = clampedAlpha;
        sctx.textAlign = "center";
        sctx.textBaseline = "middle";

        if (hasTitle) {
          sctx.font =
            (isEn ? '600 38px ' : '600 42px ') + '"Noto Serif SC", "Songti SC", serif';
          sctx.fillStyle = "#fff0cf";
          sctx.fillText(titleText, W / 2, titleY);
        }

        if (bodyCount > 0) {
          sctx.font = bodyFont;
          sctx.fillStyle = "#f0d3a0";
          for (let i = 0; i < bodyCount; i++) {
            sctx.fillText(bodyLines[i], W / 2, firstLineY + i * lineStep);
          }
        }

        if (tr.phase === "hold" && tr.holdDuration >= 2.2 && tr.timer > 0.45) {
          const promptPulse = 0.58 + 0.32 * Math.sin(this.elapsed * 2.2);
          sctx.globalAlpha = clampedAlpha * promptPulse;
          sctx.font = '400 15px "Noto Serif SC", "Songti SC", serif';
          sctx.fillStyle = G.CONFIG.UI_C.muted;
          sctx.fillText(t("点击屏幕或按空格键继续"), W / 2, H - 72);
        }
      }
      sctx.restore();
    }

    // ==================== 统一输入路由（架构文档 6.1 优先级） ====================

    _handlePointerDown(sx, sy, e) {
      // 0. 音频上下文自动解锁钩子
      if (this.audio && typeof this.audio.unlock === "function") {
        this.audio.unlock();
      }

      // 1. 转场中：hold 阶段允许点击跳过，其余阶段拦截输入
      if (this.transition.phase !== "idle") {
        if (this.transition.phase === "hold" && this.transition.timer > 0.35) {
          this.transition.timer = 0;
          this.transition.phase = "fade_in";
        }
        return;
      }

      // 2. Layer 2 弹窗栈顶拦截
      const modal = this.topModal();
      if (modal) {
        if (typeof modal.onPointerDown === "function") {
          modal.onPointerDown(sx, sy, e);
        }
        return;
      }

      // 3. 右侧独白栏拦截（命中即消费）
      if (
        this.monologue &&
        typeof this.monologue.handlePointerDown === "function" &&
        this.monologue.handlePointerDown(sx, sy, e)
      ) {
        return;
      }

      // 4. HUD 控件拦截
      if (
        this.hud &&
        typeof this.hud.handlePointerDown === "function" &&
        this.hud.handlePointerDown(sx, sy, e)
      ) {
        return;
      }

      // 4.5. 场景自定义屏幕空间 UI 按钮拦截（如幕后工坊交互控制栏，优先于世界热点）
      if (
        this.currentScene &&
        typeof this.currentScene.onPointerDownScreen === "function" &&
        this.currentScene.onPointerDownScreen(sx, sy, e)
      ) {
        return;
      }

      // 5 & 6. 交由当前场景（场景内直接拖拽 & Layer 1 热点）
      if (
        this.currentScene &&
        typeof this.currentScene.onPointerDown === "function"
      ) {
        this.currentScene.onPointerDown(sx, sy, e);
      }
    }

    _handlePointerMove(sx, sy, e) {
      if (this.transition.phase !== "idle") return;

      const modal = this.topModal();
      if (modal) {
        if (typeof modal.onPointerMove === "function") {
          modal.onPointerMove(sx, sy, e);
        }
        return;
      }

      if (
        this.hud &&
        typeof this.hud.handlePointerMove === "function" &&
        this.hud.handlePointerMove(sx, sy, e)
      ) {
        return;
      }

      if (
        this.currentScene &&
        typeof this.currentScene.onPointerMove === "function"
      ) {
        this.currentScene.onPointerMove(sx, sy, e);
      }
    }

    _handlePointerUp(sx, sy, e, wasDrag) {
      const modal = this.topModal();
      if (modal) {
        if (typeof modal.onPointerUp === "function") {
          modal.onPointerUp(sx, sy, e, wasDrag);
        }
        return;
      }

      if (
        this.currentScene &&
        typeof this.currentScene.onPointerUp === "function"
      ) {
        this.currentScene.onPointerUp(sx, sy, e, wasDrag);
      }
    }

    _handleKeyDown(code, e, isRepeat) {
      if (isRepeat) return;

      // 0. 首次键盘手势自动解锁音频上下文
      if (this.audio && typeof this.audio.unlock === "function") {
        this.audio.unlock();
      }

      // M 键全局切换静音（无组合键冲突时）
      if (code === "KeyM" && (!e || (!e.ctrlKey && !e.metaKey && !e.altKey))) {
        if (this.audio && typeof this.audio.toggleMute === "function") {
          this.audio.toggleMute();
        }
        return;
      }

      // 转场 hold 阶段按空格/回车加速进入
      if (this.transition.phase === "hold" && this.transition.timer > 0.35) {
        if (code === "Space" || code === "Enter") {
          this.transition.timer = 0;
          this.transition.phase = "fade_in";
        }
        return;
      }

      // Esc 关闭栈顶弹窗或独白栏
      if (code === "Escape") {
        if (this.hasModal()) {
          const m = this.topModal();
          if (m.closable !== false) {
            this.popModal();
          }
          return;
        }
        if (
          this.monologue &&
          typeof this.monologue.isOpen === "function" &&
          this.monologue.isOpen()
        ) {
          this.monologue.close();
          return;
        }
      }

      const modal = this.topModal();
      if (modal) {
        if (typeof modal.onKeyDown === "function") {
          modal.onKeyDown(code, e);
        }
        return;
      }

      if (
        this.monologue &&
        typeof this.monologue.handleKeyDown === "function" &&
        this.monologue.handleKeyDown(code, e)
      ) {
        return;
      }

      if (
        this.currentScene &&
        typeof this.currentScene.onKeyDown === "function"
      ) {
        this.currentScene.onKeyDown(code, e);
      }
    }
  }

  G.Engine = Engine;
})(window.G = window.G || {});
