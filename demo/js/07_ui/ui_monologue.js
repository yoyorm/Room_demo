/* ============================================================
   07_ui/ui_monologue.js
   通道 B 视觉层：极乐迪斯科式右侧竖向文学独白栏
   - 宽 380px，从 1440x810 屏幕右侧平滑滑入，保留左侧 73% 像素画面与光影
   - 展示物件标题、4 色内心声部标签、累积独白段落与推进提示
   ============================================================ */
(function (G) {
  "use strict";

  class MonologueUI {
    /**
     * @param {G.MonologueSystem} system
     */
    constructor(system) {
      this.system = system;
      this.panelWidth = 380;
      this._scrollY = 0;
      this._lastLoreId = null;
      this._lastBeats = null;
      this._lastTime = null;
    }

    /** Pass 6 绘制右侧文学独白栏 */
    render(ctx, time) {
      const sys = this.system;
      if (!sys || sys.slideProgress <= 0.005) {
        this._lastTime = null;
        return;
      }

      const W = G.CONFIG.SCREEN_W;
      const H = G.CONFIG.SCREEN_H;
      const C = G.CONFIG.UI_C;
      const pw = this.panelWidth;
      const slide = sys.slideProgress;

      // 切换新条目或回到首段时重置滚动偏移
      if (
        sys.loreId !== this._lastLoreId ||
        sys.beats !== this._lastBeats ||
        sys.beatIndex === 0
      ) {
        this._scrollY = 0;
        this._lastLoreId = sys.loreId;
        this._lastBeats = sys.beats;
      }

      let dt = 1 / 60;
      if (typeof time === "number" && this._lastTime !== null) {
        dt = G.Math.clamp(time - this._lastTime, 0, 0.05);
      }
      this._lastTime = typeof time === "number" ? time : null;

      // 从右侧平滑滑入
      const x = Math.round(W - pw * slide);
      const padX = 28;
      const textMaxW = pw - padX * 2;

      ctx.save();

      // 1. 左侧柔和过渡阴影（把画面自然压暗，避免突兀切边）
      const shadowGrad = ctx.createLinearGradient(x - 64, 0, x, 0);
      shadowGrad.addColorStop(0, "rgba(11, 10, 12, 0)");
      shadowGrad.addColorStop(1, "rgba(11, 10, 12, " + (0.58 * slide).toFixed(3) + ")");
      ctx.fillStyle = shadowGrad;
      ctx.fillRect(x - 64, 0, 64, H);

      // 2. 主竖栏纸质深暗底板
      ctx.fillStyle = C.panelPaper;
      ctx.fillRect(x, 0, pw, H);

      // 左侧双层金线装帧边
      ctx.fillStyle = C.line;
      ctx.fillRect(x, 0, 2, H);
      ctx.fillStyle = C.lineDim;
      ctx.fillRect(x + 7, 18, 1, H - 36);

      // 3. 顶部物件标题区
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      ctx.textAlign = "left";
      ctx.textBaseline = "top";

      ctx.font = "500 12px " + G.UI.FONT_SANS;
      ctx.fillStyle = C.muted;
      ctx.fillText(
        isEn ? "INSPECTION  ·  FIELD NOTES" : "观察记录  ·  INSPECTION",
        x + padX,
        34
      );

      const displayTitle = sys.title || (isEn ? "Inspection" : "观察");
      if (isEn) {
        let titleSize = 24;
        ctx.font = "600 " + titleSize + "px " + G.UI.FONT_SERIF;
        while (titleSize > 18 && ctx.measureText(displayTitle).width > textMaxW) {
          titleSize -= 1;
          ctx.font = "600 " + titleSize + "px " + G.UI.FONT_SERIF;
        }
        ctx.fillStyle = C.textBright;
        ctx.fillText(displayTitle, x + padX, 60);
      } else {
        ctx.font = "600 28px " + G.UI.FONT_SERIF;
        ctx.fillStyle = C.textBright;
        ctx.fillText(displayTitle, x + padX, 58);
      }

      // 标题下细金分割线
      ctx.strokeStyle = C.lineDim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + padX, 104);
      ctx.lineTo(x + pw - padX, 104);
      ctx.stroke();

      // 4. 测量已展开段落总高，并在裁剪视口内平滑自动滚动（0 .. beatIndex）
      const topY = 118;
      const bottomY = H - 86;
      const viewH = bottomY - topY;
      const total = sys.beats.length;
      const shownCount = Math.min(total, sys.beatIndex + 1);

      const bodyFontSize = isEn ? 17.5 : 19;
      const lineH = isEn ? 27 : 31;
      const bodyFont = "400 " + bodyFontSize + "px " + G.UI.FONT_SERIF;

      const layouts = [];
      let totalH = 10; // 顶部初始留白（首段自然起于 y = 128）
      ctx.font = bodyFont;
      for (let i = 0; i < shownCount; i++) {
        const beat = sys.beats[i];
        const lines = G.UI.wrapText(ctx, beat.text, textMaxW);
        const blockH = 34 + lines.length * lineH + 20;
        layouts.push({
          beat: beat,
          lines: lines,
          yOffset: totalH,
          blockH: blockH,
        });
        totalH += blockH;
      }

      const targetScroll = Math.max(0, totalH - viewH);
      const lerpT = 1 - Math.exp(-10 * dt);
      this._scrollY = G.Math.lerp(this._scrollY, targetScroll, lerpT);
      if (Math.abs(this._scrollY - targetScroll) < 0.5) {
        this._scrollY = targetScroll;
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, topY, pw, viewH);
      ctx.clip();

      for (let i = 0; i < layouts.length; i++) {
        const item = layouts[i];
        const beat = item.beat;
        const lines = item.lines;
        const isLatest = i === shownCount - 1;
        const voiceKey =
          beat.voice && G.CONFIG.VOICES[beat.voice] ? beat.voice : "寂静";
        const voiceCfg = G.CONFIG.VOICES[voiceKey];
        const voiceLabel = G.I18N ? G.I18N.voiceLabel(voiceKey) : voiceCfg.label;

        let cursorY = Math.round(topY + item.yOffset - this._scrollY);
        if (cursorY + item.blockH < topY - 12 || cursorY > bottomY + 12) {
          continue;
        }

        // 声部色标胶囊 [ 寂静 ] / [ STILLNESS ]
        ctx.save();
        ctx.globalAlpha = isLatest ? 1.0 : 0.65;
        const tagText = "[ " + voiceLabel + " ]";
        ctx.font = "600 14px " + G.UI.FONT_SANS;
        const tagW = ctx.measureText(tagText).width + 16;

        ctx.fillStyle = voiceCfg.bg;
        G.UI.roundRect(ctx, x + padX, cursorY, tagW, 24, 3);
        ctx.fill();
        ctx.strokeStyle = voiceCfg.border;
        ctx.lineWidth = 1;
        G.UI.roundRect(ctx, x + padX + 0.5, cursorY + 0.5, tagW - 1, 23, 3);
        ctx.stroke();

        ctx.fillStyle = voiceCfg.color;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(tagText, x + padX + 8, cursorY + 12);

        cursorY += 34;

        // 正文排版（中文 19px/31px，英文 17.5px/27px）
        ctx.font = bodyFont;
        ctx.fillStyle = isLatest ? C.textBright : C.muted;
        ctx.textBaseline = "top";
        for (let l = 0; l < lines.length; l++) {
          if (cursorY + lineH >= topY && cursorY <= bottomY) {
            ctx.fillText(lines[l], x + padX, cursorY);
          }
          cursorY += lineH;
        }
        ctx.restore();
      }

      // 滚动后在视口顶部叠加 24px 纸色渐变，让卷出旧段落柔和淡出
      if (this._scrollY > 4) {
        const fadeAlpha = G.Math.clamp((this._scrollY - 4) / 20, 0, 1);
        const fadeGrad = ctx.createLinearGradient(0, topY, 0, topY + 24);
        fadeGrad.addColorStop(0, "rgba(22, 16, 14, " + (0.98 * fadeAlpha).toFixed(3) + ")");
        fadeGrad.addColorStop(1, "rgba(22, 16, 14, 0)");
        ctx.fillStyle = fadeGrad;
        ctx.fillRect(x + 10, topY, pw - 10, 24);
      }

      ctx.restore();

      // 5. 底部进度点与点击提示
      const footerY = H - 58;
      ctx.strokeStyle = C.lineDim;
      ctx.beginPath();
      ctx.moveTo(x + padX, footerY - 18);
      ctx.lineTo(x + pw - padX, footerY - 18);
      ctx.stroke();

      // 进度圆点
      for (let i = 0; i < total; i++) {
        ctx.fillStyle = i <= sys.beatIndex ? C.amber : C.lineDim;
        ctx.beginPath();
        ctx.arc(x + padX + 5 + i * 14, footerY + 8, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 呼吸提示文字
      const hasMore = sys.beatIndex < total - 1;
      const prompt = isEn
        ? hasMore
          ? "Click to continue  ▸"
          : "Click to close  ×"
        : hasMore
        ? "点击继续  ▸"
        : "点击结束观察  ×";
      const blink = 0.72 + 0.28 * Math.sin(time * 3.8);
      ctx.font = "500 " + (isEn ? "14px " : "15px ") + G.UI.FONT_SERIF;
      ctx.fillStyle = hasMore ? C.amber : C.muted;
      ctx.globalAlpha = blink;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(prompt, x + pw - padX, footerY + 8);

      ctx.restore();
    }
  }

  G.MonologueUI = MonologueUI;
})(window.G = window.G || {});
