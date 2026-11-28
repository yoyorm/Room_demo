/* ============================================================
   02_render/pixel_utils.js
   像素艺术绘制工具集
   - 离屏 Canvas 构造（禁用抗锯齿）
   - 整数对齐像素矩形/线/倒角块
   - 有序 4x4 Bayer 抖动渐变（替代脏乱随机噪点）
   - 1px 像素描边高亮（用于悬停与 Tab 脉冲）
   ============================================================ */
(function (G) {
  "use strict";

  // 标准 4x4 有序 Bayer 阈值矩阵（归一化到 0..15）
  const BAYER_4X4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  // 用于 drawPixelOutline 的复用离屏缓冲，避免每帧创建 Canvas
  let _outlineScratch = null;
  let _outlineCtx = null;

  const Pixel = {
    /**
     * 创建禁用平滑插值的离屏 Canvas
     * @param {number} w
     * @param {number} h
     * @returns {{ canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D }}
     */
    makeCanvas(w, h) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w));
      canvas.height = Math.max(1, Math.round(h));
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      return { canvas: canvas, ctx: ctx };
    },

    /** 整数对齐填充矩形 */
    px(ctx, x, y, w, h, color) {
      if (color) ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    },

    /** 1px 水平线 */
    hLine(ctx, x, y, len, color) {
      if (len <= 0) return;
      if (color) ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(len), 1);
    },

    /** 1px 垂直线 */
    vLine(ctx, x, y, len, color) {
      if (len <= 0) return;
      if (color) ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), 1, Math.round(len));
    },

    /**
     * 带 1px 倒角高光/阴影与可选外描边的像素块
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {string} fill 主填充色
     * @param {string} [hi] 顶/左 1px 高光色
     * @param {string} [lo] 底/右 1px 暗边色
     * @param {string} [outline] 外围 1px 描边色
     */
    bevelRect(ctx, x, y, w, h, fill, hi, lo, outline) {
      const rx = Math.round(x);
      const ry = Math.round(y);
      const rw = Math.round(w);
      const rh = Math.round(h);
      if (rw <= 0 || rh <= 0) return;

      if (outline) {
        ctx.fillStyle = outline;
        ctx.fillRect(rx, ry, rw, rh);
        if (rw <= 2 || rh <= 2) return;
        ctx.fillStyle = fill;
        ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);
        if (hi && rw > 3 && rh > 3) {
          ctx.fillStyle = hi;
          ctx.fillRect(rx + 1, ry + 1, rw - 2, 1);
          ctx.fillRect(rx + 1, ry + 1, 1, rh - 2);
        }
        if (lo && rw > 3 && rh > 3) {
          ctx.fillStyle = lo;
          ctx.fillRect(rx + 1, ry + rh - 2, rw - 2, 1);
          ctx.fillRect(rx + rw - 2, ry + 2, 1, rh - 3);
        }
      } else {
        ctx.fillStyle = fill;
        ctx.fillRect(rx, ry, rw, rh);
        if (hi && rw > 1 && rh > 1) {
          ctx.fillStyle = hi;
          ctx.fillRect(rx, ry, rw, 1);
          ctx.fillRect(rx, ry, 1, rh - 1);
        }
        if (lo && rw > 1 && rh > 1) {
          ctx.fillStyle = lo;
          ctx.fillRect(rx, ry + rh - 1, rw, 1);
          ctx.fillRect(rx + rw - 1, ry + 1, 1, rh - 1);
        }
      }
    },

    /**
     * 有序 4x4 Bayer 抖动矩形（用于静态背景渐变、窗光阴影过渡）
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {string} colorA 起始色（可为 null 表示透明底）
     * @param {string} colorB 混入色
     * @param {number|string} modeOrRatio 0..1 固定混合比例，或 "v"(上到下) / "h"(左到右) 渐变
     */
    bayerRect(ctx, x, y, w, h, colorA, colorB, modeOrRatio) {
      const rx = Math.round(x);
      const ry = Math.round(y);
      const rw = Math.round(w);
      const rh = Math.round(h);
      if (rw <= 0 || rh <= 0) return;

      if (colorA) {
        ctx.fillStyle = colorA;
        ctx.fillRect(rx, ry, rw, rh);
      }

      ctx.fillStyle = colorB;
      const isVert = modeOrRatio === "v";
      const isHoriz = modeOrRatio === "h";
      const fixedRatio = typeof modeOrRatio === "number" ? modeOrRatio : 0.5;

      for (let py = 0; py < rh; py++) {
        const row = BAYER_4X4[(ry + py) & 3];
        for (let px = 0; px < rw; px++) {
          let ratio = fixedRatio;
          if (isVert) {
            ratio = rh > 1 ? py / (rh - 1) : 0.5;
          } else if (isHoriz) {
            ratio = rw > 1 ? px / (rw - 1) : 0.5;
          }
          // ratio 映射到 0..16，与 Bayer 矩阵比较决定是否落点
          if (ratio * 16 > row[(rx + px) & 3]) {
            ctx.fillRect(rx + px, ry + py, 1, 1);
          }
        }
      }
    },

    /**
     * 为离屏精灵绘制 1px 像素外描边（用于鼠标悬停或 Tab 脉冲高亮）
     * @param {CanvasRenderingContext2D} ctx 目标世界画布
     * @param {HTMLCanvasElement} spriteCanvas 精灵画布
     * @param {number} x 绘制 X
     * @param {number} y 绘制 Y
     * @param {string} [outlineColor="#f0ad5a"] 描边颜色
     * @param {number} [alpha=0.85] 透明度
     */
    drawPixelOutline(ctx, spriteCanvas, x, y, outlineColor, alpha) {
      if (!spriteCanvas) return;
      const w = spriteCanvas.width;
      const h = spriteCanvas.height;

      if (!_outlineScratch || _outlineScratch.width < w || _outlineScratch.height < h) {
        _outlineScratch = document.createElement("canvas");
        _outlineScratch.width = Math.max(w, 128);
        _outlineScratch.height = Math.max(h, 128);
        _outlineCtx = _outlineScratch.getContext("2d");
        _outlineCtx.imageSmoothingEnabled = false;
      }

      // 将精灵剪影染成目标描边色
      _outlineCtx.clearRect(0, 0, w, h);
      _outlineCtx.globalCompositeOperation = "source-over";
      _outlineCtx.drawImage(spriteCanvas, 0, 0);
      _outlineCtx.globalCompositeOperation = "source-in";
      _outlineCtx.fillStyle = outlineColor || G.CONFIG.PAL.amber0;
      _outlineCtx.fillRect(0, 0, w, h);
      _outlineCtx.globalCompositeOperation = "source-over";

      const rx = Math.round(x);
      const ry = Math.round(y);

      ctx.save();
      ctx.globalAlpha = typeof alpha === "number" ? alpha : 0.85;
      ctx.drawImage(_outlineScratch, 0, 0, w, h, rx - 1, ry, w, h);
      ctx.drawImage(_outlineScratch, 0, 0, w, h, rx + 1, ry, w, h);
      ctx.drawImage(_outlineScratch, 0, 0, w, h, rx, ry - 1, w, h);
      ctx.drawImage(_outlineScratch, 0, 0, w, h, rx, ry + 1, w, h);
      ctx.restore();
    },
  };

  G.Pixel = Pixel;
})(window.G = window.G || {});
