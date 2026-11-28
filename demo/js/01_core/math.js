/* ============================================================
   01_core/math.js
   通用数学、矩形碰撞与确定性伪随机数工具（零外部依赖）
   ============================================================ */
(function (G) {
  "use strict";

  const MathUtil = {
    /** 将数值限制在 [min, max] 区间内 */
    clamp(val, min, max) {
      if (val < min) return min;
      if (val > max) return max;
      return val;
    },

    /** 线性插值 */
    lerp(a, b, t) {
      return a + (b - a) * t;
    },

    /** 两点欧氏距离 */
    dist(x1, y1, x2, y2) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      return Math.sqrt(dx * dx + dy * dy);
    },

    /** 点 (px, py) 是否落在矩形 { x, y, w, h } 内 */
    rectContains(rect, px, py) {
      if (!rect) return false;
      return (
        px >= rect.x &&
        px <= rect.x + rect.w &&
        py >= rect.y &&
        py <= rect.y + rect.h
      );
    },

    /** 两个 AABB 矩形是否相交 */
    rectIntersects(a, b) {
      if (!a || !b) return false;
      return (
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y
      );
    },

    /**
     * 确定性伪随机数生成器（Mulberry32）
     * 用于程序化贴图与粒子种子，确保每次启动画面一致
     */
    mulberry32(seed) {
      let a = seed >>> 0;
      return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },

    /** 像素坐标四舍五入（避免子像素抖动） */
    round(val) {
      return Math.round(val);
    },
  };

  G.Math = MathUtil;
})(window.G = window.G || {});
