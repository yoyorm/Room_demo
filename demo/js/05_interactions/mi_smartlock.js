/* ============================================================
   05_interactions/mi_smartlock.js
   Layer 2 特写微交互：智能门锁 · 应急手动开锁
   三阶段机械触感解谜：
   1. pry        — 使用一字螺丝刀（1 次弹开）或厚硬币（3 次撬松）向上撬开底部应急盖
   2. insert_key — 露出黄铜机械钥匙孔，点击或拖入备用钥匙
   3. turn_key   — 围绕钥匙孔顺时针旋转 90°（Math.atan2 连续角位移），带动锁舌缩回
   ============================================================ */
(function (G) {
  "use strict";

  class SmartLockModal extends G.MicroInteraction {
    /**
     * @param {Function} [onComplete] 开锁成功后的回调
     */
    constructor(onComplete) {
      super(
        "智能门锁 · 应急手动开锁",
        "向上拖动或点击底部应急盖板，尝试撬开机械锁孔",
        onComplete,
        {
          width: 760,
          height: 520,
          completeText: "机械锁舌已弹开",
        }
      );

      this.coverPried = false;
      this.pryCount = 0; // 硬币需 3 次撬动；螺丝刀 1 次弹开
      this.keyInserted = false;
      this.turnAngle = 0; // 0 -> Math.PI / 2 (顺时针 90°)
      this.unlocked = false;

      // 拖拽与交互状态
      this._draggingCap = false;
      this._capDragStartY = 0;
      this._capPullOffset = 0;
      this._draggingKey = false;
      this._keyPos = { x: 0, y: 0 };
      this._draggingTurn = false;
      this._lastAngle = 0;

      // 悬停与视觉反馈状态
      this._hoverCap = false;
      this._hoverKeyhole = false;
      this._hoverKeyCard = false;
      this._wobbleTimer = 0;
      this._popAnim = 0;
      this._statusMsg = "";
      this._statusTimer = 0;
    }

    onOpen(engine) {
      super.onOpen(engine);
      const state = engine ? engine.state : null;
      const flags = state && state.flags ? state.flags : {};

      this.coverPried = Boolean(flags.lockCoverPried);
      this.unlocked = Boolean(flags.doorUnlocked);
      if (this.unlocked) {
        this.coverPried = true;
        this.keyInserted = true;
        this.turnAngle = Math.PI / 2;
      }
      this._syncHint();
    }

    /** 当前阶段判定 */
    _getStage() {
      if (!this.coverPried) return "pry";
      if (!this.keyInserted) return "insert_key";
      return "turn_key";
    }

    /** 无工具徒手撬盖时的状态感知自然提示 */
    _getNoToolHint(state) {
      if (state && state.day >= 2 && state.flags && state.flags.neighborFed) {
        return "盖子卡得死紧，指甲根本抠不动。去阳台篮子里看看，邻居兴许留了东西。";
      }
      if (state && state.day >= 2) {
        return "盖子卡得死紧，徒手抠不动。去厨房最右边杂物架翻翻，找枚够厚的旧硬币。";
      }
      return "盖子卡得死紧，指甲根本抠不动。得找把一字螺丝刀，或者一枚够厚的硬币。";
    }

    /** 根据当前阶段与背包道具动态更新底部提示 */
    _syncHint() {
      const state = this.engine ? this.engine.state : null;
      const hasScrewdriver = Boolean(state && state.hasItem("screwdriver"));
      const hasCoin = Boolean(state && state.hasItem("coin"));
      const hasKey = Boolean(state && state.hasItem("key"));
      const stage = this._getStage();

      if (stage === "pry") {
        if (hasScrewdriver) {
          this.hint = "使用一字螺丝刀：向上拖动或点击底部应急盖板，一次即可撬开";
        } else if (hasCoin) {
          this.hint =
            "使用厚硬币：向上拖动或点击底部应急盖板（已撬动 " + this.pryCount + " / 3 次）";
        } else {
          this.hint = this._getNoToolHint(state);
        }
      } else if (stage === "insert_key") {
        if (hasKey) {
          this.hint = "已露出机械钥匙孔：点击钥匙孔或将右侧「备用钥匙」拖入锁芯";
        } else {
          this.hint = "黄铜钥匙孔露出来了——还得找备用钥匙。玄关门垫底下翻过了吗？";
        }
      } else {
        this.hint = "按住钥匙柄，围绕锁芯顺时针旋转 90° 带动机械锁舌弹开";
      }
    }

    _setStatus(msg, duration) {
      this._statusMsg = msg || "";
      this._statusTimer = typeof duration === "number" ? duration : 2.8;
    }

    /** 计算锁体、锁舌、应急盖板、钥匙孔与右侧工具栏布局 */
    _getLayout(box) {
      const cx = box.contentX;
      const cy = box.contentY;
      const cw = box.contentW;
      const ch = box.contentH;

      // 左侧门板特写视窗
      const stageRect = {
        x: cx,
        y: cy,
        w: Math.round(cw * 0.62),
        h: ch,
      };

      // 右侧步骤与工具区
      const sideX = stageRect.x + stageRect.w + 18;
      const sideRect = {
        x: sideX,
        y: cy,
        w: cx + cw - sideX,
        h: ch,
      };

      // 智能门锁黑色长条机身（位于门板视窗偏左中，右侧留出锁舌伸缩槽）
      const lockW = 152;
      const lockH = 316;
      const lock = {
        x: Math.round(stageRect.x + stageRect.w * 0.44 - lockW / 2),
        y: Math.round(stageRect.y + (stageRect.h - lockH) / 2),
        w: lockW,
        h: lockH,
      };

      // 底部应急机械锁仓 / 盖板区域
      const capW = 86;
      const capH = 56;
      const cap = {
        x: Math.round(lock.x + (lock.w - capW) / 2),
        y: lock.y + lock.h - capH - 18,
        w: capW,
        h: capH,
      };

      // 钥匙孔中心
      const keyhole = {
        cx: Math.round(cap.x + cap.w / 2),
        cy: Math.round(cap.y + cap.h / 2),
        r: 22,
      };

      // 右侧门边机械锁舌（随 turnAngle 缩回）
      const boltRetract = G.Math.clamp(this.turnAngle / (Math.PI / 2), 0, 1);
      const boltBaseX = lock.x + lock.w + 26;
      const bolt = {
        x: Math.round(boltBaseX - boltRetract * 36),
        y: lock.y + 132,
        w: 62,
        h: 34,
        slotX: boltBaseX + 20,
        retract: boltRetract,
      };

      // 右侧「备用钥匙」可点击/拖拽卡片
      const keyCard = {
        x: sideRect.x + 14,
        y: sideRect.y + 168,
        w: sideRect.w - 28,
        h: 74,
      };

      return { stageRect, sideRect, lock, cap, keyhole, bolt, keyCard };
    }

    update(dt, time) {
      super.update(dt, time);

      if (this._wobbleTimer > 0) {
        this._wobbleTimer = Math.max(0, this._wobbleTimer - dt);
      }
      if (this._popAnim > 0) {
        this._popAnim = Math.max(0, this._popAnim - dt * 2.5);
      }
      if (this._statusTimer > 0) {
        this._statusTimer = Math.max(0, this._statusTimer - dt);
        if (this._statusTimer === 0) this._statusMsg = "";
      }
    }

    onPointerDown(sx, sy) {
      if (super.onPointerDown(sx, sy)) return true;
      if (this.completed || this.unlocked) return true;

      const box = this.getPanelBox();
      const L = this._getLayout(box);
      const stage = this._getStage();
      const state = this.engine ? this.engine.state : null;

      if (stage === "pry") {
        const capHit = {
          x: L.cap.x - 14,
          y: L.cap.y - 14,
          w: L.cap.w + 28,
          h: L.cap.h + 28,
        };
        if (G.UI && G.UI.hitRect(capHit, sx, sy)) {
          this._draggingCap = true;
          this._capDragStartY = sy;
          this._capPullOffset = 0;
          return true;
        }
        return true;
      }

      if (stage === "insert_key") {
        const hasKey = Boolean(state && state.hasItem("key"));
        const distHole = Math.hypot(sx - L.keyhole.cx, sy - L.keyhole.cy);

        // 点击钥匙孔直接尝试插入
        if (distHole <= L.keyhole.r + 22) {
          if (hasKey) {
            this._insertKey();
          } else {
            this._wobbleTimer = 0.25;
            this._setStatus("黄铜钥匙孔露出来了——还得找备用钥匙。玄关门垫底下翻过了吗？", 3.4);
            if (this.engine && this.engine.events) {
              this.engine.events.emit("audio:sfx", { id: "click" });
            }
          }
          return true;
        }

        // 按住右侧「备用钥匙」卡片可拖向钥匙孔，也可轻点直接插入
        if (hasKey && G.UI && G.UI.hitRect(L.keyCard, sx, sy)) {
          this._draggingKey = true;
          this._keyPos.x = sx;
          this._keyPos.y = sy;
          return true;
        }

        return true;
      }

      if (stage === "turn_key") {
        const distHole = Math.hypot(sx - L.keyhole.cx, sy - L.keyhole.cy);
        if (distHole <= 96) {
          this._draggingTurn = true;
          this._lastAngle = Math.atan2(sy - L.keyhole.cy, sx - L.keyhole.cx);
          return true;
        }
      }

      return true;
    }

    onPointerMove(sx, sy) {
      super.onPointerMove(sx, sy);
      if (this.completed || this.unlocked) return;

      const box = this.getPanelBox();
      const L = this._getLayout(box);
      const stage = this._getStage();

      this._hoverCap = Boolean(stage === "pry" && G.UI && G.UI.hitRect(L.cap, sx, sy));
      this._hoverKeyhole = Boolean(
        stage !== "pry" && Math.hypot(sx - L.keyhole.cx, sy - L.keyhole.cy) <= L.keyhole.r + 22
      );
      this._hoverKeyCard = Boolean(
        stage === "insert_key" && G.UI && G.UI.hitRect(L.keyCard, sx, sy)
      );

      // 阶段 1：向上拖拽撬盖
      if (this._draggingCap && stage === "pry") {
        const dy = sy - this._capDragStartY;
        this._capPullOffset = G.Math.clamp(dy, -26, 4);
        if (dy <= -20) {
          this._draggingCap = false;
          this._capPullOffset = 0;
          this._attemptPry();
        }
        return;
      }

      // 阶段 2：拖拽备用钥匙到钥匙孔
      if (this._draggingKey && stage === "insert_key") {
        this._keyPos.x = sx;
        this._keyPos.y = sy;
        return;
      }

      // 阶段 3：围绕锁芯顺时针旋转 90°（Math.atan2 连续角差，兼容 ±PI 跨界）
      if (this._draggingTurn && stage === "turn_key") {
        const dx = sx - L.keyhole.cx;
        const dy = sy - L.keyhole.cy;
        // 避免手指/鼠标过于贴近圆心导致角度抖动
        if (Math.hypot(dx, dy) < 10) return;

        const ang = Math.atan2(dy, dx);
        let delta = ang - this._lastAngle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        this._lastAngle = ang;

        // 屏幕坐标系 y 向下，顺时针为正 delta
        this.turnAngle = G.Math.clamp(this.turnAngle + delta, 0, Math.PI / 2);

        if (this.turnAngle >= Math.PI / 2 - 0.03) {
          this.turnAngle = Math.PI / 2;
          this._draggingTurn = false;
          this._finishUnlock();
        }
      }
    }

    onPointerUp(sx, sy, _e, wasDrag) {
      const box = this.getPanelBox();
      const L = this._getLayout(box);

      if (this._draggingCap) {
        this._draggingCap = false;
        this._capPullOffset = 0;
        // 坚定点击应急盖同样触发一次撬动尝试（兼容触控板与鼠标轻点）
        if (!wasDrag) {
          this._attemptPry();
        }
      }

      if (this._draggingKey) {
        this._draggingKey = false;
        const distHole = Math.hypot(sx - L.keyhole.cx, sy - L.keyhole.cy);
        if (!wasDrag || distHole <= L.keyhole.r + 42) {
          this._insertKey();
        }
      }

      if (this._draggingTurn) {
        this._draggingTurn = false;
      }
    }

    /** 执行一次撬盖动作 */
    _attemptPry() {
      if (this.coverPried || this.completed) return;
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      const hasScrewdriver = Boolean(state && state.hasItem("screwdriver"));
      const hasCoin = Boolean(state && state.hasItem("coin"));

      if (hasScrewdriver) {
        // 螺丝刀：1 次干脆弹开
        this.coverPried = true;
        this._popAnim = 1;
        if (state && state.flags) {
          state.flags.lockCoverPried = true;
        }
        if (events) {
          events.emit("audio:sfx", { id: "click" });
          events.emit("thought:show", {
            text: "老人留的一字批头稳稳咬进暗缝，手腕轻轻一别，塑料盖啪地弹了下来。",
            duration: 3.6,
          });
        }
        this._setStatus("塑料盖脆生生弹开，露出底下的黄铜机械钥匙孔。", 2.8);
        this._syncHint();
        return;
      }

      if (hasCoin) {
        // Plan B 硬币：需撬动 3 次，前两次伴随轻微晃动与阻力反馈
        this.pryCount += 1;
        this._wobbleTimer = 0.35;
        if (events) {
          events.emit("audio:sfx", { id: "click" });
        }

        if (this.pryCount < 3) {
          this._setStatus("硬币边缘打滑，卡在缝里咯吱作响，再加把劲撬……（" + this.pryCount + " / 3）", 2.8);
          this._syncHint();
          return;
        }

        this.coverPried = true;
        this._popAnim = 1;
        if (state && state.flags) {
          state.flags.lockCoverPried = true;
        }
        if (events) {
          events.emit("thought:show", {
            text: "硬币边滑了两下，抵着缝隙硬别，塑料盖总算咯嘣一声崩了下来，指肚都勒红了。",
            duration: 3.8,
          });
        }
        this._setStatus("应急盖终于撬下来了，底下藏着个黄铜机械钥匙孔。", 2.8);
        this._syncHint();
        return;
      }

      // 无工具：徒手抠不开
      this._wobbleTimer = 0.28;
      if (events) {
        events.emit("audio:sfx", { id: "click" });
      }
      this._setStatus(this._getNoToolHint(state), 3.6);
      this._syncHint();
    }

    /** 插入备用钥匙 */
    _insertKey() {
      if (this.keyInserted || !this.coverPried || this.completed) return;
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;

      if (!state || !state.hasItem("key")) {
        this._setStatus("黄铜钥匙孔露出来了——还得找备用钥匙。玄关门垫底下翻过了吗？", 3.4);
        return;
      }

      this.keyInserted = true;
      if (events) {
        events.emit("audio:sfx", { id: "click" });
      }
      this._setStatus("黄铜钥匙严丝合缝推进锁芯。顺时针拧转 90°。", 2.8);
      this._syncHint();
    }

    /** 顺时针旋转满 90° 后完成开锁 */
    _finishUnlock() {
      if (this.unlocked || this.completed) return;
      this.unlocked = true;

      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;

      if (state && state.flags) {
        state.flags.doorUnlocked = true;
      }
      if (events) {
        events.emit("audio:sfx", { id: "lock_turn" });
        events.emit("thought:show", {
          text: "咔哒一声沉响，厚重的机械锁舌彻底缩回门框。",
          duration: 3.6,
        });
      }

      this._setStatus("咔哒一声沉响，厚重的机械锁舌彻底缩回门框。", 2.5);
      this.complete(1.0, { unlocked: true });
    }

    // ==================== 渲染：锁体特写 + 锁舌 + 钥匙旋转 ====================

    renderContent(ctx, box, time) {
      const P = G.CONFIG.PAL;
      const C = G.CONFIG.UI_C;
      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const L = this._getLayout(box);
      const stage = this._getStage();
      const state = this.engine ? this.engine.state : null;
      const hasScrewdriver = Boolean(state && state.hasItem("screwdriver"));
      const hasCoin = Boolean(state && state.hasItem("coin"));
      const hasKey = Boolean(state && state.hasItem("key"));

      // 1. 左侧门板特写背景
      ctx.fillStyle = P.brown1;
      G.UI.roundRect(ctx, L.stageRect.x, L.stageRect.y, L.stageRect.w, L.stageRect.h, 6);
      ctx.fill();
      ctx.strokeStyle = C.lineDim;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 钢木防盗门竖向装饰线与门框边界
      const jambX = L.lock.x + L.lock.w + 48;
      ctx.fillStyle = P.brown0;
      ctx.fillRect(jambX, L.stageRect.y + 2, L.stageRect.x + L.stageRect.w - jambX - 2, L.stageRect.h - 4);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(jambX, L.stageRect.y + 2);
      ctx.lineTo(jambX, L.stageRect.y + L.stageRect.h - 2);
      ctx.stroke();

      // 门框锁舌插孔凹槽
      ctx.fillStyle = P.void;
      G.UI.roundRect(ctx, jambX + 8, L.bolt.y - 6, 48, L.bolt.h + 12, 4);
      ctx.fill();
      ctx.strokeStyle = P.teal3;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 2. 机械锁舌（随 turnAngle 顺时针旋转平滑缩回）
      ctx.save();
      ctx.fillStyle = this.unlocked ? P.amber0 : P.teal5;
      G.UI.roundRect(ctx, L.bolt.x, L.bolt.y, L.bolt.w, L.bolt.h, 4);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 240, 207, 0.28)";
      ctx.fillRect(L.bolt.x + 4, L.bolt.y + 4, L.bolt.w - 8, 7);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 2;
      G.UI.roundRect(ctx, L.bolt.x, L.bolt.y, L.bolt.w, L.bolt.h, 4);
      ctx.stroke();

      ctx.font = (isEn ? "500 11.5px " : "500 12px ") + G.UI.FONT_SANS;
      ctx.fillStyle = this.unlocked ? P.amber0 : C.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(
        t(this.unlocked ? "锁舌已缩回" : "机械锁舌"),
        jambX + 32,
        L.bolt.y - 12
      );
      ctx.restore();

      // 3. 超大号熄屏智能门锁主体
      const lk = L.lock;
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      G.UI.roundRect(ctx, lk.x + 6, lk.y + 8, lk.w, lk.h, 12);
      ctx.fill();

      ctx.fillStyle = P.teal0;
      G.UI.roundRect(ctx, lk.x, lk.y, lk.w, lk.h, 12);
      ctx.fill();
      ctx.strokeStyle = P.teal3;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 上半部熄屏触控密码区
      const padX = lk.x + 16;
      const padY = lk.y + 18;
      const padW = lk.w - 32;
      const padH = 122;
      ctx.fillStyle = P.night0;
      G.UI.roundRect(ctx, padX, padY, padW, padH, 6);
      ctx.fill();
      ctx.strokeStyle = P.night2;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 顶部暗红死机灯 + 断电标识
      ctx.beginPath();
      ctx.arc(padX + padW - 14, padY + 14, 4, 0, Math.PI * 2);
      ctx.fillStyle = P.red1;
      ctx.fill();
      ctx.font = "500 11px " + G.UI.FONT_SANS;
      ctx.fillStyle = P.night3;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("NO POWER", padX + 10, padY + 14);

      // 熄灭的 3x4 触控数字点阵
      ctx.font = "500 13px " + G.UI.FONT_SANS;
      ctx.fillStyle = "rgba(82, 113, 140, 0.35)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
      for (let i = 0; i < keys.length; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        ctx.fillText(keys[i], padX + 26 + col * 34, padY + 38 + row * 22);
      }

      // 中部金属门把手底座与横向握把
      ctx.fillStyle = P.teal2;
      ctx.beginPath();
      ctx.arc(lk.x + lk.w / 2, lk.y + 178, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = P.teal4;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = P.teal5;
      G.UI.roundRect(ctx, lk.x - 18, lk.y + 168, lk.w * 0.68, 20, 8);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 240, 207, 0.22)";
      ctx.fillRect(lk.x - 10, lk.y + 171, lk.w * 0.56, 5);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 1.5;
      G.UI.roundRect(ctx, lk.x - 18, lk.y + 168, lk.w * 0.68, 20, 8);
      ctx.stroke();

      // 4. 底部应急机械锁仓（盖板 / 钥匙孔 / 旋转钥匙）
      const wobbleX =
        this._wobbleTimer > 0 ? Math.round(Math.sin(this._wobbleTimer * 52) * 4) : 0;

      // 凹槽底色
      ctx.fillStyle = P.void;
      G.UI.roundRect(ctx, L.cap.x - 2, L.cap.y - 2, L.cap.w + 4, L.cap.h + 4, 6);
      ctx.fill();
      ctx.strokeStyle = P.teal3;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (!this.coverPried) {
        // 阶段 1：可撬开的应急盖板
        const cyOff = Math.round(this._capPullOffset);
        const capX = L.cap.x + wobbleX;
        const capY = L.cap.y + cyOff;

        ctx.fillStyle = this._hoverCap || this._draggingCap ? P.teal3 : P.teal2;
        G.UI.roundRect(ctx, capX, capY, L.cap.w, L.cap.h, 5);
        ctx.fill();
        ctx.strokeStyle =
          this._hoverCap || this._draggingCap
            ? P.amber0
            : hasScrewdriver || hasCoin
            ? P.orange1
            : P.teal4;
        ctx.lineWidth = this._hoverCap || this._draggingCap ? 2.5 : 1.5;
        ctx.stroke();

        // 底部撬动缝隙高光
        ctx.fillStyle = P.void;
        ctx.fillRect(capX + 18, capY + L.cap.h - 7, L.cap.w - 36, 4);
        ctx.fillStyle = hasScrewdriver || hasCoin ? P.amber0 : P.teal4;
        ctx.fillRect(capX + 22, capY + L.cap.h - 8, L.cap.w - 44, 1);

        ctx.font = (isEn ? "500 10.5px " : "500 12px ") + G.UI.FONT_SANS;
        ctx.fillStyle = P.cream0;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(t("应急锁盖"), capX + L.cap.w / 2, capY + 20);

        const pulse = 0.55 + 0.45 * Math.sin(time * 4.5);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.font = (isEn ? "600 10.5px " : "600 13px ") + G.UI.FONT_SANS;
        ctx.fillStyle = hasScrewdriver || hasCoin ? P.amber0 : C.muted;
        ctx.fillText(
          t(hasScrewdriver || hasCoin ? "↑ 向上撬开" : "需要撬具"),
          capX + L.cap.w / 2,
          capY + 38
        );
        ctx.restore();
      } else {
        // 阶段 2 & 3：裸露的黄铜机械锁芯
        const kh = L.keyhole;

        // 锁芯黄铜外环
        ctx.beginPath();
        ctx.arc(kh.cx, kh.cy, kh.r, 0, Math.PI * 2);
        ctx.fillStyle = P.wood1;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle =
          (stage === "insert_key" && hasKey) || this._hoverKeyhole ? P.amber0 : P.tan0;
        ctx.stroke();

        // 内圆金属盘
        ctx.beginPath();
        ctx.arc(kh.cx, kh.cy, kh.r - 6, 0, Math.PI * 2);
        ctx.fillStyle = P.tan0;
        ctx.fill();

        // 钥匙孔竖槽（随 turnAngle 同步旋转）
        ctx.save();
        ctx.translate(kh.cx, kh.cy);
        ctx.rotate(this.turnAngle);
        ctx.fillStyle = P.void;
        ctx.fillRect(-3, -10, 6, 20);
        ctx.beginPath();
        ctx.arc(0, -6, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (!this.keyInserted) {
          // 阶段 2 脉动提示环
          if (hasKey) {
            const pulse = 0.55 + 0.45 * Math.sin(time * 5);
            ctx.save();
            ctx.globalAlpha = pulse;
            ctx.beginPath();
            ctx.arc(kh.cx, kh.cy, kh.r + 6, 0, Math.PI * 2);
            ctx.strokeStyle = P.amber0;
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.stroke();
            ctx.restore();
          }
        } else {
          // 阶段 3：已插入的黄铜钥匙柄 + 顺时针旋转弧形指引
          const arcR = 46;
          // 顺时针引导弧（从 -90° 顶部 到 0° 右侧）
          ctx.save();
          ctx.beginPath();
          ctx.arc(kh.cx, kh.cy, arcR, -Math.PI / 2, 0);
          ctx.strokeStyle = "rgba(240, 211, 160, 0.25)";
          ctx.lineWidth = 5;
          ctx.stroke();

          // 已旋转进度弧
          if (this.turnAngle > 0.02) {
            ctx.beginPath();
            ctx.arc(kh.cx, kh.cy, arcR, -Math.PI / 2, -Math.PI / 2 + this.turnAngle);
            ctx.strokeStyle = P.amber0;
            ctx.lineWidth = 5;
            ctx.stroke();
          }

          // 旋转方向箭头
          if (!this.unlocked) {
            ctx.fillStyle = P.amber0;
            ctx.beginPath();
            ctx.moveTo(kh.cx + arcR, kh.cy + 6);
            ctx.lineTo(kh.cx + arcR - 6, kh.cy - 4);
            ctx.lineTo(kh.cx + arcR + 6, kh.cy - 4);
            ctx.closePath();
            ctx.fill();
          }

          // 绘制插入锁芯的黄铜钥匙握柄（垂直朝上为 0°，顺时针转至水平朝右 90°）
          ctx.translate(kh.cx, kh.cy);
          ctx.rotate(this.turnAngle);

          // 钥匙颈部
          ctx.fillStyle = P.amber0;
          ctx.fillRect(-5, -24, 10, 28);
          ctx.strokeStyle = P.ink;
          ctx.lineWidth = 2;
          ctx.strokeRect(-5, -24, 10, 28);

          // 钥匙圆形大握柄
          ctx.beginPath();
          ctx.arc(0, -34, 16, 0, Math.PI * 2);
          ctx.fillStyle = this._draggingTurn ? P.cream1 : P.amber0;
          ctx.fill();
          ctx.strokeStyle = P.ink;
          ctx.lineWidth = 2;
          ctx.stroke();

          // 握柄镂空挂孔
          ctx.beginPath();
          ctx.arc(0, -38, 5, 0, Math.PI * 2);
          ctx.fillStyle = P.brown1;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5. 右侧步骤与工具状态栏
      const sr = L.sideRect;
      ctx.fillStyle = "rgba(14, 21, 23, 0.65)";
      G.UI.roundRect(ctx, sr.x, sr.y, sr.w, sr.h, 6);
      ctx.fill();
      ctx.strokeStyle = C.lineDim;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = "600 15px " + G.UI.FONT_SERIF;
      ctx.fillStyle = C.textBright;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(t("应急开锁步骤"), sr.x + 14, sr.y + 14);

      const drawStep = (idx, title, desc, done, active) => {
        const sy = sr.y + 48 + idx * 102;
        const sw = sr.w - 28;
        const sh = 86;
        ctx.fillStyle = done
          ? "rgba(95, 143, 134, 0.22)"
          : active
          ? "rgba(240, 173, 90, 0.14)"
          : "rgba(255, 255, 255, 0.03)";
        G.UI.roundRect(ctx, sr.x + 14, sy, sw, sh, 5);
        ctx.fill();
        ctx.strokeStyle = done ? P.teal5 : active ? P.amber0 : C.lineDim;
        ctx.lineWidth = active ? 2 : 1;
        ctx.stroke();

        ctx.font = (isEn ? "600 13.5px " : "600 14px ") + G.UI.FONT_SERIF;
        ctx.fillStyle = done ? P.teal6 : active ? P.amber0 : C.muted;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText((done ? "✓ " : idx + 1 + ". ") + t(title), sr.x + 24, sy + 12);

        ctx.font = (isEn ? "400 12px " : "400 13px ") + G.UI.FONT_SANS;
        ctx.fillStyle = done ? P.cream0 : active ? C.text : C.dim;
        const lines = G.UI.wrapText(ctx, t(desc), sw - 20);
        const lineH = isEn ? 17 : 20;
        const maxLines = isEn ? 3 : 2;
        for (let i = 0; i < Math.min(maxLines, lines.length); i++) {
          ctx.fillText(lines[i], sr.x + 24, sy + 35 + i * lineH);
        }
      };

      const step1Desc = this.coverPried
        ? "已撬开应急锁盖"
        : hasScrewdriver
        ? "持有「一字螺丝刀」：1 次即可撬开"
        : hasCoin
        ? "持有「厚硬币」：需用力撬 3 次（" + this.pryCount + "/3）"
        : "缺少工具（螺丝刀或厚硬币）";

      const step2Desc = this.keyInserted
        ? "已插入「备用钥匙」"
        : hasKey
        ? "持有「备用钥匙」：点击或拖入锁芯"
        : "缺少「备用钥匙」（检查门垫下）";

      const deg = Math.round((this.turnAngle / (Math.PI / 2)) * 90);
      const step3Desc = this.unlocked
        ? "锁舌已完全弹开（90°）"
        : this.keyInserted
        ? "顺时针拧转进度：" + deg + "° / 90°"
        : "插入钥匙后顺时针旋转 90°";

      drawStep(0, "撬开应急锁盖", step1Desc, this.coverPried, stage === "pry");
      drawStep(1, "插入备用钥匙", step2Desc, this.keyInserted, stage === "insert_key");
      drawStep(2, "顺时针拧转 90°", step3Desc, this.unlocked, stage === "turn_key");

      // 阶段 2 高亮可交互「备用钥匙」卡片边框
      if (stage === "insert_key" && hasKey) {
        const kc = L.keyCard;
        ctx.save();
        ctx.strokeStyle = this._hoverKeyCard ? P.cream1 : P.amber0;
        ctx.lineWidth = this._hoverKeyCard ? 2.5 : 1.5;
        ctx.setLineDash([4, 3]);
        G.UI.roundRect(ctx, kc.x, kc.y - 18, kc.w, kc.h + 12, 5);
        ctx.stroke();
        ctx.restore();
      }

      // 拖拽中的黄铜备用钥匙浮层
      if (this._draggingKey) {
        ctx.save();
        ctx.translate(this._keyPos.x, this._keyPos.y);
        ctx.fillStyle = P.amber0;
        ctx.strokeStyle = P.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-14, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(-4, -3, 28, 6);
        ctx.strokeRect(-4, -3, 28, 6);
        ctx.fillRect(14, 3, 4, 6);
        ctx.fillRect(20, 3, 4, 6);
        ctx.restore();
      }

      // 6. 底部即时状态反馈条（位于视窗内下沿，英文长句自动折行扩高避免裁切）
      if (this._statusMsg) {
        const statusStr = t(this._statusMsg);
        const msgW = L.stageRect.w - 24;
        const msgX = L.stageRect.x + 12;
        ctx.font = (isEn ? "400 12px " : "400 13px ") + G.UI.FONT_SERIF;
        const msgLines = G.UI.wrapText(ctx, statusStr, msgW - 20);
        const lineH = isEn ? 16 : 18;
        const msgH = Math.max(30, msgLines.length * lineH + 12);
        const msgY = L.stageRect.y + L.stageRect.h - msgH - 10;

        ctx.fillStyle = "rgba(11, 10, 12, 0.86)";
        G.UI.roundRect(ctx, msgX, msgY, msgW, msgH, 4);
        ctx.fill();
        ctx.strokeStyle = C.lineDim;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = P.cream0;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const firstY = msgY + (msgH - (msgLines.length - 1) * lineH) / 2;
        for (let i = 0; i < msgLines.length; i++) {
          ctx.fillText(msgLines[i], msgX + msgW / 2, firstY + i * lineH);
        }
      }
    }
  }

  G.SmartLockModal = SmartLockModal;
})(window.G = window.G || {});
