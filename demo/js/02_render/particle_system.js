/* ============================================================
   02_render/particle_system.js
   定长对象池像素氛围粒子系统（零运行时 GC 抖动）
   支持预设：dustMote（窗光微尘）、steam（热气）、spark（电/火星）、ember（余烬）
   ============================================================ */
(function (G) {
  "use strict";

  class ParticleSystem {
    /**
     * @param {number} [capacity=260] 粒子池容量
     */
    constructor(capacity) {
      this.capacity = capacity || 260;
      this._pool = new Array(this.capacity);
      for (let i = 0; i < this.capacity; i++) {
        this._pool[i] = {
          active: false,
          type: "dustMote",
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          age: 0,
          life: 1,
          size: 1,
          color: G.CONFIG.PAL.cream1,
          alpha: 1,
          phase: 0,
          gravity: 0,
          swayAmp: 0,
          swayFreq: 1,
        };
      }
      this._cursor = 0;
    }

    /** 清空所有活跃粒子（切房时调用） */
    clear() {
      for (let i = 0; i < this.capacity; i++) {
        this._pool[i].active = false;
      }
    }

    /** 获取一个空闲槽位（若满则覆盖最旧游标） */
    _alloc() {
      for (let i = 0; i < this.capacity; i++) {
        const idx = (this._cursor + i) % this.capacity;
        if (!this._pool[idx].active) {
          this._cursor = (idx + 1) % this.capacity;
          return this._pool[idx];
        }
      }
      const p = this._pool[this._cursor];
      this._cursor = (this._cursor + 1) % this.capacity;
      return p;
    }

    /**
     * 发射粒子
     * @param {"dustMote"|"steam"|"spark"|"ember"} type
     * @param {Object} opts
     * @param {number} opts.x 世界 X
     * @param {number} opts.y 世界 Y
     * @param {number} [opts.count=1] 发射数量
     * @param {number} [opts.spreadX=0]
     * @param {number} [opts.spreadY=0]
     * @param {string} [opts.color]
     * @param {number} [opts.vx]
     * @param {number} [opts.vy]
     * @param {number} [opts.life]
     * @param {number} [opts.size]
     * @param {number} [opts.alpha]
     */
    emit(type, opts) {
      const o = opts || {};
      const count = Math.max(1, o.count || 1);
      const P = G.CONFIG.PAL;

      for (let i = 0; i < count; i++) {
        const p = this._alloc();
        p.active = true;
        p.type = type || "dustMote";
        p.age = 0;
        p.phase = Math.random() * Math.PI * 2;
        p.x = (o.x || 0) + (Math.random() - 0.5) * (o.spreadX || 0);
        p.y = (o.y || 0) + (Math.random() - 0.5) * (o.spreadY || 0);

        if (p.type === "dustMote") {
          p.vx = typeof o.vx === "number" ? o.vx : (Math.random() - 0.5) * 4;
          p.vy = typeof o.vy === "number" ? o.vy : -1.5 - Math.random() * 2.5;
          p.life = typeof o.life === "number" ? o.life : 3.2 + Math.random() * 2.8;
          p.size = typeof o.size === "number" ? o.size : Math.random() < 0.72 ? 1 : 2;
          p.color = o.color || (Math.random() < 0.6 ? P.cream1 : P.night4);
          p.alpha = typeof o.alpha === "number" ? o.alpha : 0.65;
          p.gravity = 0;
          p.swayAmp = 4 + Math.random() * 4;
          p.swayFreq = 0.8 + Math.random() * 0.8;
        } else if (p.type === "steam") {
          p.vx = typeof o.vx === "number" ? o.vx : (Math.random() - 0.5) * 6;
          p.vy = typeof o.vy === "number" ? o.vy : -12 - Math.random() * 8;
          p.life = typeof o.life === "number" ? o.life : 1.1 + Math.random() * 0.7;
          p.size = typeof o.size === "number" ? o.size : 2;
          p.color = o.color || P.cream0;
          p.alpha = typeof o.alpha === "number" ? o.alpha : 0.55;
          p.gravity = -2;
          p.swayAmp = 5;
          p.swayFreq = 2.6;
        } else if (p.type === "spark") {
          const ang = Math.random() * Math.PI * 2;
          const spd = 24 + Math.random() * 48;
          p.vx = typeof o.vx === "number" ? o.vx : Math.cos(ang) * spd;
          p.vy = typeof o.vy === "number" ? o.vy : Math.sin(ang) * spd - 16;
          p.life = typeof o.life === "number" ? o.life : 0.28 + Math.random() * 0.32;
          p.size = typeof o.size === "number" ? o.size : 1;
          p.color = o.color || (Math.random() < 0.5 ? P.cream1 : P.amber0);
          p.alpha = typeof o.alpha === "number" ? o.alpha : 0.95;
          p.gravity = 95;
          p.swayAmp = 0;
          p.swayFreq = 0;
        } else {
          // ember
          p.vx = typeof o.vx === "number" ? o.vx : (Math.random() - 0.5) * 8;
          p.vy = typeof o.vy === "number" ? o.vy : -8 - Math.random() * 10;
          p.life = typeof o.life === "number" ? o.life : 1.2 + Math.random() * 1.1;
          p.size = typeof o.size === "number" ? o.size : 1;
          p.color = o.color || (Math.random() < 0.5 ? P.orange1 : P.amber0);
          p.alpha = typeof o.alpha === "number" ? o.alpha : 0.85;
          p.gravity = -3;
          p.swayAmp = 6;
          p.swayFreq = 2.0;
        }
      }
    }

    /** 更新所有活跃粒子 */
    update(dt, time) {
      for (let i = 0; i < this.capacity; i++) {
        const p = this._pool[i];
        if (!p.active) continue;

        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          continue;
        }

        p.vy += p.gravity * dt;
        const sway =
          p.swayAmp > 0 ? Math.sin(time * p.swayFreq + p.phase) * p.swayAmp : 0;
        p.x += (p.vx + sway) * dt;
        p.y += p.vy * dt;
      }
    }

    /**
     * Pass 3 绘制：整数像素对齐
     * @param {CanvasRenderingContext2D} ctx worldCtx (480x270)
     * @param {G.Camera} camera
     */
    render(ctx, camera) {
      const camX = camera ? camera.ix : 0;
      const camY = camera ? camera.iy : 0;
      const W = G.CONFIG.WORLD_W;
      const H = G.CONFIG.WORLD_H;

      ctx.save();
      for (let i = 0; i < this.capacity; i++) {
        const p = this._pool[i];
        if (!p.active) continue;

        const sx = Math.round(p.x - camX);
        const sy = Math.round(p.y - camY);
        if (sx < -4 || sx > W + 4 || sy < -4 || sy > H + 4) continue;

        // 淡入淡出包络（避免生硬闪现）
        const t = p.age / p.life;
        let env;
        if (p.type === "spark") {
          env = 1 - t;
        } else {
          env = t < 0.2 ? t / 0.2 : t > 0.7 ? (1 - t) / 0.3 : 1;
        }

        ctx.globalAlpha = G.Math.clamp(env * p.alpha, 0, 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(sx, sy, p.size, p.size);
      }
      ctx.restore();
    }
  }

  G.ParticleSystem = ParticleSystem;
})(window.G = window.G || {});
