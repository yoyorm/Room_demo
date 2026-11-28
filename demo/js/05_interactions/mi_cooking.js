/* ============================================================
   05_interactions/mi_cooking.js
   Layer 2 特写微交互：G.CookingModal
   阶段 1：绕金属罐头边缘旋转一圈（2π）使用手动开罐器掀开铁盖
   阶段 2：划动火柴擦过火柴盒侧壁点火，点燃便携炉灶并加热 1.0s 产出热罐头饭
   ============================================================ */
(function (G) {
  "use strict";

  class CookingModal extends G.MicroInteraction {
    /**
     * @param {Function} [onComplete] 烹饪完成后的回调
     */
    constructor(onComplete) {
      super(
        "手动开罐与加热",
        "按住鼠标绕罐头边缘旋转一圈开罐，再划燃火柴点燃炉火",
        onComplete,
        {
          width: 760,
          height: 500,
          completeText: "热罐头饭已做好",
        }
      );

      // 阶段："can" -> "match" -> "heating"
      this.stage = "can";

      // 阶段 1：开罐角度累计
      this.canSweep = 0; // 0 .. 2π
      this.canAngle = -Math.PI / 2;
      this.canStartAngle = -Math.PI / 2;
      this._draggingCan = false;
      this._lastPointerAngle = 0;
      this._lastClickSector = 0;
      this._canDoneDelay = 0;

      // 阶段 2：划火柴与点火加热
      this.matchX = 0;
      this.matchY = 0;
      this._matchInit = false;
      this._draggingMatch = false;
      this._lastMatchX = 0;
      this._lastMatchY = 0;
      this._strikeAccum = 0;
      this.matchLit = false;

      // 阶段 3：炉火加热 1.0s
      this.stoveLit = false;
      this.heatProgress = 0;
      this.heatDuration = 1.0;

      // 弹窗内部轻量视觉粒子（火星与热气）
      this._sparks = [];
      this._steams = [];
      this._steamTimer = 0;
    }

    onOpen(engine) {
      super.onOpen(engine);
      this._matchInit = false;
    }

    _getCanLayout(box) {
      return {
        cx: Math.round(box.contentX + box.contentW * 0.5),
        cy: Math.round(box.contentY + box.contentH * 0.52),
        outerR: 112,
        innerR: 92,
      };
    }

    _getMatchLayout(box) {
      const cx = box.contentX;
      const cy = box.contentY;
      const cw = box.contentW;
      const ch = box.contentH;

      const matchbox = {
        x: Math.round(cx + 36),
        y: Math.round(cy + 68),
        w: 162,
        h: 196,
      };
      // 右侧磷纸擦火条
      const striker = {
        x: matchbox.x + matchbox.w - 30,
        y: matchbox.y + 12,
        w: 24,
        h: matchbox.h - 24,
      };

      const stoveCenterX = Math.round(cx + cw - 156);
      const stoveCenterY = Math.round(cy + ch * 0.5 + 14);
      const burner = {
        x: stoveCenterX - 92,
        y: stoveCenterY - 92,
        w: 184,
        h: 184,
      };

      const defaultMatchX = Math.round(cx + cw * 0.44);
      const defaultMatchY = Math.round(cy + ch * 0.62);

      return {
        matchbox,
        striker,
        stoveCenterX,
        stoveCenterY,
        burner,
        defaultMatchX,
        defaultMatchY,
      };
    }

    _spawnSparks(x, y, count) {
      const P = G.CONFIG.PAL;
      const colors = [P.cream1, P.amber0, P.orange1, P.rust1];
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 120;
        this._sparks.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          life: 0.25 + Math.random() * 0.35,
          maxLife: 0.6,
          size: 3 + Math.floor(Math.random() * 3),
          color: colors[i % colors.length],
        });
      }
    }

    _spawnSteam(x, y) {
      this._steams.push({
        x: x + (Math.random() - 0.5) * 64,
        y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 14,
        vy: -38 - Math.random() * 26,
        life: 0.9 + Math.random() * 0.5,
        maxLife: 1.4,
        size: 8 + Math.floor(Math.random() * 8),
      });
    }

    update(dt, time) {
      super.update(dt, time);

      // 更新内部火星粒子
      for (let i = this._sparks.length - 1; i >= 0; i--) {
        const p = this._sparks[i];
        p.life -= dt;
        if (p.life <= 0) {
          this._sparks.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 220 * dt;
      }

      // 更新内部热气粒子
      for (let i = this._steams.length - 1; i >= 0; i--) {
        const s = this._steams[i];
        s.life -= dt;
        if (s.life <= 0) {
          this._steams.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt + Math.sin(time * 4 + i) * 10 * dt;
        s.y += s.vy * dt;
      }

      // 阶段 1 完成后短暂停顿再切入阶段 2
      if (this.stage === "can" && this._canDoneDelay > 0) {
        this._canDoneDelay -= dt;
        if (this._canDoneDelay <= 0) {
          this.stage = "match";
          this.hint = "拖动火柴擦过左侧磷纸点火，再触碰右侧炉头加热";
          const L = this._getMatchLayout(this.getPanelBox());
          this.matchX = L.defaultMatchX;
          this.matchY = L.defaultMatchY;
          this._matchInit = true;
        }
      }

      // 阶段 3：炉火加热进度条 + 上升蒸汽
      if (this.stage === "heating" && !this.completed) {
        this.heatProgress = Math.min(1, this.heatProgress + dt / this.heatDuration);
        this._steamTimer += dt;
        if (this._steamTimer >= 0.08) {
          this._steamTimer = 0;
          const L = this._getMatchLayout(this.getPanelBox());
          this._spawnSteam(L.stoveCenterX, L.stoveCenterY - 46);
        }

        if (this.heatProgress >= 1) {
          this._finishCooking();
        }
      }
    }

    _finishCooking() {
      if (this.completed) return;
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;

      let cooked = 1;
      if (state) {
        if (state.flags) {
          state.flags.mealsCooked = (state.flags.mealsCooked || 0) + 1;
          cooked = state.flags.mealsCooked;
        }
        state.addItem({ id: "hot_meal", name: "热罐头饭", icon: "hot_meal", count: 1 });
      }
      if (events) {
        events.emit("thought:show", {
          text: "锅边滋滋响着，白雾直往脸上扑，咸香一下漫满了安静的厨房。",
          duration: 3.4,
        });
      }

      this.complete(0.9, { mealsCooked: cooked });
    }

    onPointerDown(sx, sy) {
      if (super.onPointerDown(sx, sy)) return true;
      if (this.completed) return true;

      const box = this.getPanelBox();

      if (this.stage === "can" && this._canDoneDelay <= 0) {
        const L = this._getCanLayout(box);
        const dist = Math.hypot(sx - L.cx, sy - L.cy);
        if (dist <= L.outerR + 65) {
          this._draggingCan = true;
          this._lastPointerAngle = Math.atan2(sy - L.cy, sx - L.cx);
          if (this.canSweep === 0) {
            this.canStartAngle = this._lastPointerAngle;
            this.canAngle = this._lastPointerAngle;
          }
        }
        return true;
      }

      if (this.stage === "match") {
        const L = this._getMatchLayout(box);
        if (!this._matchInit) {
          this.matchX = L.defaultMatchX;
          this.matchY = L.defaultMatchY;
          this._matchInit = true;
        }

        // 若火柴已点燃且直接点击炉头，也允许顺利点燃
        if (this.matchLit && G.UI && G.UI.hitRect(L.burner, sx, sy)) {
          this._igniteStove(L);
          return true;
        }

        // 抓取火柴（判定范围宽松）
        const distMatch = Math.hypot(sx - this.matchX, sy - this.matchY);
        if (distMatch <= 95 || G.UI.hitRect(box, sx, sy)) {
          this._draggingMatch = true;
          this.matchX = sx;
          this.matchY = sy;
          this._lastMatchX = sx;
          this._lastMatchY = sy;
        }
        return true;
      }

      return true;
    }

    onPointerMove(sx, sy) {
      super.onPointerMove(sx, sy);
      if (this.completed) return;
      const box = this.getPanelBox();

      // 阶段 1：计算绕罐头中心的角度增量（处理 ±π 跨界）
      if (this.stage === "can" && this._draggingCan && this._canDoneDelay <= 0) {
        const L = this._getCanLayout(box);
        const dist = Math.hypot(sx - L.cx, sy - L.cy);
        if (dist < 18) return;

        const angle = Math.atan2(sy - L.cy, sx - L.cx);
        let delta = angle - this._lastPointerAngle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        this._lastPointerAngle = angle;

        // 避免单帧跳跃过大
        if (Math.abs(delta) < 1.2) {
          this.canSweep = Math.min(Math.PI * 2, this.canSweep + Math.abs(delta));
          this.canAngle = angle;

          const sector = Math.floor(this.canSweep / (Math.PI / 2));
          if (sector > this._lastClickSector) {
            this._lastClickSector = sector;
            if (this.engine && this.engine.events) {
              this.engine.events.emit("audio:sfx", { id: "click" });
            }
          }

          if (this.canSweep >= Math.PI * 2 - 0.05) {
            this.canSweep = Math.PI * 2;
            this._draggingCan = false;
            this._canDoneDelay = 0.45;
            if (this.engine && this.engine.events) {
              this.engine.events.emit("audio:sfx", { id: "can_open" });
            }
          }
        }
        return;
      }

      // 阶段 2：拖动火柴擦过磷纸点火，再接触炉头
      if (this.stage === "match" && this._draggingMatch) {
        const L = this._getMatchLayout(box);
        const dx = sx - this._lastMatchX;
        const dy = sy - this._lastMatchY;
        const stepDist = Math.hypot(dx, dy);

        this.matchX = G.Math.clamp(sx, box.contentX + 20, box.contentX + box.contentW - 20);
        this.matchY = G.Math.clamp(sy, box.contentY + 20, box.contentY + box.contentH - 20);
        this._lastMatchX = sx;
        this._lastMatchY = sy;

        // 火柴头位于 (matchX - 36, matchY - 12)
        const tipX = this.matchX - 36;
        const tipY = this.matchY - 12;

        if (!this.matchLit) {
          const strikeHit = {
            x: L.striker.x - 16,
            y: L.striker.y - 10,
            w: L.striker.w + 32,
            h: L.striker.h + 20,
          };
          if (G.UI && G.UI.hitRect(strikeHit, tipX, tipY)) {
            this._strikeAccum += stepDist;
            if (stepDist > 4) {
              this._spawnSparks(tipX, tipY, 2);
            }
            if (this._strikeAccum >= 44) {
              this.matchLit = true;
              this._spawnSparks(tipX, tipY, 14);
              if (this.engine && this.engine.events) {
                this.engine.events.emit("audio:sfx", { id: "match" });
              }
            }
          }
        } else {
          // 已点燃火柴触碰右侧炉头/汤锅区域
          if (G.UI && G.UI.hitRect(L.burner, tipX, tipY)) {
            this._igniteStove(L);
          }
        }
      }
    }

    onPointerUp() {
      this._draggingCan = false;
      this._draggingMatch = false;
    }

    _igniteStove(L) {
      if (this.stoveLit) return;
      this.stoveLit = true;
      this.stage = "heating";
      this._draggingMatch = false;
      this.hint = "炉火已点燃，正在加热罐头……";
      this._spawnSparks(L.stoveCenterX, L.stoveCenterY, 16);
      if (this.engine && this.engine.events) {
        this.engine.events.emit("audio:sfx", { id: "match" });
      }
    }

    renderContent(ctx, box, time) {
      const C = G.CONFIG.UI_C;

      // 工作台深木垫底
      ctx.fillStyle = "rgba(18, 12, 10, 0.58)";
      G.UI.roundRect(ctx, box.contentX, box.contentY, box.contentW, box.contentH, 5);
      ctx.fill();
      ctx.strokeStyle = C.lineDim;
      ctx.lineWidth = 1;
      ctx.stroke();

      // 顶部两阶段步骤标签
      this._renderStepBadge(ctx, box);

      if (this.stage === "can") {
        this._renderCanStage(ctx, box, time);
      } else {
        this._renderMatchAndStoveStage(ctx, box, time);
      }

      // 渲染火星粒子
      for (let i = 0; i < this._sparks.length; i++) {
        const p = this._sparks[i];
        ctx.save();
        ctx.globalAlpha = G.Math.clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        ctx.restore();
      }

      // 渲染蒸汽粒子
      for (let i = 0; i < this._steams.length; i++) {
        const s = this._steams[i];
        ctx.save();
        ctx.globalAlpha = G.Math.clamp(s.life / s.maxLife, 0, 1) * 0.55;
        ctx.fillStyle = G.CONFIG.PAL.cream1;
        ctx.fillRect(Math.round(s.x - s.size / 2), Math.round(s.y - s.size / 2), s.size, s.size);
        ctx.restore();
      }
    }

    _renderStepBadge(ctx, box) {
      const P = G.CONFIG.PAL;
      const C = G.CONFIG.UI_C;
      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const y = box.contentY + 20;
      const midX = box.contentX + box.contentW / 2;
      const offsetX = isEn ? 108 : 96;

      ctx.font = "600 13px " + G.UI.FONT_SANS;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const s1Done = this.stage !== "can";
      const s2Active = this.stage === "match" || this.stage === "heating";

      ctx.fillStyle = s1Done ? P.teal6 : P.amber0;
      ctx.fillText(t(s1Done ? "✓ 1. 手动开罐" : "● 1. 手动开罐"), midX - offsetX, y);

      ctx.fillStyle = C.dim;
      ctx.fillText("→", midX, y);

      ctx.fillStyle = this.completed ? P.teal6 : s2Active ? P.amber0 : C.dim;
      ctx.fillText(t(this.completed ? "✓ 2. 点火加热" : "● 2. 点火加热"), midX + offsetX, y);
    }

    _renderCanStage(ctx, box, time) {
      const P = G.CONFIG.PAL;
      const C = G.CONFIG.UI_C;
      const L = this._getCanLayout(box);
      const progress = G.Math.clamp(this.canSweep / (Math.PI * 2), 0, 1);

      // 罐头投影
      ctx.beginPath();
      ctx.arc(L.cx + 4, L.cy + 6, L.outerR + 4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.fill();

      // 金属罐身外圈卷边
      ctx.beginPath();
      ctx.arc(L.cx, L.cy, L.outerR, 0, Math.PI * 2);
      ctx.fillStyle = P.teal5;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = P.teal7;
      ctx.stroke();

      // 罐头内部食物底（当盖子开始切开翘起时隐约露出）
      ctx.beginPath();
      ctx.arc(L.cx, L.cy, L.innerR, 0, Math.PI * 2);
      ctx.fillStyle = P.rust0;
      ctx.fill();
      // 炖菜/豆粒色块暗示
      ctx.fillStyle = P.orange0;
      ctx.fillRect(L.cx - 38, L.cy - 22, 24, 16);
      ctx.fillRect(L.cx + 10, L.cy + 8, 28, 18);
      ctx.fillStyle = P.amber0;
      ctx.fillRect(L.cx - 12, L.cy + 18, 18, 12);
      ctx.fillRect(L.cx + 16, L.cy - 26, 20, 14);

      // 金属罐盖（随开罐进度向一侧微掀缩放）
      const peel = progress > 0.7 ? (progress - 0.7) / 0.3 : 0;
      ctx.save();
      ctx.translate(L.cx + peel * 26, L.cy - peel * 18);
      ctx.scale(1 - peel * 0.25, 1 - peel * 0.12);

      ctx.beginPath();
      ctx.arc(0, 0, L.innerR, 0, Math.PI * 2);
      ctx.fillStyle = P.teal6;
      ctx.fill();
      // 同心压纹
      ctx.strokeStyle = P.teal5;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, L.innerR - 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, L.innerR - 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 已切开的暗色金属切口弧线
      if (progress > 0.01) {
        ctx.beginPath();
        ctx.arc(
          L.cx,
          L.cy,
          L.innerR + 2,
          this.canStartAngle,
          this.canStartAngle + this.canSweep
        );
        ctx.strokeStyle = P.void;
        ctx.lineWidth = 5;
        ctx.stroke();

        // 切口暖金进度弧提示
        ctx.beginPath();
        ctx.arc(
          L.cx,
          L.cy,
          L.outerR + 10,
          this.canStartAngle,
          this.canStartAngle + this.canSweep
        );
        ctx.strokeStyle = P.amber0;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        // 初始环形虚线旋转引导
        const pulse = 0.45 + 0.35 * Math.sin(time * 4);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.arc(L.cx, L.cy, L.outerR + 14, 0, Math.PI * 2);
        ctx.strokeStyle = P.amber0;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // 手动开罐器夹在当前切口位置
      const ox = L.cx + Math.cos(this.canAngle) * (L.innerR + 4);
      const oy = L.cy + Math.sin(this.canAngle) * (L.innerR + 4);
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(this.canAngle + Math.PI / 2);

      // 金属咬合头
      ctx.fillStyle = P.cream0;
      ctx.fillRect(-10, -8, 20, 16);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(-10, -8, 20, 16);
      // 木质手柄
      ctx.fillStyle = P.rust1;
      G.UI.roundRect(ctx, -7, 8, 14, 48, 5);
      ctx.fill();
      ctx.strokeStyle = P.ink;
      ctx.stroke();
      // 旋转小蝶形钮
      ctx.fillStyle = P.amber0;
      ctx.fillRect(-14, -3, 28, 6);
      ctx.restore();

      // 进度百分比文字
      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      ctx.font = "600 18px " + G.UI.FONT_SANS;
      ctx.fillStyle = progress >= 1 ? P.amber0 : C.textBright;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const pct = Math.round(progress * 100);
      ctx.fillText(
        t(progress >= 1 ? "罐盖已掀开！" : "切口进度 " + pct + "%"),
        L.cx,
        box.contentY + box.contentH - 18
      );
    }

    _renderMatchAndStoveStage(ctx, box, time) {
      const P = G.CONFIG.PAL;
      const C = G.CONFIG.UI_C;
      const L = this._getMatchLayout(box);

      if (!this._matchInit) {
        this.matchX = L.defaultMatchX;
        this.matchY = L.defaultMatchY;
        this._matchInit = true;
      }

      // 1. 左侧：复古纸质火柴盒 + 磷纸擦火条
      const mb = L.matchbox;
      ctx.fillStyle = P.cream0;
      G.UI.roundRect(ctx, mb.x, mb.y, mb.w, mb.h, 5);
      ctx.fill();
      ctx.strokeStyle = P.brown1;
      ctx.lineWidth = 2;
      ctx.stroke();

      // 复古火柴盒封面图案（红/琥珀色太阳纹）
      ctx.fillStyle = P.rust1;
      G.UI.roundRect(ctx, mb.x + 12, mb.y + 16, mb.w - 50, mb.h - 32, 3);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(mb.x + 68, mb.y + 94, 24, 0, Math.PI * 2);
      ctx.fillStyle = P.amber0;
      ctx.fill();

      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());

      ctx.font = (isEn ? "600 13.5px " : "600 16px ") + G.UI.FONT_SERIF;
      ctx.fillStyle = P.cream1;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t("安全火柴"), mb.x + 68, mb.y + 144);

      // 右侧暗红褐色磷纸擦火条
      const st = L.striker;
      ctx.fillStyle = P.red1;
      ctx.fillRect(st.x, st.y, st.w, st.h);
      ctx.fillStyle = P.brown0;
      for (let sy = st.y + 4; sy < st.y + st.h - 4; sy += 8) {
        ctx.fillRect(st.x + 3, sy, st.w - 6, 3);
      }

      if (!this.matchLit) {
        const pulse = 0.55 + 0.4 * Math.sin(time * 5);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = P.amber0;
        ctx.lineWidth = 2;
        ctx.strokeRect(st.x - 2, st.y - 2, st.w + 4, st.h + 4);
        ctx.font = (isEn ? "500 12px " : "500 13px ") + G.UI.FONT_SANS;
        ctx.fillStyle = P.amber0;
        ctx.fillText(t("↕ 划过此处"), st.x + st.w / 2, st.y - 14);
        ctx.restore();
      }

      // 2. 右侧：便携卡式炉头与小汤锅
      const sx = L.stoveCenterX;
      const sy = L.stoveCenterY;

      // 炉架底座
      ctx.fillStyle = P.teal1;
      G.UI.roundRect(ctx, sx - 96, sy - 86, 192, 172, 10);
      ctx.fill();
      ctx.strokeStyle = P.teal3;
      ctx.lineWidth = 2;
      ctx.stroke();

      // 圆形金属炉头
      ctx.beginPath();
      ctx.arc(sx, sy, 62, 0, Math.PI * 2);
      ctx.fillStyle = P.void;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = this.stoveLit ? P.orange1 : P.teal3;
      ctx.stroke();

      // 若已点燃：绘制跃动的暖琥珀/橙色环形火焰
      if (this.stoveLit) {
        const flameCount = 12;
        for (let i = 0; i < flameCount; i++) {
          const ang = (i / flameCount) * Math.PI * 2 + time * 1.4;
          const jitter = Math.sin(time * 18 + i * 2.1) * 5;
          const fx = sx + Math.cos(ang) * (54 + jitter * 0.4);
          const fy = sy + Math.sin(ang) * (54 + jitter * 0.4);
          ctx.beginPath();
          ctx.arc(fx, fy, 11 + jitter * 0.3, 0, Math.PI * 2);
          ctx.fillStyle = i % 2 === 0 ? P.orange1 : P.amber0;
          ctx.fill();
        }
      } else if (this.matchLit) {
        // 火柴已点燃，炉头脉冲提示“触碰点火”
        const pulse = 0.55 + 0.4 * Math.sin(time * 6);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(sx, sy, 68, 0, Math.PI * 2);
        ctx.strokeStyle = P.amber0;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      // 架在炉头上的金属小汤锅（内盛热罐头饭）
      ctx.beginPath();
      ctx.arc(sx, sy, 46, 0, Math.PI * 2);
      ctx.fillStyle = P.teal5;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = P.teal7;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(sx, sy, 38, 0, Math.PI * 2);
      ctx.fillStyle = this.stoveLit ? P.orange0 : P.rust0;
      ctx.fill();

      // 锅内饭菜质感色块
      ctx.fillStyle = P.amber0;
      ctx.fillRect(sx - 18, sy - 12, 16, 10);
      ctx.fillRect(sx + 6, sy + 6, 14, 10);
      ctx.fillStyle = P.cream0;
      ctx.fillRect(sx - 6, sy + 10, 10, 8);

      // 加热进度条（点燃后显示）
      if (this.stoveLit) {
        const barW = 192;
        const barX = sx - barW / 2;
        const barY = sy + 98;
        G.UI.drawBar(ctx, barX, barY, barW, 14, this.heatProgress, {
          fillColor: P.amber0,
        });
        ctx.font = "500 13px " + G.UI.FONT_SANS;
        ctx.fillStyle = P.amber0;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          t(this.heatProgress >= 1 ? "加热完成！" : "正在加热……"),
          sx,
          barY + 28
        );
      } else {
        ctx.font = "500 13px " + G.UI.FONT_SANS;
        ctx.fillStyle = this.matchLit ? P.amber0 : C.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          t(this.matchLit ? "将燃着的火柴移到炉头点火" : "便携卡式炉 · 未点火"),
          sx,
          sy + 104
        );
      }

      // 3. 可拖拽木质火柴（炉火点燃后收起）
      if (!this.stoveLit) {
        const mx = this.matchX;
        const my = this.matchY;
        const tipX = mx - 36;
        const tipY = my - 12;

        ctx.save();
        // 木梗
        ctx.strokeStyle = P.tan1;
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(mx + 44, my + 24);
        ctx.stroke();

        // 暗红火柴头
        ctx.beginPath();
        ctx.arc(tipX, tipY, 8, 0, Math.PI * 2);
        ctx.fillStyle = this.matchLit ? P.ink : P.rust1;
        ctx.fill();

        // 点燃后的火柴火焰
        if (this.matchLit) {
          const sway = Math.sin(time * 22) * 3;
          ctx.beginPath();
          ctx.ellipse(tipX + sway, tipY - 14, 10, 18, 0, 0, Math.PI * 2);
          ctx.fillStyle = P.orange1;
          ctx.fill();

          ctx.beginPath();
          ctx.ellipse(tipX + sway * 0.6, tipY - 11, 6, 11, 0, 0, Math.PI * 2);
          ctx.fillStyle = P.amber0;
          ctx.fill();

          ctx.beginPath();
          ctx.ellipse(tipX + sway * 0.3, tipY - 8, 3, 6, 0, 0, Math.PI * 2);
          ctx.fillStyle = P.cream1;
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  G.CookingModal = CookingModal;
})(window.G = window.G || {});
