/* ============================================================
   04_gameplay/player.js
   主角实体：WASD/方向键移动、轴分离 AABB 滑墙碰撞、
   手电筒平滑瞄准角、4x4 离屏精灵表切片绘制
   ============================================================ */
(function (G) {
  "use strict";

  // 角色 4 方向对应的默认朝向弧度（0=下, 1=上, 2=左, 3=右）
  const DIR_ANGLES = [
    Math.PI * 0.5, // 0: down
    -Math.PI * 0.5, // 1: up
    Math.PI, // 2: left
    0, // 3: right
  ];

  /** 计算最短角度插值 */
  function lerpAngle(current, target, t) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * t;
  }

  class Player {
    /**
     * @param {number} [x=200] 脚底中心世界 X
     * @param {number} [y=140] 脚底中心世界 Y（同时作为 Y-Sort 基准）
     */
    constructor(x, y) {
      this.x = typeof x === "number" ? x : 200;
      this.y = typeof y === "number" ? y : 140;

      // 朝向：0=下, 1=上, 2=左, 3=右
      this.dir = 0;
      this.moving = false;
      this.walkPhase = 0;
      this.aimAngle = DIR_ANGLES[0];

      // 移动速度与脚底碰撞半宽高（紧凑脚底框，家具间穿梭流畅）
      this.speed = G.CONFIG.PLAYER_SPEED;
      this.halfW = 6;
      this.halfH = 3.5;

      // 脚步声节奏追踪与可选场景脚步音效覆写（如楼梯间回声 "step_echo"）
      this.stepSfxId = "step";
      this._lastStepFrame = -1;
    }

    /** 瞬间定位玩家（切房出生点） */
    setPosition(x, y, dir) {
      this.x = x;
      this.y = y;
      if (typeof dir === "number" && dir >= 0 && dir <= 3) {
        this.dir = dir;
        this.aimAngle = DIR_ANGLES[dir];
      }
      this.moving = false;
      this.walkPhase = 0;
      this._lastStepFrame = -1;
    }

    /** 获取脚底碰撞 AABB */
    getFootBox(nx, ny) {
      const cx = typeof nx === "number" ? nx : this.x;
      const cy = typeof ny === "number" ? ny : this.y;
      return {
        x: cx - this.halfW,
        y: cy - this.halfH * 2,
        w: this.halfW * 2,
        h: this.halfH * 2,
      };
    }

    /** 角色躯干/手持中心点（用于光源与交互距离判定） */
    getCenter() {
      return {
        x: this.x,
        y: this.y - 14,
      };
    }

    /** 角色头顶上方锚点（用于通道 A 轻量气泡定位） */
    getHeadPos() {
      return {
        x: this.x,
        y: this.y - 34,
      };
    }

    /** 检测候选位置是否与任意家具碰撞体相交 */
    _collides(nx, ny, colliders) {
      if (!colliders || colliders.length === 0) return false;
      const box = this.getFootBox(nx, ny);
      for (let i = 0; i < colliders.length; i++) {
        if (G.Math.rectIntersects(box, colliders[i])) {
          return true;
        }
      }
      return false;
    }

    /**
     * 每帧更新移动、碰撞、动画帧与手电瞄准角
     * @param {number} dt
     * @param {G.InputManager} input
     * @param {{ x:number, y:number, w:number, h:number }|null} bounds 房间可行走地板矩形
     * @param {Array<{ x:number, y:number, w:number, h:number }>} colliders 家具碰撞体列表
     * @param {G.GameState} [state]
     * @param {G.EventBus} [events]
     * @returns {number} 本帧实际移动的世界像素距离
     */
    update(dt, input, bounds, colliders, state, events) {
      const prevX = this.x;
      const prevY = this.y;

      const vec = input ? input.getMoveVector() : { x: 0, y: 0 };
      const dx = vec.x * this.speed * dt;
      const dy = vec.y * this.speed * dt;
      this.moving = vec.x !== 0 || vec.y !== 0;

      if (this.moving) {
        // 更新朝向（主轴优先）
        if (Math.abs(vec.x) > Math.abs(vec.y)) {
          this.dir = vec.x < 0 ? 2 : 3;
        } else {
          this.dir = vec.y < 0 ? 1 : 0;
        }

        // 轴分离移动：先尝试 X 轴，被阻挡时允许沿 Y 轴顺滑贴墙滑行
        if (dx !== 0) {
          let nextX = this.x + dx;
          if (bounds) {
            nextX = G.Math.clamp(
              nextX,
              bounds.x + this.halfW,
              bounds.x + bounds.w - this.halfW
            );
          }
          if (!this._collides(nextX, this.y, colliders)) {
            this.x = nextX;
          }
        }

        // 再尝试 Y 轴
        if (dy !== 0) {
          let nextY = this.y + dy;
          if (bounds) {
            nextY = G.Math.clamp(
              nextY,
              bounds.y + this.halfH * 2,
              bounds.y + bounds.h
            );
          }
          if (!this._collides(this.x, nextY, colliders)) {
            this.y = nextY;
          }
        }

        // 步态动画推进（每秒约 6.8 帧，4 帧循环）
        this.walkPhase = (this.walkPhase + dt * 6.8) % 4;
        const stepFrame = Math.floor(this.walkPhase);
        if (
          events &&
          (stepFrame === 1 || stepFrame === 3) &&
          stepFrame !== this._lastStepFrame
        ) {
          this._lastStepFrame = stepFrame;
          events.emit("audio:sfx", { id: this.stepSfxId || "step" });
        }
      } else {
        this.walkPhase = 0;
        this._lastStepFrame = -1;
      }

      // 计算手电筒/朝向瞄准角
      let targetAngle = DIR_ANGLES[this.dir];
      if (state && state.equipped === "flashlight" && input) {
        const center = this.getCenter();
        const mx = input.mouseWorld.x;
        const my = input.mouseWorld.y;
        if (Math.abs(mx - center.x) > 1 || Math.abs(my - center.y) > 1) {
          targetAngle = Math.atan2(my - center.y, mx - center.x);
        }
      }
      const turnT = 1 - Math.exp(-14 * dt);
      this.aimAngle = lerpAngle(this.aimAngle, targetAngle, turnT);

      return G.Math.dist(prevX, prevY, this.x, this.y);
    }

    /**
     * Pass 2 绘制：从预烘焙 4x4 精灵表切片绘制角色与脚底微阴影
     * @param {CanvasRenderingContext2D} ctx 480x270 世界画布
     * @param {G.SpriteCache} sprites
     * @param {number} [camX=0]
     * @param {number} [camY=0]
     */
    render(ctx, sprites, camX, camY) {
      const sheet = sprites ? sprites.get("player_sheet") : null;
      const ox = camX || 0;
      const oy = camY || 0;
      const cw = G.CONFIG.PLAYER_W; // 20
      const ch = G.CONFIG.PLAYER_H; // 32

      const drawX = Math.round(this.x - cw / 2 - ox);
      const drawY = Math.round(this.y - ch + 1 - oy);

      // 柔和贴地脚影（增强空间落脚感）
      ctx.save();
      ctx.fillStyle = "rgba(11, 10, 12, 0.34)";
      ctx.fillRect(Math.round(this.x - 6 - ox), Math.round(this.y - 2 - oy), 12, 3);
      ctx.restore();

      if (sheet) {
        const frame = this.moving ? Math.floor(this.walkPhase) % 4 : 0;
        ctx.drawImage(
          sheet,
          frame * cw,
          this.dir * ch,
          cw,
          ch,
          drawX,
          drawY,
          cw,
          ch
        );
      } else {
        // 兜底占位像素块
        ctx.fillStyle = G.CONFIG.PAL.teal4;
        ctx.fillRect(drawX + 4, drawY + 6, 12, 24);
      }
    }
  }

  G.Player = Player;
})(window.G = window.G || {});
