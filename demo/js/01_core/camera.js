/* ============================================================
   01_core/camera.js
   2D 像素镜头系统
   - 小房间（<= 480x270）：自动居中锁定，呈现微缩剧场切面
   - 大房间（如客厨厅 680x260）：平滑跟随主角 + 边界钳制 + 整数对齐
   ============================================================ */
(function (G) {
  "use strict";

  class Camera {
    /**
     * @param {number} [viewportW=480]
     * @param {number} [viewportH=270]
     */
    constructor(viewportW, viewportH) {
      this.viewportW = viewportW || G.CONFIG.WORLD_W;
      this.viewportH = viewportH || G.CONFIG.WORLD_H;

      this.roomW = this.viewportW;
      this.roomH = this.viewportH;

      // 浮点内部位置（左上角世界坐标；居中锁帧时可能为负数）
      this.x = 0;
      this.y = 0;

      // 渲染与坐标转换使用的整数对齐值（杜绝像素抖动）
      this.ix = 0;
      this.iy = 0;

      // 平滑跟随速度系数
      this.followSpeed = 7.5;
    }

    /**
     * 设置当前房间的世界尺寸，并立即重置镜头对齐
     * @param {number} w 房间宽（世界像素）
     * @param {number} h 房间高（世界像素）
     */
    setRoomSize(w, h) {
      this.roomW = Math.max(1, w);
      this.roomH = Math.max(1, h);

      // 小于等于视口时立即居中
      if (this.roomW <= this.viewportW) {
        this.x = -Math.floor((this.viewportW - this.roomW) / 2);
      } else {
        this.x = G.Math.clamp(this.x, 0, this.roomW - this.viewportW);
      }

      if (this.roomH <= this.viewportH) {
        this.y = -Math.floor((this.viewportH - this.roomH) / 2);
      } else {
        this.y = G.Math.clamp(this.y, 0, this.roomH - this.viewportH);
      }

      this._syncInt();
    }

    /**
     * 跟随目标点（通常为玩家中心）
     * @param {number} targetX 世界 X
     * @param {number} targetY 世界 Y
     * @param {number} dt 帧间隔（秒）
     * @param {boolean} [immediate=false] 是否瞬间对齐（切房首帧用）
     */
    follow(targetX, targetY, dt, immediate) {
      let desiredX;
      let desiredY;

      if (this.roomW <= this.viewportW) {
        desiredX = -Math.floor((this.viewportW - this.roomW) / 2);
      } else {
        desiredX = G.Math.clamp(
          targetX - this.viewportW / 2,
          0,
          this.roomW - this.viewportW
        );
      }

      if (this.roomH <= this.viewportH) {
        desiredY = -Math.floor((this.viewportH - this.roomH) / 2);
      } else {
        desiredY = G.Math.clamp(
          targetY - this.viewportH / 2,
          0,
          this.roomH - this.viewportH
        );
      }

      if (immediate) {
        this.x = desiredX;
        this.y = desiredY;
      } else {
        const t = 1 - Math.exp(-this.followSpeed * (dt || 0.016));
        this.x = G.Math.lerp(this.x, desiredX, t);
        this.y = G.Math.lerp(this.y, desiredY, t);
      }

      this._syncInt();
    }

    /** 同步整数偏移 */
    _syncInt() {
      this.ix = Math.round(this.x);
      this.iy = Math.round(this.y);
    }
  }

  G.Camera = Camera;
})(window.G = window.G || {});
