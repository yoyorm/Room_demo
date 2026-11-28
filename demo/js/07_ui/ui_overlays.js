/* ============================================================
   07_ui/ui_overlays.js
   Pass 6 世界叠加提示层：
   1. 通道 A（ThoughtSystem）主角头顶轻量浮动气泡
   2. 鼠标悬停热点/门标签（含“走近一点”与“已观察”微标）
   3. 按住 Tab 时的顶部脉冲观察指示条
   ============================================================ */
(function (G) {
  "use strict";

  class OverlaysUI {
    constructor(engine) {
      this.engine = engine || null;
    }

    /** Pass 6 渲染入口 */
    render(ctx, time, engine) {
      const eng = engine || this.engine;
      if (!eng) return;

      // 1. 通道 A 头顶轻气泡
      this._renderThoughtBubble(ctx, eng);

      // 若顶层有弹窗或正在转场，则隐藏场景悬停与 Tab 指示
      if (eng.hasModal() || eng.transition.phase !== "idle") return;

      // 2. 鼠标悬停热点提示
      this._renderHoverTooltip(ctx, eng);

      // 3. Tab 键观察高亮指示
      if (eng.input && eng.input.tabHighlight && eng.currentScene && eng.currentScene.showHud !== false) {
        this._renderTabBanner(ctx, time);
      }
    }

    /** 绘制锚定在玩家头顶的轻量气泡 */
    _renderThoughtBubble(ctx, eng) {
      if (!eng.thought || typeof eng.thought.getVisibleState !== "function") return;
      const snap = eng.thought.getVisibleState();
      if (!snap || snap.alpha <= 0.01) return;

      const C = G.CONFIG.UI_C;
      const W = G.CONFIG.SCREEN_W;
      const H = G.CONFIG.SCREEN_H;

      // 计算锚点屏幕坐标
      let anchorX = W / 2;
      let anchorY = H * 0.42;
      let worldPos = snap.worldPos;
      if (!worldPos && eng.currentScene && eng.currentScene.player) {
        worldPos = eng.currentScene.player.getHeadPos();
      }
      if (worldPos && eng.input) {
        const sp = eng.input.worldToScreen(worldPos.x, worldPos.y, eng.camera);
        anchorX = sp.x;
        anchorY = sp.y - 16;
      }

      const isEn = Boolean(G.I18N && G.I18N.isEn());
      ctx.save();
      ctx.globalAlpha = snap.alpha;
      ctx.font = (isEn ? "500 16px " : "500 17px ") + G.UI.FONT_SERIF;

      const maxTextW = isEn ? 440 : 360;
      const lines = G.UI.wrapText(ctx, snap.visibleText, maxTextW);
      let boxW = 0;
      for (let i = 0; i < lines.length; i++) {
        boxW = Math.max(boxW, ctx.measureText(lines[i]).width);
      }
      const padX = 18;
      const padY = 12;
      const lineH = isEn ? 23 : 25;
      const w = Math.max(96, Math.round(boxW + padX * 2));
      const h = Math.round(lines.length * lineH + padY * 2 - 4);

      // 钳制在屏幕可视边界内
      const bx = G.Math.clamp(Math.round(anchorX - w / 2), 24, W - w - 24);
      const by = G.Math.clamp(Math.round(anchorY - h - 10), 24, H - h - 40);

      G.UI.drawPanel(ctx, bx, by, w, h, {
        bg: "rgba(18, 12, 10, 0.92)",
        border: C.line,
        radius: 6,
        accent: false,
        shadow: true,
      });

      // 向下尖角指针
      const tipX = G.Math.clamp(Math.round(anchorX), bx + 16, bx + w - 16);
      ctx.fillStyle = "rgba(18, 12, 10, 0.92)";
      ctx.beginPath();
      ctx.moveTo(tipX - 7, by + h - 1);
      ctx.lineTo(tipX + 7, by + h - 1);
      ctx.lineTo(tipX, by + h + 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(tipX - 7, by + h);
      ctx.lineTo(tipX, by + h + 8);
      ctx.lineTo(tipX + 7, by + h);
      ctx.stroke();

      // 文本
      ctx.fillStyle = C.textBright;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], bx + padX, by + padY + i * lineH);
      }

      ctx.restore();
    }

    /** 绘制光标附近悬停对象标签 */
    _renderHoverTooltip(ctx, eng) {
      const scene = eng.currentScene;
      if (!scene || (!scene.hoveredHotspot && !scene.hoveredDoor)) return;
      if (eng.monologue && eng.monologue.isOpen()) return;

      const target = scene.hoveredHotspot || scene.hoveredDoor;
      if (!target || !target.label) return;

      const C = G.CONFIG.UI_C;
      const mx = eng.input.mouseScreen.x;
      const my = eng.input.mouseScreen.y;
      const inRange = typeof scene.isInRange === "function" ? scene.isInRange(target) : true;
      const isRead =
        Boolean(target.loreId) &&
        eng.state &&
        eng.state.isLoreRead(target.loreId) &&
        !target.important;

      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const displayLabel = t(target.label);

      let subTag = "";
      let subColor = C.muted;
      if (!inRange) {
        subTag = t("走近一点");
        subColor = C.muted;
      } else if (isRead) {
        subTag = t("已观察");
        subColor = C.tealBright;
      }

      ctx.save();
      ctx.font = "500 15px " + G.UI.FONT_SERIF;
      const labelW = ctx.measureText(displayLabel).width;
      ctx.font = "400 12px " + G.UI.FONT_SANS;
      const subW = subTag ? ctx.measureText(subTag).width + 12 : 0;

      const w = Math.round(labelW + subW + 24);
      const h = 34;
      const x = G.Math.clamp(Math.round(mx + 18), 16, G.CONFIG.SCREEN_W - w - 16);
      const y = G.Math.clamp(Math.round(my - h - 10), 16, G.CONFIG.SCREEN_H - h - 16);

      G.UI.drawPanel(ctx, x, y, w, h, {
        bg: "rgba(18, 12, 10, 0.90)",
        border: inRange ? C.line : C.lineDim,
        radius: 3,
        accent: false,
        shadow: true,
      });

      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.font = "500 15px " + G.UI.FONT_SERIF;
      ctx.fillStyle = inRange ? C.textBright : C.muted;
      ctx.fillText(displayLabel, x + 12, y + h / 2 + 1);

      if (subTag) {
        ctx.font = "400 12px " + G.UI.FONT_SANS;
        ctx.fillStyle = subColor;
        ctx.fillText(subTag, x + 12 + labelW + 10, y + h / 2 + 1);
      }
      ctx.restore();
    }

    /** 按住 Tab 时的顶部轻量提示 */
    _renderTabBanner(ctx, time) {
      const C = G.CONFIG.UI_C;
      const bannerText = G.I18N ? G.I18N.t("TAB · 观察高光已开启") : "TAB · 观察高光已开启";
      const h = 32;
      const y = 20;
      const pulse = 0.7 + 0.3 * Math.sin(time * 5.2);

      ctx.save();
      ctx.font = "500 13px " + G.UI.FONT_SANS;
      const w = Math.max(186, Math.round(ctx.measureText(bannerText).width + 36));
      const x = Math.round((G.CONFIG.SCREEN_W - w) / 2);

      ctx.globalAlpha = pulse;
      G.UI.drawPanel(ctx, x, y, w, h, {
        bg: "rgba(18, 12, 10, 0.85)",
        border: C.amber,
        radius: 16,
        accent: false,
        shadow: false,
      });

      ctx.fillStyle = C.amber;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(bannerText, x + w / 2, y + h / 2 + 1);
      ctx.restore();
    }
  }

  G.OverlaysUI = OverlaysUI;
})(window.G = window.G || {});
