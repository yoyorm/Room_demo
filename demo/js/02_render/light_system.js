/* ============================================================
   02_render/light_system.js
   Pass 4：离屏光照合成 + 预烘焙光贴图 + 手电锥形光 + 半分辨率 Bloom
   ============================================================ */
(function (G) {
  "use strict";

  class LightSystem {
    constructor() {
      const W = G.CONFIG.WORLD_W;
      const H = G.CONFIG.WORLD_H;

      // 全世界尺寸光照遮罩画布 (480x270)
      const lightBuf = G.Pixel.makeCanvas(W, H);
      this.lightCanvas = lightBuf.canvas;
      this.lightCtx = lightBuf.ctx;

      // 半分辨率选择性 Bloom 画布 (240x135)
      this.bloomW = Math.floor(W / 2);
      this.bloomH = Math.floor(H / 2);
      const bloomBuf = G.Pixel.makeCanvas(this.bloomW, this.bloomH);
      this.bloomCanvas = bloomBuf.canvas;
      this.bloomCtx = bloomBuf.ctx;
      this.bloomCtx.imageSmoothingEnabled = true;

      // 预烘焙光贴图缓存（运行时零 createRadialGradient 开销）
      this.stamps = {};
      this._bakeStamps();
    }

    /** 预烘焙全部常用光贴图 */
    _bakeStamps() {
      this.stamps.circleSoft = this._bakeCircleStamp(
        128,
        "rgba(255,255,255,1)",
        "rgba(255,255,255,0.55)",
        "rgba(255,255,255,0)"
      );
      this.stamps.circleWarm = this._bakeCircleStamp(
        128,
        "rgba(255,226,162,1)",
        "rgba(240,173,90,0.45)",
        "rgba(240,173,90,0)"
      );
      this.stamps.circleCool = this._bakeCircleStamp(
        128,
        "rgba(184,214,196,1)",
        "rgba(125,155,181,0.45)",
        "rgba(82,113,140,0)"
      );
      this.stamps.flashlightCone = this._bakeFlashlightCone(180, 128);
      this.stamps.flashlightTint = this._bakeFlashlightTint(180, 128);
    }

    /** 烘焙圆形柔和光贴图 */
    _bakeCircleStamp(size, c0, c1, c2) {
      const { canvas, ctx } = G.Pixel.makeCanvas(size, size);
      const r = size / 2;
      const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
      grad.addColorStop(0, c0);
      grad.addColorStop(0.45, c1);
      grad.addColorStop(1, c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      return canvas;
    }

    /**
     * 烘焙手电筒方向锥形挖洞贴图（朝向 +X，原点在左侧中点 (10, h/2)）
     * 边缘清晰而有自然衰减
     */
    _bakeFlashlightCone(w, h) {
      const { canvas, ctx } = G.Pixel.makeCanvas(w, h);
      const cy = h / 2;
      const ox = 10;

      ctx.save();
      // 锥形主光束裁剪路径
      ctx.beginPath();
      ctx.moveTo(ox, cy - 4);
      ctx.lineTo(w - 4, 8);
      ctx.quadraticCurveTo(w, cy, w - 4, h - 8);
      ctx.lineTo(ox, cy + 4);
      ctx.closePath();
      ctx.clip();

      // 沿光束轴向衰减
      const grad = ctx.createRadialGradient(ox, cy, 4, ox + 16, cy, w - 12);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.52, "rgba(255,255,255,0.88)");
      grad.addColorStop(0.82, "rgba(255,255,255,0.35)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // 手持点近处小圆柔和补光
      const near = ctx.createRadialGradient(ox, cy, 0, ox, cy, 24);
      near.addColorStop(0, "rgba(255,255,255,0.92)");
      near.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = near;
      ctx.fillRect(0, cy - 24, 36, 48);

      return canvas;
    }

    /** 烘焙手电筒冷白着色贴图 */
    _bakeFlashlightTint(w, h) {
      const { canvas, ctx } = G.Pixel.makeCanvas(w, h);
      ctx.drawImage(this.stamps.flashlightCone, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "#c8e0e8";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
      return canvas;
    }

    /**
     * 执行完整光照与选择性 Bloom 合成
     * @param {CanvasRenderingContext2D} worldCtx 480x270 世界画布上下文
     * @param {Array<Object>} lights 光源列表
     *   - point:   { type:"point", x, y, radius, intensity?, tint?:"warm"|"cool", glowAlpha?, bloom? }
     *   - cone:    { type:"cone", x, y, angle, length?, spread?, intensity?, glowAlpha?, bloom? }
     *   - polygon: { type:"polygon", points:[{x,y}...], intensity?, color?, glowAlpha?, bloom? }
     * @param {string|null} ambientColor 环境暗罩颜色（如 "rgba(10, 18, 28, 0.84)"）
     * @param {G.Camera} camera
     * @param {boolean} [debugMask=false] 幕后工坊调试模式：直接透视离屏光照遮罩与 destination-out 挖洞
     */
    renderLighting(worldCtx, lights, ambientColor, camera, debugMask) {
      const W = G.CONFIG.WORLD_W;
      const H = G.CONFIG.WORLD_H;
      const camX = camera ? camera.ix : 0;
      const camY = camera ? camera.iy : 0;
      const list = lights || [];

      // 0. 幕后工坊调试：透视 lightCanvas 离屏暗罩与 destination-out 挖洞轮廓
      if (debugMask) {
        const lctx = this.lightCtx;
        lctx.save();
        lctx.globalCompositeOperation = "source-over";
        lctx.clearRect(0, 0, W, H);
        lctx.fillStyle = "rgba(12, 20, 28, 0.96)";
        lctx.fillRect(0, 0, W, H);

        lctx.globalCompositeOperation = "destination-out";
        for (let i = 0; i < list.length; i++) {
          this._drawCutout(lctx, list[i], camX, camY);
        }
        lctx.restore();

        // 在世界画布铺一层高对比暖金底色（微透原场景轮廓），再叠加暗青光罩，
        // 使暗罩区域呈深板岩暗色，而 destination-out 挖洞处呈明亮暖金光域
        worldCtx.save();
        worldCtx.globalCompositeOperation = "source-over";
        worldCtx.fillStyle = "rgba(240, 198, 122, 0.84)";
        worldCtx.fillRect(0, 0, W, H);
        worldCtx.drawImage(this.lightCanvas, 0, 0);
        worldCtx.restore();
        return;
      }

      // 1. 暗部环境罩 + destination-out 挖洞
      if (ambientColor) {
        const lctx = this.lightCtx;
        lctx.save();
        lctx.globalCompositeOperation = "source-over";
        lctx.clearRect(0, 0, W, H);
        lctx.fillStyle = ambientColor;
        lctx.fillRect(0, 0, W, H);

        lctx.globalCompositeOperation = "destination-out";
        for (let i = 0; i < list.length; i++) {
          this._drawCutout(lctx, list[i], camX, camY);
        }
        lctx.restore();

        // 叠回世界画布
        worldCtx.save();
        worldCtx.globalCompositeOperation = "source-over";
        worldCtx.drawImage(this.lightCanvas, 0, 0);
        worldCtx.restore();
      }

      // 2. 色彩光晕叠加（lighter）与 3. 选择性半分辨率 Bloom
      let hasBloom = false;
      const bctx = this.bloomCtx;
      bctx.clearRect(0, 0, this.bloomW, this.bloomH);

      worldCtx.save();
      worldCtx.globalCompositeOperation = "lighter";

      for (let i = 0; i < list.length; i++) {
        const light = list[i];
        const glowAlpha =
          typeof light.glowAlpha === "number" ? light.glowAlpha : 0.16;

        if (glowAlpha > 0) {
          this._drawColoredGlow(worldCtx, light, camX, camY, glowAlpha);
        }

        if (light.bloom) {
          hasBloom = true;
          this._drawBloomSource(bctx, light, camX, camY);
        }
      }
      worldCtx.restore();

      // 4. 将半分辨率 Bloom 柔和叠回世界画布
      if (hasBloom) {
        worldCtx.save();
        worldCtx.globalCompositeOperation = "lighter";
        worldCtx.imageSmoothingEnabled = true;
        worldCtx.globalAlpha = 0.24;
        worldCtx.drawImage(this.bloomCanvas, 0, 0, W, H);
        worldCtx.imageSmoothingEnabled = false;
        worldCtx.restore();
      }
    }

    /** 在 lightCanvas 上执行挖洞 */
    _drawCutout(lctx, light, camX, camY) {
      const intensity =
        typeof light.intensity === "number" ? light.intensity : 1.0;
      if (intensity <= 0) return;

      lctx.save();
      lctx.globalAlpha = G.Math.clamp(intensity, 0, 1);

      if (light.type === "cone") {
        const sx = Math.round(light.x - camX);
        const sy = Math.round(light.y - camY);
        const len = light.length || 170;
        const spread = light.spread || 120;
        lctx.translate(sx, sy);
        lctx.rotate(light.angle || 0);
        lctx.drawImage(
          this.stamps.flashlightCone,
          -10,
          -spread / 2,
          len,
          spread
        );
      } else if (light.type === "polygon" && light.points && light.points.length >= 3) {
        lctx.fillStyle = "#ffffff";
        lctx.beginPath();
        lctx.moveTo(light.points[0].x - camX, light.points[0].y - camY);
        for (let k = 1; k < light.points.length; k++) {
          lctx.lineTo(light.points[k].x - camX, light.points[k].y - camY);
        }
        lctx.closePath();
        lctx.fill();
      } else {
        // 默认圆形点光源
        const sx = Math.round(light.x - camX);
        const sy = Math.round(light.y - camY);
        const r = light.radius || 64;
        lctx.drawImage(this.stamps.circleSoft, sx - r, sy - r, r * 2, r * 2);
      }

      lctx.restore();
    }

    /** 在世界画布叠加低透明冷暖色光晕 */
    _drawColoredGlow(wctx, light, camX, camY, alpha) {
      wctx.save();
      wctx.globalAlpha = alpha;

      if (light.type === "cone") {
        const sx = Math.round(light.x - camX);
        const sy = Math.round(light.y - camY);
        const len = light.length || 170;
        const spread = light.spread || 120;
        wctx.translate(sx, sy);
        wctx.rotate(light.angle || 0);
        wctx.drawImage(
          this.stamps.flashlightTint,
          -10,
          -spread / 2,
          len,
          spread
        );
      } else if (light.type === "polygon" && light.points && light.points.length >= 3) {
        wctx.fillStyle = light.color || G.CONFIG.PAL.night4;
        wctx.beginPath();
        wctx.moveTo(light.points[0].x - camX, light.points[0].y - camY);
        for (let k = 1; k < light.points.length; k++) {
          wctx.lineTo(light.points[k].x - camX, light.points[k].y - camY);
        }
        wctx.closePath();
        wctx.fill();
      } else {
        const sx = Math.round(light.x - camX);
        const sy = Math.round(light.y - camY);
        const r = light.radius || 64;
        const stamp =
          light.tint === "cool" ? this.stamps.circleCool : this.stamps.circleWarm;
        wctx.drawImage(stamp, sx - r, sy - r, r * 2, r * 2);
      }

      wctx.restore();
    }

    /** 将高光发光体绘入 240x135 半分辨率 Bloom 缓冲 */
    _drawBloomSource(bctx, light, camX, camY) {
      bctx.save();
      bctx.globalCompositeOperation = "lighter";
      bctx.globalAlpha =
        typeof light.bloomAlpha === "number" ? light.bloomAlpha : 0.7;

      if (light.type === "cone") {
        const sx = (light.x - camX) * 0.5;
        const sy = (light.y - camY) * 0.5;
        const len = (light.length || 170) * 0.5;
        const spread = (light.spread || 120) * 0.5;
        bctx.translate(sx, sy);
        bctx.rotate(light.angle || 0);
        bctx.drawImage(
          this.stamps.flashlightTint,
          -5,
          -spread / 2,
          len,
          spread
        );
      } else if (light.type === "polygon" && light.points && light.points.length >= 3) {
        bctx.fillStyle = light.color || G.CONFIG.PAL.night4;
        bctx.beginPath();
        bctx.moveTo((light.points[0].x - camX) * 0.5, (light.points[0].y - camY) * 0.5);
        for (let k = 1; k < light.points.length; k++) {
          bctx.lineTo((light.points[k].x - camX) * 0.5, (light.points[k].y - camY) * 0.5);
        }
        bctx.closePath();
        bctx.fill();
      } else {
        const sx = (light.x - camX) * 0.5;
        const sy = (light.y - camY) * 0.5;
        const r = (light.radius || 56) * 0.55;
        const stamp =
          light.tint === "cool" ? this.stamps.circleCool : this.stamps.circleWarm;
        bctx.drawImage(stamp, sx - r, sy - r, r * 2, r * 2);
      }

      bctx.restore();
    }
  }

  G.LightSystem = LightSystem;
})(window.G = window.G || {});
