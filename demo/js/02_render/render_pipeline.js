/* ============================================================
   02_render/render_pipeline.js
   6-Pass 渲染总控
   Pass 1: 静态房间缓存层 (480x270)
   Pass 2: 动态实体与 Y-Sort 层 (480x270)
   Pass 3: 像素氛围粒子层 (480x270)
   Pass 4: 离屏光照 + 选择性半分辨率 Bloom (480x270)
   Pass 5: 像素后处理：预烘焙暗角 + 断电 Glitch (480x270)
   Pass 6: 3x 整数最近邻放大 -> 1440x810 高清 UI 与转场层
   ============================================================ */
(function (G) {
  "use strict";

  class RenderPipeline {
    /**
     * @param {HTMLCanvasElement} screenCanvas 1440x810 主屏画布
     * @param {Object} [opts]
     * @param {G.ParticleSystem} [opts.particles]
     */
    constructor(screenCanvas, opts) {
      const o = opts || {};
      this.screenCanvas = screenCanvas;
      this.screenCtx = screenCanvas.getContext("2d");
      this.screenCtx.imageSmoothingEnabled = false;

      // 480x270 逻辑世界画布
      const worldBuf = G.Pixel.makeCanvas(G.CONFIG.WORLD_W, G.CONFIG.WORLD_H);
      this.worldCanvas = worldBuf.canvas;
      this.worldCtx = worldBuf.ctx;

      // 光照、后处理与粒子引用
      this.lightSystem = new G.LightSystem();
      this.postFX = new G.PostFX();
      this.particles = o.particles || null;
    }

    /**
     * 执行完整 6-Pass 渲染
     * @param {Object} frame
     * @param {Object} frame.scene 当前场景实例
     * @param {G.GameState} frame.state 游戏状态
     * @param {G.Camera} frame.camera 镜头
     * @param {number} frame.time 全局时间（秒）
     * @param {number} [frame.glitchIntensity=0] 像素故障强度
     * @param {Function} [frame.renderScreenUI] Pass 6 高清 UI 回调
     */
    render(frame) {
      const f = frame || {};
      const scene = f.scene;
      const state = f.state;
      const camera = f.camera;
      const time = f.time || 0;
      const wctx = this.worldCtx;
      const sctx = this.screenCtx;
      const W = G.CONFIG.WORLD_W;
      const H = G.CONFIG.WORLD_H;

      // 清空世界画布（深黑虚空底，衬托微缩剧场切面）
      wctx.fillStyle = G.CONFIG.PAL.void;
      wctx.fillRect(0, 0, W, H);

      if (scene) {
        // ---------- Pass 1: 静态房间缓存层 ----------
        if (typeof scene.renderStaticBg === "function") {
          scene.renderStaticBg(wctx, camera, time);
        } else if (scene.staticBgCanvas) {
          wctx.drawImage(
            scene.staticBgCanvas,
            camera ? -camera.ix : 0,
            camera ? -camera.iy : 0
          );
        }

        // ---------- Pass 2: 动态实体与 Y-Sort 层 ----------
        if (typeof scene.renderDynamic === "function") {
          scene.renderDynamic(wctx, camera, time);
        }

        // ---------- Pass 3: 像素氛围粒子层 ----------
        if (this.particles && scene.enableParticles !== false) {
          this.particles.render(wctx, camera);
        }

        // ---------- Pass 4: 离屏光照 + 选择性 Bloom ----------
        if (scene.enableLighting !== false) {
          const ambient =
            typeof scene.getAmbientColor === "function"
              ? scene.getAmbientColor(state, time)
              : null;
          const lights =
            typeof scene.getLights === "function"
              ? scene.getLights(state, time)
              : [];
          if (ambient || (lights && lights.length > 0)) {
            this.lightSystem.renderLighting(
              wctx,
              lights,
              ambient,
              camera,
              Boolean(scene && scene.debugLightMask)
            );
          }
        }

        // ---------- Pass 5: 像素后处理（暗角 + 按需 Glitch） ----------
        if (scene.enableVignette !== false) {
          this.postFX.renderVignette(wctx, 1.0);
        }
        if (f.glitchIntensity > 0) {
          this.postFX.applyGlitch(wctx, f.glitchIntensity, time);
        }
      }

      // ---------- Pass 6: 3x 整数最近邻放大 + 1440x810 高清 UI 层 ----------
      sctx.save();
      sctx.imageSmoothingEnabled = Boolean(scene && scene.debugLinearScale);
      sctx.clearRect(0, 0, G.CONFIG.SCREEN_W, G.CONFIG.SCREEN_H);
      sctx.drawImage(
        this.worldCanvas,
        0,
        0,
        W,
        H,
        0,
        0,
        G.CONFIG.SCREEN_W,
        G.CONFIG.SCREEN_H
      );
      sctx.restore();

      if (typeof f.renderScreenUI === "function") {
        f.renderScreenUI(sctx);
      }
    }
  }

  G.RenderPipeline = RenderPipeline;
})(window.G = window.G || {});
