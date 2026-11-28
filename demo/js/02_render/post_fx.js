/* ============================================================
   02_render/post_fx.js
   Pass 5：像素级后处理
   - 平时：叠加预烘焙轻暗角（vignetteCanvas），零逐像素开销
   - 断电/故障时：按需执行 getImageData/putImageData Glitch 特效
     （水平扫描行错位 + RGB 通道微偏移 + CRT 扫描线压暗）
   ============================================================ */
(function (G) {
  "use strict";

  class PostFX {
    constructor() {
      this.w = G.CONFIG.WORLD_W;
      this.h = G.CONFIG.WORLD_H;

      // 预烘焙暗角离屏画布
      this.vignetteCanvas = this._bakeVignette();

      // Glitch 像素拷贝用临时源缓冲（懒初始化，避免每帧分配大数组）
      this._scratchCopy = null;
    }

    /** 预烘焙轻柔暗角，边缘压暗而不遮挡主体 */
    _bakeVignette() {
      const { canvas, ctx } = G.Pixel.makeCanvas(this.w, this.h);
      const cx = this.w / 2;
      const cy = this.h / 2;
      const innerR = Math.min(this.w, this.h) * 0.42;
      const outerR = Math.hypot(cx, cy) * 1.04;

      const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      grad.addColorStop(0, "rgba(11, 10, 12, 0)");
      grad.addColorStop(0.72, "rgba(11, 10, 12, 0.16)");
      grad.addColorStop(1, "rgba(11, 10, 12, 0.48)");

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.w, this.h);
      return canvas;
    }

    /** 平时调用：0 逐像素循环，直接 drawImage 叠暗角 */
    renderVignette(worldCtx, alpha) {
      worldCtx.save();
      worldCtx.globalAlpha = typeof alpha === "number" ? alpha : 1.0;
      worldCtx.drawImage(this.vignetteCanvas, 0, 0);
      worldCtx.restore();
    }

    /**
     * 课程“像素处理”特化：断电与设备故障 Glitch 特效
     * 仅在 intensity > 0 时执行 getImageData / putImageData
     * @param {CanvasRenderingContext2D} worldCtx 480x270 世界画布
     * @param {number} intensity 故障强度 [0..1]
     * @param {number} time 全局时间（秒）
     */
    applyGlitch(worldCtx, intensity, time) {
      const power = G.Math.clamp(intensity || 0, 0, 1);
      if (power <= 0.005) return;

      const W = this.w;
      const H = this.h;
      const img = worldCtx.getImageData(0, 0, W, H);
      const dst = img.data;

      if (!this._scratchCopy || this._scratchCopy.length !== dst.length) {
        this._scratchCopy = new Uint8ClampedArray(dst.length);
      }
      this._scratchCopy.set(dst);
      const src = this._scratchCopy;

      // 基于时间切片生成稳定跳变的伪随机种子
      const tick = Math.floor((time || 0) * 24);
      const rng = G.Math.mulberry32(tick * 2654435761 + 1337);

      // 预计算水平切片偏移表（每 4~10 行一组）
      const rowShift = new Int16Array(H);
      let y = 0;
      while (y < H) {
        const bandH = 3 + Math.floor(rng() * 8);
        const doTear = rng() < 0.32 * power + 0.08;
        const shift = doTear
          ? Math.round((rng() * 2 - 1) * 18 * power)
          : 0;
        for (let k = 0; k < bandH && y + k < H; k++) {
          rowShift[y + k] = shift;
        }
        y += bandH;
      }

      // RGB 色散横向偏移像素数
      const rgbShift = Math.max(1, Math.round(4 * power));
      // CRT 偶行扫描线压暗系数
      const scanDim = 1 - 0.24 * power;

      for (let py = 0; py < H; py++) {
        const shift = rowShift[py];
        const isScanline = (py & 1) === 1;
        const rowOffset = py * W;

        for (let px = 0; px < W; px++) {
          const dstIdx = (rowOffset + px) * 4;

          // R 通道向左偏移，G 通道居中，B 通道向右偏移
          const rx = G.Math.clamp(px + shift - rgbShift, 0, W - 1);
          const gx = G.Math.clamp(px + shift, 0, W - 1);
          const bx = G.Math.clamp(px + shift + rgbShift, 0, W - 1);

          const rIdx = (rowOffset + rx) * 4;
          const gIdx = (rowOffset + gx) * 4;
          const bIdx = (rowOffset + bx) * 4;

          if (isScanline) {
            dst[dstIdx] = (src[rIdx] * scanDim) | 0;
            dst[dstIdx + 1] = (src[gIdx + 1] * scanDim) | 0;
            dst[dstIdx + 2] = (src[bIdx + 2] * scanDim) | 0;
          } else {
            dst[dstIdx] = src[rIdx];
            dst[dstIdx + 1] = src[gIdx + 1];
            dst[dstIdx + 2] = src[bIdx + 2];
          }
          dst[dstIdx + 3] = 255;
        }
      }

      worldCtx.putImageData(img, 0, 0);
    }
  }

  G.PostFX = PostFX;
})(window.G = window.G || {});
