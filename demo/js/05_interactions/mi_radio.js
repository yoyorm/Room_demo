/* ============================================================
   05_interactions/mi_radio.js
   Layer 2 特写微交互：
   1. G.RobotBatteryModal — 扫地机器人底仓拆解取电池
   2. G.RadioTuneModal    — 复古收音机装电池与手动调频
   ============================================================ */
(function (G) {
  "use strict";

  // ============================================================
  // 1. 扫地机器人 · 拆解电池仓
  // ============================================================
  class RobotBatteryModal extends G.MicroInteraction {
    /**
     * @param {Function} [onComplete] 取出电池完成后的回调
     */
    constructor(onComplete) {
      super(
        "扫地机器人 · 拆解电池仓",
        "向右滑开底盖，点击取出里面的备用电池",
        onComplete,
        {
          width: 700,
          height: 470,
          completeText: "已取出旧电池",
        }
      );

      this.hatchProgress = 0; // 0=闭合, 1=完全滑开
      this.batteryTaken = false;

      this._draggingHatch = false;
      this._dragStartX = 0;
      this._dragStartProgress = 0;
      this._hoverHatch = false;
      this._hoverBattery = false;
      this._snapSoundPlayed = false;
    }

    onOpen(engine) {
      super.onOpen(engine);
      if (engine && engine.state && engine.state.flags && engine.state.flags.robotDisassembled) {
        this.hatchProgress = 1;
        this.batteryTaken = true;
      }
    }

    /** 计算扫地机底面、电池仓与滑盖的屏幕几何 */
    _getLayout(box) {
      const cx = Math.round(box.contentX + box.contentW * 0.46);
      const cy = Math.round(box.contentY + box.contentH * 0.52);
      const radius = 142;

      const bayW = 148;
      const bayH = 74;
      const bay = {
        x: Math.round(cx - bayW / 2),
        y: Math.round(cy - bayH / 2 + 8),
        w: bayW,
        h: bayH,
      };

      const battery = {
        x: bay.x + 18,
        y: bay.y + 15,
        w: bay.w - 36,
        h: bay.h - 30,
      };

      const slideSpan = bayW + 18;
      const hatch = {
        x: Math.round(bay.x + this.hatchProgress * slideSpan),
        y: bay.y - 4,
        w: bay.w + 4,
        h: bay.h + 8,
      };

      return { cx, cy, radius, bay, battery, hatch, slideSpan };
    }

    onPointerDown(sx, sy) {
      if (super.onPointerDown(sx, sy)) return true;
      if (this.completed) return true;

      const box = this.getPanelBox();
      const L = this._getLayout(box);

      // 优先检测：底盖已滑开时点击裸露电池取出
      if (this.hatchProgress >= 0.85 && !this.batteryTaken) {
        if (G.UI && G.UI.hitRect(L.battery, sx, sy)) {
          this._extractBattery();
          return true;
        }
      }

      // 检测是否按住底盖准备滑动
      const grabRect = {
        x: L.hatch.x - 10,
        y: L.hatch.y - 10,
        w: L.hatch.w + 20,
        h: L.hatch.h + 20,
      };
      if (G.UI && G.UI.hitRect(grabRect, sx, sy)) {
        this._draggingHatch = true;
        this._dragStartX = sx;
        this._dragStartProgress = this.hatchProgress;
        return true;
      }

      return true;
    }

    onPointerMove(sx, sy) {
      super.onPointerMove(sx, sy);
      const box = this.getPanelBox();
      const L = this._getLayout(box);

      this._hoverHatch = Boolean(G.UI && G.UI.hitRect(L.hatch, sx, sy));
      this._hoverBattery = Boolean(
        this.hatchProgress >= 0.85 &&
          !this.batteryTaken &&
          G.UI &&
          G.UI.hitRect(L.battery, sx, sy)
      );

      if (this._draggingHatch && !this.completed) {
        const dx = sx - this._dragStartX;
        const next = G.Math.clamp(this._dragStartProgress + dx / L.slideSpan, 0, 1);
        this.hatchProgress = next;

        if (next >= 0.85 && !this._snapSoundPlayed) {
          this._snapSoundPlayed = true;
          if (this.engine && this.engine.events) {
            this.engine.events.emit("audio:sfx", { id: "click" });
          }
        }
      }
    }

    onPointerUp(_sx, _sy, _e, wasDrag) {
      if (!this._draggingHatch) return;
      this._draggingHatch = false;

      if (!wasDrag && this.hatchProgress < 0.85) {
        // 支持轻量点击辅助滑开，避免触控板卡顿
        this.hatchProgress = Math.min(1, this.hatchProgress + 0.5);
      }
      if (this.hatchProgress >= 0.85) {
        this.hatchProgress = 1;
        if (!this._snapSoundPlayed) {
          this._snapSoundPlayed = true;
          if (this.engine && this.engine.events) {
            this.engine.events.emit("audio:sfx", { id: "click" });
          }
        }
      }
    }

    _extractBattery() {
      if (this.batteryTaken || this.completed) return;
      this.batteryTaken = true;

      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;

      if (state) {
        state.addItem({ id: "battery", name: "旧电池", icon: "battery", count: 1 });
        if (state.flags) {
          state.flags.robotDisassembled = true;
        }
      }
      if (events) {
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text: "底仓弹簧还绷得挺紧，抠出一节沉甸甸的旧电池，应该还有余电。",
          duration: 3.2,
        });
      }

      this.complete(0.75, { item: "battery" });
    }

    renderContent(ctx, box, time) {
      const P = G.CONFIG.PAL;
      const C = G.CONFIG.UI_C;
      const L = this._getLayout(box);

      // 工作台浅网格底板
      ctx.fillStyle = "rgba(14, 21, 23, 0.55)";
      G.UI.roundRect(ctx, box.contentX, box.contentY, box.contentW, box.contentH, 4);
      ctx.fill();
      ctx.strokeStyle = C.lineDim;
      ctx.lineWidth = 1;
      ctx.stroke();

      // 1. 扫地机器人底面圆形外壳
      ctx.save();
      ctx.beginPath();
      ctx.arc(L.cx, L.cy, L.radius + 6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.fill();

      // 防撞外圈
      ctx.beginPath();
      ctx.arc(L.cx, L.cy, L.radius, 0, Math.PI * 2);
      ctx.fillStyle = P.teal1;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = P.teal3;
      ctx.stroke();

      // 内底盘
      ctx.beginPath();
      ctx.arc(L.cx, L.cy, L.radius - 14, 0, Math.PI * 2);
      ctx.fillStyle = P.teal2;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = P.teal4;
      ctx.stroke();

      // 顶部万向轮
      ctx.beginPath();
      ctx.arc(L.cx, L.cy - L.radius + 36, 16, 0, Math.PI * 2);
      ctx.fillStyle = P.void;
      ctx.fill();
      ctx.strokeStyle = P.teal4;
      ctx.stroke();
      ctx.fillStyle = P.teal5;
      ctx.fillRect(L.cx - 5, L.cy - L.radius + 26, 10, 20);

      // 左右驱动橡胶轮
      const drawWheel = (wx) => {
        ctx.fillStyle = P.ink;
        G.UI.roundRect(ctx, wx, L.cy - 34, 22, 68, 4);
        ctx.fill();
        ctx.strokeStyle = P.teal3;
        ctx.stroke();
        ctx.fillStyle = P.teal1;
        for (let ty = L.cy - 26; ty <= L.cy + 24; ty += 10) {
          ctx.fillRect(wx + 3, ty, 16, 4);
        }
      };
      drawWheel(L.cx - L.radius + 20);
      drawWheel(L.cx + L.radius - 42);

      // 底部滚刷吸口装饰
      ctx.fillStyle = P.teal0;
      G.UI.roundRect(ctx, L.cx - 56, L.cy + 62, 112, 22, 3);
      ctx.fill();
      ctx.strokeStyle = P.teal3;
      ctx.stroke();
      ctx.fillStyle = P.rust0;
      for (let bx = L.cx - 46; bx <= L.cx + 38; bx += 16) {
        ctx.fillRect(bx, L.cy + 67, 8, 12);
      }

      // 2. 电池仓凹槽
      ctx.fillStyle = P.void;
      G.UI.roundRect(ctx, L.bay.x, L.bay.y, L.bay.w, L.bay.h, 4);
      ctx.fill();
      ctx.strokeStyle = P.teal4;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 左侧负极弹簧与右侧正极铜片
      ctx.strokeStyle = P.tan0;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(L.bay.x + 6, L.bay.y + 24);
      ctx.lineTo(L.bay.x + 15, L.bay.y + 30);
      ctx.lineTo(L.bay.x + 6, L.bay.y + 37);
      ctx.lineTo(L.bay.x + 15, L.bay.y + 44);
      ctx.lineTo(L.bay.x + 6, L.bay.y + 50);
      ctx.stroke();

      ctx.fillStyle = P.amber0;
      ctx.fillRect(L.bay.x + L.bay.w - 11, L.bay.y + 24, 6, 26);

      // 3. 舱内圆柱干电池（若未取出）
      if (!this.batteryTaken) {
        const b = L.battery;
        const glow = this.hatchProgress >= 0.85 ? 0.55 + 0.35 * Math.sin(time * 5) : 0;

        if (glow > 0) {
          ctx.save();
          ctx.strokeStyle = this._hoverBattery ? P.cream1 : P.amber0;
          ctx.globalAlpha = this._hoverBattery ? 0.95 : glow;
          ctx.lineWidth = 3;
          G.UI.roundRect(ctx, b.x - 4, b.y - 4, b.w + 14, b.h + 8, 6);
          ctx.stroke();
          ctx.restore();
        }

        // 电池圆柱主体
        ctx.fillStyle = P.teal4;
        G.UI.roundRect(ctx, b.x, b.y, b.w, b.h, 5);
        ctx.fill();
        // 暖琥珀色正极半段
        ctx.fillStyle = P.orange0;
        G.UI.roundRect(ctx, b.x + b.w * 0.62, b.y, b.w * 0.38, b.h, 4);
        ctx.fill();
        // 顶部金属高光条
        ctx.fillStyle = "rgba(255, 240, 207, 0.32)";
        ctx.fillRect(b.x + 6, b.y + 5, b.w - 12, 7);
        // 金属正极凸头
        ctx.fillStyle = P.cream0;
        ctx.fillRect(b.x + b.w, b.y + 12, 7, b.h - 24);
        ctx.strokeStyle = P.ink;
        ctx.lineWidth = 1.5;
        G.UI.roundRect(ctx, b.x, b.y, b.w, b.h, 5);
        ctx.stroke();

        // 电池文字标示
        ctx.font = "600 14px " + G.UI.FONT_SANS;
        ctx.fillStyle = P.cream1;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("1.5V  +", b.x + b.w * 0.52, b.y + b.h * 0.52);
      } else {
        const t = (s) => (G.I18N ? G.I18N.t(s) : s);
        ctx.font = "400 14px " + G.UI.FONT_SANS;
        ctx.fillStyle = C.dim;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(t("电池仓已空"), L.bay.x + L.bay.w / 2, L.bay.y + L.bay.h / 2);
      }

      // 4. 可横向滑动的电池底盖
      const h = L.hatch;
      ctx.fillStyle = this._draggingHatch || this._hoverHatch ? P.teal4 : P.teal3;
      G.UI.roundRect(ctx, h.x, h.y, h.w, h.h, 5);
      ctx.fill();
      ctx.strokeStyle = this._draggingHatch || this._hoverHatch ? P.amber0 : P.teal5;
      ctx.lineWidth = 2;
      ctx.stroke();

      // 防滑凹槽纹理
      ctx.fillStyle = P.teal1;
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(h.x + 18 + i * 10, h.y + 18, 4, h.h - 36);
      }

      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());

      // 滑动方向箭头指引
      if (this.hatchProgress < 0.85) {
        const pulse = 0.6 + 0.4 * Math.sin(time * 4.5);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.font = (isEn ? "600 14px " : "600 18px ") + G.UI.FONT_SANS;
        ctx.fillStyle = P.amber0;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(t("向右滑开 →"), h.x + h.w * (isEn ? 0.65 : 0.62), h.y + h.h * 0.5);
        ctx.restore();
      } else if (!this.batteryTaken) {
        // 底盖已开，在舱口上方提示点击取出
        ctx.font = (isEn ? "600 14px " : "600 15px ") + G.UI.FONT_SERIF;
        ctx.fillStyle = P.amber0;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(t("↓ 点击取出旧电池"), L.bay.x + L.bay.w / 2, L.bay.y - 18);
      }

      ctx.restore();
    }
  }

  // ============================================================
  // 2. 旧收音机 · 手动调频
  // ============================================================
  class RadioTuneModal extends G.MicroInteraction {
    /**
     * @param {Function} [onComplete] 调频锁定完成后的回调（触发阳台敲击声线索）
     */
    constructor(onComplete) {
      super(
        "旧收音机 · 手动调频",
        "装入电池后，左右拖动调频旋钮寻找清晰信号",
        onComplete,
        {
          width: 760,
          height: 500,
          completeText: "已锁定应急广播 · 96.4 MHz",
        }
      );

      this.minFreq = 88.0;
      this.maxFreq = 108.0;
      this.targetFreq = 96.4;
      this.freq = 90.2;

      this.batteryInserted = false;
      this.clarity = 0;
      this.lockTimer = 0;
      this.lockRequired = 0.65;
      this.locked = false;

      this._draggingDial = false;
      this._hoverSlot = false;
      this._hoverKnob = false;
      this._statusMsg = "";
      this._statusTimer = 0;

      this.broadcastText =
        "……滋……城区应急短波……主干电网与云端节点已断满九十六小时，暂未接到恢复通知……请高层住户熄灭明火、节约余水，天亮走步行楼梯，到南门绿地互助点登记……";
    }

    onOpen(engine) {
      super.onOpen(engine);
      const state = engine ? engine.state : null;
      if (state && state.flags && state.flags.radioBatteryInserted) {
        this.batteryInserted = true;
        this._recalcClarity();
        this._emitRadioTune(true);
      }
    }

    onClose() {
      this._emitRadioTune(false);
    }

    _emitRadioTune(active) {
      if (this.engine && this.engine.events) {
        this.engine.events.emit("radio:tune", {
          clarity: active ? this.clarity : 0,
          active: Boolean(active),
        });
      }
    }

    _recalcClarity() {
      if (!this.batteryInserted) {
        this.clarity = 0;
        return;
      }
      const d = Math.abs(this.freq - this.targetFreq);
      // 距离 <= 0.35 MHz 时 clarity >= 0.88，平滑过渡
      const raw = G.Math.clamp(1 - d / 3.0, 0, 1);
      this.clarity = Math.pow(raw, 1.15);
    }

    _getLayout(box) {
      const rx = box.contentX + 12;
      const ry = box.contentY + 12;
      const rw = box.contentW - 24;
      const rh = box.contentH - 24;

      const slot = {
        x: rx + 22,
        y: ry + 48,
        w: 146,
        h: rh - 96,
      };

      const rightX = slot.x + slot.w + 26;
      const rightW = rx + rw - rightX - 22;

      const scale = {
        x: rightX,
        y: ry + 24,
        w: rightW,
        h: 92,
      };

      const wave = {
        x: rightX,
        y: scale.y + scale.h + 18,
        w: rightW,
        h: 96,
      };

      const slider = {
        x: rightX + 12,
        y: wave.y + wave.h + 36,
        w: rightW - 140,
        h: 22,
      };

      const ratio = (this.freq - this.minFreq) / (this.maxFreq - this.minFreq);
      const knobCenterX = Math.round(slider.x + ratio * slider.w);
      const knobCenterY = Math.round(slider.y + slider.h / 2);

      return {
        body: { x: rx, y: ry, w: rw, h: rh },
        slot,
        scale,
        wave,
        slider,
        knobCenterX,
        knobCenterY,
        knobRadius: 20,
      };
    }

    _setFreqFromScreenX(sx, slider) {
      const ratio = G.Math.clamp((sx - slider.x) / slider.w, 0, 1);
      const rawFreq = this.minFreq + ratio * (this.maxFreq - this.minFreq);
      this.freq = Math.round(rawFreq * 10) / 10;
      this._recalcClarity();
      this._emitRadioTune(true);
    }

    update(dt, time) {
      super.update(dt, time);

      if (this._statusTimer > 0) {
        this._statusTimer = Math.max(0, this._statusTimer - dt);
        if (this._statusTimer === 0) this._statusMsg = "";
      }

      if (this.batteryInserted && !this.locked && !this.completed) {
        if (this.clarity >= 0.88) {
          this.lockTimer += dt;
          if (this.lockTimer >= this.lockRequired) {
            this._lockSignal();
          }
        } else {
          this.lockTimer = Math.max(0, this.lockTimer - dt * 1.8);
        }
      }
    }

    _lockSignal() {
      if (this.locked) return;
      this.locked = true;
      this._draggingDial = false;
      this.freq = this.targetFreq;
      this.clarity = 1;
      this._emitRadioTune(true);

      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;

      if (state && state.flags) {
        state.flags.radioTuned = true;
      }
      if (events) {
        events.emit("audio:sfx", { id: "click" });
      }

      this.complete(2.2, { freq: this.targetFreq });
    }

    onPointerDown(sx, sy) {
      if (super.onPointerDown(sx, sy)) return true;
      if (this.completed || this.locked) return true;

      const box = this.getPanelBox();
      const L = this._getLayout(box);

      // 1. 点击左侧电池槽装入电池
      if (!this.batteryInserted && G.UI && G.UI.hitRect(L.slot, sx, sy)) {
        const state = this.engine ? this.engine.state : null;
        if (state && state.hasItem("battery")) {
          state.removeItem("battery", 1);
          this.batteryInserted = true;
          if (state.flags) {
            state.flags.radioBatteryInserted = true;
          }
          this._recalcClarity();
          this._emitRadioTune(true);
          if (this.engine && this.engine.events) {
            this.engine.events.emit("audio:sfx", { id: "click" });
          }
        } else {
          this._statusMsg = "口袋里没电池，客厅那些停摆的家电里兴许能拆出一节。";
          this._statusTimer = 2.6;
          if (this.engine && this.engine.events) {
            this.engine.events.emit("audio:sfx", { id: "click" });
          }
        }
        return true;
      }

      // 2. 装入电池后，拖动调频滑轨/旋钮或直接拖动频率表盘
      if (this.batteryInserted) {
        const sliderHit = {
          x: L.slider.x - 18,
          y: L.slider.y - 22,
          w: L.slider.w + 36,
          h: L.slider.h + 44,
        };
        if (
          (G.UI && G.UI.hitRect(sliderHit, sx, sy)) ||
          (G.UI && G.UI.hitRect(L.scale, sx, sy))
        ) {
          this._draggingDial = true;
          const targetBar = G.UI.hitRect(L.scale, sx, sy) ? L.scale : L.slider;
          this._setFreqFromScreenX(sx, targetBar);
          return true;
        }
      } else {
        this._statusMsg = "先点左侧电池槽，把旧电池装进去。";
        this._statusTimer = 2.0;
      }

      return true;
    }

    onPointerMove(sx, sy) {
      super.onPointerMove(sx, sy);
      const box = this.getPanelBox();
      const L = this._getLayout(box);

      this._hoverSlot = Boolean(!this.batteryInserted && G.UI && G.UI.hitRect(L.slot, sx, sy));
      const distKnob = Math.hypot(sx - L.knobCenterX, sy - L.knobCenterY);
      this._hoverKnob = Boolean(this.batteryInserted && distKnob <= L.knobRadius + 10);

      if (this._draggingDial && this.batteryInserted && !this.locked) {
        this._setFreqFromScreenX(sx, L.slider);
      }
    }

    onPointerUp() {
      this._draggingDial = false;
    }

    renderContent(ctx, box, time) {
      const P = G.CONFIG.PAL;
      const C = G.CONFIG.UI_C;
      const L = this._getLayout(box);
      const state = this.engine ? this.engine.state : null;
      const hasBattery = Boolean(state && state.hasItem("battery"));

      // 1. 复古暖木收音机机箱外壳
      ctx.fillStyle = P.brown1;
      G.UI.roundRect(ctx, L.body.x, L.body.y, L.body.w, L.body.h, 8);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = P.wood1;
      ctx.stroke();

      // 内嵌金属黄铜装饰框
      ctx.strokeStyle = C.lineDim;
      ctx.lineWidth = 1.2;
      G.UI.roundRect(ctx, L.body.x + 10, L.body.y + 10, L.body.w - 20, L.body.h - 20, 5);
      ctx.stroke();

      // 2. 左侧电池仓面板
      ctx.fillStyle = P.shadow;
      G.UI.roundRect(ctx, L.slot.x, L.slot.y, L.slot.w, L.slot.h, 6);
      ctx.fill();
      ctx.strokeStyle = this._hoverSlot
        ? P.amber0
        : !this.batteryInserted && hasBattery
        ? P.orange1
        : P.brown3;
      ctx.lineWidth = this._hoverSlot ? 2.5 : 1.5;
      ctx.stroke();

      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());

      ctx.font = "500 13px " + G.UI.FONT_SANS;
      ctx.fillStyle = C.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t("电池仓 (1.5V)"), L.slot.x + L.slot.w / 2, L.slot.y - 16);

      if (!this.batteryInserted) {
        // 内部正负极触点
        ctx.fillStyle = P.amber0;
        ctx.fillRect(L.slot.x + L.slot.w / 2 - 16, L.slot.y + 18, 32, 6);
        ctx.fillStyle = P.tan0;
        ctx.fillRect(L.slot.x + L.slot.w / 2 - 12, L.slot.y + L.slot.h - 24, 24, 5);

        const pulse = hasBattery ? 0.65 + 0.35 * Math.sin(time * 4.5) : 0.7;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.font = "600 15px " + G.UI.FONT_SERIF;
        ctx.fillStyle = hasBattery ? P.amber0 : C.muted;
        ctx.fillText(
          t(hasBattery ? "点击装入" : "缺少电池"),
          L.slot.x + L.slot.w / 2,
          L.slot.y + L.slot.h * 0.46
        );
        ctx.font = (isEn ? "400 12px " : "400 13px ") + G.UI.FONT_SANS;
        ctx.fillStyle = hasBattery ? P.cream0 : C.dim;
        ctx.fillText(
          t(hasBattery ? "[ 旧电池 ×1 ]" : "需拆解寻找"),
          L.slot.x + L.slot.w / 2,
          L.slot.y + L.slot.h * 0.58
        );
        ctx.restore();
      } else {
        // 已装入的干电池
        const bx = L.slot.x + 34;
        const by = L.slot.y + 32;
        const bw = L.slot.w - 68;
        const bh = L.slot.h - 64;
        ctx.fillStyle = P.cream0;
        ctx.fillRect(bx + bw / 2 - 12, by - 7, 24, 8);
        ctx.fillStyle = P.teal4;
        G.UI.roundRect(ctx, bx, by, bw, bh, 5);
        ctx.fill();
        ctx.fillStyle = P.orange0;
        G.UI.roundRect(ctx, bx, by, bw, bh * 0.38, 4);
        ctx.fill();
        ctx.strokeStyle = P.ink;
        ctx.lineWidth = 1.5;
        G.UI.roundRect(ctx, bx, by, bw, bh, 5);
        ctx.stroke();

        // 电源指示灯
        ctx.beginPath();
        ctx.arc(L.slot.x + L.slot.w / 2, L.slot.y + L.slot.h + 18, 5, 0, Math.PI * 2);
        ctx.fillStyle = P.amber0;
        ctx.fill();
        ctx.font = "500 12px " + G.UI.FONT_SANS;
        ctx.fillStyle = P.amber0;
        ctx.fillText(t("已通电"), L.slot.x + L.slot.w / 2, L.slot.y + L.slot.h + 34);
      }

      // 3. 右上：复古模拟频率表盘窗
      const sc = L.scale;
      ctx.fillStyle = this.batteryInserted ? "#2c2116" : P.teal0;
      G.UI.roundRect(ctx, sc.x, sc.y, sc.w, sc.h, 5);
      ctx.fill();

      if (this.batteryInserted) {
        // 暖琥珀表盘背光
        const grad = ctx.createLinearGradient(sc.x, sc.y, sc.x, sc.y + sc.h);
        grad.addColorStop(0, "rgba(240, 173, 90, 0.22)");
        grad.addColorStop(0.5, "rgba(240, 173, 90, 0.08)");
        grad.addColorStop(1, "rgba(240, 173, 90, 0.18)");
        ctx.fillStyle = grad;
        G.UI.roundRect(ctx, sc.x, sc.y, sc.w, sc.h, 5);
        ctx.fill();
      }

      ctx.strokeStyle = this.batteryInserted ? P.tan0 : P.teal2;
      ctx.lineWidth = 2;
      ctx.stroke();

      // 频率刻度线 (88..108 MHz)
      const padX = 24;
      const trackW = sc.w - padX * 2;
      for (let f = 88; f <= 108; f += 1) {
        const t = (f - this.minFreq) / (this.maxFreq - this.minFreq);
        const tx = Math.round(sc.x + padX + t * trackW);
        const major = f % 4 === 0;
        ctx.strokeStyle = this.batteryInserted
          ? major
            ? P.cream0
            : "rgba(240, 211, 160, 0.4)"
          : P.teal3;
        ctx.lineWidth = major ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(tx, sc.y + 20);
        ctx.lineTo(tx, sc.y + (major ? 44 : 34));
        ctx.stroke();

        if (major) {
          ctx.font = "500 13px " + G.UI.FONT_SANS;
          ctx.fillStyle = this.batteryInserted ? P.cream0 : P.teal4;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillText(String(f), tx, sc.y + 50);
        }
      }

      // 红色调频指针
      const ptrRatio = (this.freq - this.minFreq) / (this.maxFreq - this.minFreq);
      const ptrX = Math.round(sc.x + padX + ptrRatio * trackW);
      ctx.strokeStyle = this.locked ? P.amber0 : C.redBright;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ptrX, sc.y + 8);
      ctx.lineTo(ptrX, sc.y + sc.h - 8);
      ctx.stroke();

      // 4. 中部：实时信号波形窗（或锁定后的广播文字）
      const wv = L.wave;
      ctx.fillStyle = P.teal0;
      G.UI.roundRect(ctx, wv.x, wv.y, wv.w, wv.h, 5);
      ctx.fill();
      ctx.strokeStyle = this.locked ? P.amber0 : P.teal3;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (this.locked) {
        // 锁定成功：显示清晰广播字幕（英文较长时缩小行距确保完整落入示波窗）
        ctx.font = "600 13px " + G.UI.FONT_SANS;
        ctx.fillStyle = P.amber0;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(t("● 应急广播 · 96.4 MHz"), wv.x + 14, wv.y + 8);

        ctx.font = (isEn ? "500 12.5px " : "500 15px ") + G.UI.FONT_SERIF;
        ctx.fillStyle = P.cream1;
        const lines = G.UI.wrapText(ctx, t(this.broadcastText), wv.w - 28);
        const lineStep = isEn ? 15.5 : 21;
        const startY = isEn ? wv.y + 26 : wv.y + 30;
        for (let i = 0; i < lines.length; i++) {
          ctx.fillText(lines[i], wv.x + 14, startY + i * lineStep);
        }
      } else if (!this.batteryInserted) {
        ctx.strokeStyle = P.teal2;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(wv.x + 14, wv.y + wv.h / 2);
        ctx.lineTo(wv.x + wv.w - 14, wv.y + wv.h / 2);
        ctx.stroke();

        ctx.font = "400 14px " + G.UI.FONT_SANS;
        ctx.fillStyle = P.teal4;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(t("— 无电源信号 —"), wv.x + wv.w / 2, wv.y + wv.h / 2 - 14);
      } else {
        // 动态混合波形：远离目标为锯齿杂波，靠近目标平滑收敛为暖色正弦波
        const midY = wv.y + wv.h / 2;
        const samples = 76;
        const stepX = (wv.w - 24) / samples;
        const noiseAmp = (1 - this.clarity) * 26;
        const sineAmp = 8 + this.clarity * 18;

        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const x = wv.x + 12 + i * stepX;
          const phase = i * 0.34 - time * 9.0;
          const clean = Math.sin(phase) * sineAmp;
          // 确定性高频伪噪，避免闪烁过于刺眼
          const n =
            (Math.sin(i * 12.9898 + time * 42.3) * 0.5 +
              Math.cos(i * 7.13 - time * 61.7) * 0.5) *
            noiseAmp;
          const y = G.Math.clamp(midY + clean + n, wv.y + 8, wv.y + wv.h - 8);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = this.clarity >= 0.88 ? P.amber0 : P.teal6;
        ctx.lineWidth = this.clarity >= 0.88 ? 2.5 : 1.8;
        ctx.stroke();

        // 信号清晰度与锁定进度提示
        ctx.font = "500 12px " + G.UI.FONT_SANS;
        ctx.fillStyle = this.clarity >= 0.88 ? P.amber0 : C.muted;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        const pct = Math.round(this.clarity * 100);
        ctx.fillText(t("信号清晰度 " + pct + "%"), wv.x + 12, wv.y + 8);

        if (this.lockTimer > 0) {
          const lockRatio = G.Math.clamp(this.lockTimer / this.lockRequired, 0, 1);
          G.UI.drawBar(ctx, wv.x + wv.w - 148, wv.y + 10, 134, 10, lockRatio, {
            fillColor: P.amber0,
          });
        }
      }

      // 5. 下部：黄铜调频滑轨、旋钮与数字频点读数
      const sl = L.slider;
      ctx.fillStyle = P.shadow;
      G.UI.roundRect(ctx, sl.x, sl.y + 6, sl.w, 10, 5);
      ctx.fill();
      ctx.strokeStyle = P.brown3;
      ctx.lineWidth = 1;
      ctx.stroke();

      // 黄铜圆旋钮
      ctx.beginPath();
      ctx.arc(L.knobCenterX, L.knobCenterY, L.knobRadius, 0, Math.PI * 2);
      ctx.fillStyle = !this.batteryInserted
        ? P.brown2
        : this._draggingDial || this._hoverKnob
        ? P.amber0
        : P.tan0;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = this.batteryInserted ? P.cream0 : P.brown1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(L.knobCenterX, L.knobCenterY, 6, 0, Math.PI * 2);
      ctx.fillStyle = P.brown1;
      ctx.fill();

      // 频点数字显示
      ctx.font = "600 22px " + G.UI.FONT_SANS;
      ctx.fillStyle = this.batteryInserted ? P.cream1 : C.dim;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(this.freq.toFixed(1) + " MHz", L.scale.x + L.scale.w, L.knobCenterY);

      // 临时状态提示（如未持电池时）
      if (this._statusMsg) {
        const statusStr = t(this._statusMsg);
        let statusSize = isEn ? 13 : 14;
        ctx.font = "500 " + statusSize + "px " + G.UI.FONT_SERIF;
        while (statusSize > 11 && ctx.measureText(statusStr).width > L.body.w - 36) {
          statusSize -= 0.5;
          ctx.font = "500 " + statusSize + "px " + G.UI.FONT_SERIF;
        }
        ctx.fillStyle = P.orange1;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(statusStr, box.x + box.w / 2, L.body.y + L.body.h - 14);
      }
    }
  }

  G.RobotBatteryModal = RobotBatteryModal;
  G.RadioTuneModal = RadioTuneModal;
})(window.G = window.G || {});
