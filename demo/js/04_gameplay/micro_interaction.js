/* ============================================================
   04_gameplay/micro_interaction.js
   Layer 2 特写微交互弹窗抽象基类（兼容 Engine.pushModal）
   提供统一暗色遮罩、居中暖木工作台框、标题/提示、关闭按钮
   与平滑完成延迟机制
   ============================================================ */
(function (G) {
  "use strict";

  class MicroInteraction {
    /**
     * @param {string} title 弹窗标题
     * @param {string} hint 顶部/底部操作指引
     * @param {Function} [onComplete] 完成后的回调
     * @param {Object} [opts] { width, height, closable, completeText }
     */
    constructor(title, hint, onComplete, opts) {
      const o = opts || {};
      this.title = title || "";
      this.hint = hint || "";
      this.onComplete = typeof onComplete === "function" ? onComplete : null;
      this.closable = o.closable !== undefined ? o.closable : true;
      this.panelW = o.width || 720;
      this.panelH = o.height || 480;
      this.completeText = o.completeText || "完成";

      this.engine = null;
      this.completed = false;
      this._completeTimer = -1;
      this._completePayload = null;
      this._openAnim = 0;
      this._closeHover = false;
    }

    /** 计算 1440x810 屏幕空间中的居中工作台布局矩形 */
    getPanelBox() {
      const W = G.CONFIG.SCREEN_W;
      const H = G.CONFIG.SCREEN_H;
      const w = this.panelW;
      const h = this.panelH;
      const x = Math.round((W - w) / 2);
      const y = Math.round((H - h) / 2);
      const headerH = 66;
      const footerH = 44;

      return {
        x: x,
        y: y,
        w: w,
        h: h,
        contentX: x + 28,
        contentY: y + headerH + 10,
        contentW: w - 56,
        contentH: h - headerH - footerH - 20,
        closeBtn: {
          x: x + w - 52,
          y: y + 16,
          w: 36,
          h: 36,
        },
      };
    }

    /** 弹窗压栈时回调 */
    onOpen(engine) {
      if (engine) this.engine = engine;
      this._openAnim = 0;
    }

    /** 弹窗出栈时回调 */
    onClose() {}

    /**
     * 标记微交互完成，并等待短暂停顿展示成功反馈后自动弹出窗口
     * @param {number} [delaySec=0.65]
     * @param {*} [payload] 传递给 onComplete 的结果参数
     */
    complete(delaySec, payload) {
      if (this.completed) return;
      this.completed = true;
      this._completePayload = payload;
      this._completeTimer = typeof delaySec === "number" ? Math.max(0, delaySec) : 0.65;
      if (this.engine && this.engine.events) {
        this.engine.events.emit("audio:sfx", { id: "click" });
      }
    }

    /** 每帧更新（子类覆写时请调用 super.update(dt, time)） */
    update(dt, _time) {
      if (this._openAnim < 1) {
        this._openAnim = Math.min(1, this._openAnim + dt * 6.5);
      }

      if (this._completeTimer >= 0) {
        this._completeTimer -= dt;
        if (this._completeTimer <= 0) {
          this._completeTimer = -1;
          const cb = this.onComplete;
          const payload = this._completePayload;
          if (this.engine) {
            this.engine.popModal();
          }
          if (cb) {
            cb(payload);
          }
        }
      }
    }

    /**
     * 处理屏幕空间按下事件（返回 true 表示已被关闭按钮或外框消费）
     * 子类覆写时建议先执行：if (super.onPointerDown(sx, sy)) return true;
     */
    onPointerDown(sx, sy) {
      const box = this.getPanelBox();
      if (this.closable && !this.completed) {
        if (G.UI && G.UI.hitRect(box.closeBtn, sx, sy)) {
          if (this.engine) this.engine.popModal();
          return true;
        }
        // 点击面板外暗色区域关闭
        if (!G.UI || !G.UI.hitRect(box, sx, sy)) {
          if (this.engine) this.engine.popModal();
          return true;
        }
      }
      return false;
    }

    /** 处理屏幕空间移动事件 */
    onPointerMove(sx, sy) {
      const box = this.getPanelBox();
      this._closeHover = Boolean(
        this.closable && G.UI && G.UI.hitRect(box.closeBtn, sx, sy)
      );
    }

    /** 处理屏幕空间松开事件 */
    onPointerUp(_sx, _sy, _e, _wasDrag) {}

    /** 子类覆写：在工作台内容区 box 内绘制专属特写画面 */
    renderContent(_ctx, _box, _time) {}

    /** 完整渲染：暗色遮罩 + 暖木工作台框架 + 标题/提示 + 内容区 */
    render(ctx, time) {
      const W = G.CONFIG.SCREEN_W;
      const H = G.CONFIG.SCREEN_H;
      const C = G.CONFIG.UI_C;
      const box = this.getPanelBox();

      ctx.save();

      // 1. 半透明暗色背景遮罩
      ctx.fillStyle = "rgba(11, 10, 12, " + (0.72 * this._openAnim).toFixed(3) + ")";
      ctx.fillRect(0, 0, W, H);

      ctx.globalAlpha = this._openAnim;

      // 2. 居中暖木工作台面板
      if (G.UI) {
        G.UI.drawPanel(ctx, box.x, box.y, box.w, box.h, {
          bg: C.panelPaper,
          border: C.line,
          accent: true,
        });
      } else {
        ctx.fillStyle = C.panelPaper;
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }

      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());

      // 3. 顶部标题栏与分割线（实时按当前语言渲染并自适应防溢出）
      const titleStr = t(this.title);
      let titleSize = isEn ? 22 : 24;
      const maxTitleW = box.w - 96;
      ctx.font = "600 " + titleSize + 'px "Noto Serif SC", "Songti SC", serif';
      while (titleSize > 16 && ctx.measureText(titleStr).width > maxTitleW) {
        titleSize -= 1;
        ctx.font = "600 " + titleSize + 'px "Noto Serif SC", "Songti SC", serif';
      }
      ctx.fillStyle = C.textBright;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(titleStr, box.x + 28, box.y + 34);

      ctx.strokeStyle = C.lineDim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x + 24, box.y + 64);
      ctx.lineTo(box.x + box.w - 24, box.y + 64);
      ctx.stroke();

      // 4. 右上角关闭按钮 [×]
      if (this.closable) {
        const cb = box.closeBtn;
        ctx.fillStyle = this._closeHover ? "rgba(240, 173, 90, 0.18)" : "rgba(255, 255, 255, 0.04)";
        ctx.fillRect(cb.x, cb.y, cb.w, cb.h);
        ctx.strokeStyle = this._closeHover ? C.lineBright : C.lineDim;
        ctx.strokeRect(cb.x + 0.5, cb.y + 0.5, cb.w - 1, cb.h - 1);

        ctx.font = '400 22px "Noto Sans SC", sans-serif';
        ctx.fillStyle = this._closeHover ? C.textBright : C.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("×", cb.x + cb.w / 2, cb.y + cb.h / 2 + 1);
      }

      // 5. 子类专属特写内容区
      ctx.save();
      this.renderContent(ctx, box, time);
      ctx.restore();

      // 6. 底部提示语或完成反馈（英文长提示自动微调字号避免裁切）
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const maxFooterW = box.w - 44;
      if (this.completed) {
        const doneStr = "✓ " + t(this.completeText);
        let doneSize = isEn ? 17 : 18;
        ctx.font = "600 " + doneSize + 'px "Noto Serif SC", "Songti SC", serif';
        while (doneSize > 13 && ctx.measureText(doneStr).width > maxFooterW) {
          doneSize -= 0.5;
          ctx.font = "600 " + doneSize + 'px "Noto Serif SC", "Songti SC", serif';
        }
        ctx.fillStyle = C.amber;
        ctx.fillText(doneStr, box.x + box.w / 2, box.y + box.h - 24);
      } else if (this.hint) {
        const hintStr = t(this.hint);
        let hintSize = isEn ? 15 : 16;
        ctx.font = "400 " + hintSize + 'px "Noto Serif SC", "Songti SC", serif';
        while (hintSize > 12 && ctx.measureText(hintStr).width > maxFooterW) {
          hintSize -= 0.5;
          ctx.font = "400 " + hintSize + 'px "Noto Serif SC", "Songti SC", serif';
        }
        ctx.fillStyle = C.muted;
        ctx.fillText(hintStr, box.x + box.w / 2, box.y + box.h - 24);
      }

      ctx.restore();
    }
  }

  G.MicroInteraction = MicroInteraction;
})(window.G = window.G || {});
