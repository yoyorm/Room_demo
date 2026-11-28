/* ============================================================
   07_ui/ui_hud.js
   1440x810 高清 HUD：
   - 左上：DAY · 时间 + 房间中英文名
   - 右上：唯一核心数值【饱腹度条】（绝无多余体力条）
   - 右下：紧凑背包槽（可点击装备手电 / 食用热食）
   - 左下：极简按键提示
   - 第一幕专属：顶部/底部浮动“智能中控”快捷栏
   ============================================================ */
(function (G) {
  "use strict";

  const ACT1_ACTIONS = [
    { id: "curtain", flag: "act1CurtainDone", label: "开启全息晴空" },
    { id: "breakfast", flag: "act1BreakfastDone", label: "呼叫营养配给" },
    { id: "video", flag: "act1VideoWatched", label: "同步云端日程" },
  ];

  // 英文模式 56x56 背包槽紧凑易读短标（避免生硬截断单词）
  const EN_SLOT_LABELS = {
    flashlight: "Torch",
    battery: "Battery",
    opener: "Opener",
    matches: "Matches",
    hot_meal: "Meal",
    key: "Key",
    spare_key: "Key",
    screwdriver: "Driver",
    coin: "Coin",
  };

  class HudUI {
    constructor(engine) {
      this.engine = engine || null;
      this._hoverSlot = -1;
      this._hoverAct1 = -1;
      this._hoverMute = false;
      this._displayHunger = 75;
    }

    /** 右上角静音/声音切换按钮矩形（紧邻饱腹度面板左侧，互不遮挡） */
    _getMuteRect() {
      const hungerW = 224;
      const hungerX = G.CONFIG.SCREEN_W - hungerW - 26;
      return {
        x: hungerX - 68,
        y: 20,
        w: 58,
        h: 58,
      };
    }

    /** 检查当前场景是否应显示游戏内 HUD */
    _isVisible(engine) {
      const eng = engine || this.engine;
      if (!eng || !eng.currentScene) return false;
      if (eng.currentScene.showHud === false) return false;
      return true;
    }

    /** 动态计算紧凑背包槽位的屏幕矩形（默认 6 格，物品超过 6 件自动向左扩展不截断） */
    _getSlotRects(state) {
      const inv = state && state.inventory ? state.inventory : null;
      const count = Math.max(6, inv ? inv.length : 0);
      const slotW = 56;
      const slotH = 56;
      const gap = 8;
      const totalW = count * slotW + (count - 1) * gap;
      const startX = G.CONFIG.SCREEN_W - totalW - 26;
      const y = G.CONFIG.SCREEN_H - slotH - 22;
      const rects = [];
      for (let i = 0; i < count; i++) {
        rects.push({
          x: startX + i * (slotW + gap),
          y: y,
          w: slotW,
          h: slotH,
        });
      }
      return rects;
    }

    /** 计算第一幕“智能中控”3 个快捷按钮的屏幕矩形 */
    _getAct1Rects() {
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const btnW = isEn ? 176 : 156;
      const btnH = 42;
      const gap = 14;
      const totalW = ACT1_ACTIONS.length * btnW + (ACT1_ACTIONS.length - 1) * gap;
      const startX = Math.round((G.CONFIG.SCREEN_W - totalW) / 2);
      const y = G.CONFIG.SCREEN_H - 72;
      return ACT1_ACTIONS.map((a, i) => ({
        action: a,
        rect: {
          x: startX + i * (btnW + gap),
          y: y,
          w: btnW,
          h: btnH,
        },
      }));
    }

    update(dt) {
      if (!this.engine || !this.engine.state) return;
      const target = this.engine.state.hunger;
      this._displayHunger = G.Math.lerp(
        this._displayHunger,
        target,
        1 - Math.exp(-8 * dt)
      );
    }

    handlePointerMove(sx, sy) {
      if (!this._isVisible(this.engine)) {
        this._hoverSlot = -1;
        this._hoverAct1 = -1;
        this._hoverMute = false;
        return false;
      }

      this._hoverMute = G.UI.hitRect(this._getMuteRect(), sx, sy);
      if (this._hoverMute) {
        this._hoverSlot = -1;
        this._hoverAct1 = -1;
        return true;
      }

      this._hoverSlot = -1;
      const state = this.engine.state;
      const slots = this._getSlotRects(state);
      for (let i = 0; i < slots.length; i++) {
        if (G.UI.hitRect(slots[i], sx, sy)) {
          this._hoverSlot = i;
          return true;
        }
      }

      this._hoverAct1 = -1;
      if (state && state.act === 1 && state.power) {
        const act1Btns = this._getAct1Rects();
        for (let i = 0; i < act1Btns.length; i++) {
          if (G.UI.hitRect(act1Btns[i].rect, sx, sy)) {
            this._hoverAct1 = i;
            return true;
          }
        }
      }

      return false;
    }

    handlePointerDown(sx, sy) {
      if (!this._isVisible(this.engine)) return false;
      const state = this.engine.state;
      const events = this.engine.events;

      // 0. 右上角静音切换按钮
      if (G.UI.hitRect(this._getMuteRect(), sx, sy)) {
        if (this.engine && this.engine.audio && typeof this.engine.audio.toggleMute === "function") {
          const muted = this.engine.audio.toggleMute();
          if (!muted && events) {
            events.emit("audio:sfx", { id: "ui" });
          }
        }
        return true;
      }

      // 1. 第一幕智能中控快捷栏点击
      if (state && state.act === 1 && state.power) {
        const act1Btns = this._getAct1Rects();
        for (let i = 0; i < act1Btns.length; i++) {
          if (G.UI.hitRect(act1Btns[i].rect, sx, sy)) {
            const act = act1Btns[i].action;
            events.emit("audio:sfx", { id: "click" });
            events.emit("act1:action", { type: act.id });
            return true;
          }
        }
      }

      // 2. 背包槽点击（装备手电 / 食用热食 / 查看提示）
      const slots = this._getSlotRects(state);
      for (let i = 0; i < slots.length; i++) {
        if (G.UI.hitRect(slots[i], sx, sy)) {
          const item = state && state.inventory[i];
          if (!item) return true;
          this._onUseInventoryItem(item);
          return true;
        }
      }

      return false;
    }

    /** 点击背包物品的交互逻辑 */
    _onUseInventoryItem(item) {
      const state = this.engine.state;
      const events = this.engine.events;
      if (!item || !state) return;

      if (item.id === "flashlight") {
        state.equipped = state.equipped === "flashlight" ? null : "flashlight";
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text:
            state.equipped === "flashlight"
              ? "打开了手电筒。光束能跟着视线方向照亮角落。"
              : "关掉了手电筒，省一点电量。",
          duration: 2.0,
        });
        return;
      }

      if (item.id === "hot_meal") {
        if (this.engine.hunger && typeof this.engine.hunger.consumeMeal === "function") {
          this.engine.hunger.consumeMeal(state, events);
        } else {
          state.removeItem("hot_meal", 1);
          state.addHunger(35, 15);
          if (state.day === 1) state.flags.ateMealDay1 = true;
          events.emit("thought:show", {
            text: "胃里终于暖起来了。",
            duration: 2.2,
          });
          if (typeof state.tryEmitSleepCue === "function") {
            state.tryEmitSleepCue(events, { queue: true });
          }
        }
        return;
      }

      // 其他工具/关键道具给出温和提示
      events.emit("audio:sfx", { id: "click" });
      events.emit("thought:show", {
        text: "【" + item.name + "】也许能在需要的地方派上用场。",
        duration: 2.0,
      });
    }

    /** Pass 6 渲染全部 HUD 模块 */
    render(ctx, time, engine) {
      const eng = engine || this.engine;
      if (!this._isVisible(eng)) return;

      const state = eng.state;
      const scene = eng.currentScene;

      this._renderTopLeftBadge(ctx, state, scene, time);
      this._renderMuteButton(ctx, eng);
      this._renderTopRightHunger(ctx, state, time);
      this._renderBottomLeftHint(ctx);
      this._renderInventory(ctx, state);

      if (state.act === 1 && state.power) {
        this._renderAct1Bar(ctx, state);
      }
    }

    /** 左上角：叙事时间线 · 时间 + 房间中英文名（待入睡时下方附柔和暖琥珀提示胶囊） */
    _renderTopLeftBadge(ctx, state, scene, time) {
      const C = G.CONFIG.UI_C;
      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const x = 26;
      const y = 20;
      const w = isEn ? 268 : 252;
      const h = 68;

      G.UI.drawPanel(ctx, x, y, w, h, {
        bg: C.panelSoft,
        border: C.lineDim,
        accent: true,
        shadow: false,
      });

      const rawDayStr =
        state && typeof state.getDayHeader === "function"
          ? state.getDayHeader()
          : "DAY 0" + (state ? state.day : 1);
      const dayStr = t(rawDayStr);
      const timeStr = state && state.timeLabel ? state.timeLabel : "07:00";

      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";

      ctx.font = "600 13px " + G.UI.FONT_SANS;
      ctx.fillStyle = state && !state.power ? C.tealBright : C.amber;
      ctx.fillText(dayStr + "  ·  " + timeStr, x + 16, y + 22);

      const cn = (scene && scene.titleCn) || "房间";
      const en = (scene && scene.titleEn) || "THE ROOM";
      if (isEn) {
        // 英文模式直接以 scene.titleEn 为主标题，右侧配克制楼层/区域微标，避免重复中文名
        const heading = en.toUpperCase();
        let headSize = 18;
        ctx.font = "600 " + headSize + "px " + G.UI.FONT_SERIF;
        while (headSize > 14 && ctx.measureText(heading).width > w - 82) {
          headSize -= 1;
          ctx.font = "600 " + headSize + "px " + G.UI.FONT_SERIF;
        }
        ctx.fillStyle = C.textBright;
        ctx.fillText(heading, x + 16, y + 48);

        const roomTag = scene && scene.id === "stairwell" ? "12F–1F" : "APT 12F";
        ctx.font = "500 11px " + G.UI.FONT_SANS;
        ctx.fillStyle = C.muted;
        ctx.textAlign = "right";
        ctx.fillText(roomTag, x + w - 14, y + 49);
      } else {
        ctx.font = "600 20px " + G.UI.FONT_SERIF;
        ctx.fillStyle = C.textBright;
        ctx.fillText(cn, x + 16, y + 48);

        const cnW = ctx.measureText(cn).width;
        ctx.font = "400 12px " + G.UI.FONT_SANS;
        ctx.fillStyle = C.muted;
        ctx.fillText(en.toUpperCase(), x + 24 + cnW, y + 49);
      }
      ctx.restore();

      // Day 1 夜晚完成核心探索与温饱后：紧贴面板下方渲染克制柔和的暖琥珀入睡提示胶囊（Day 2 自动消失）
      if (state && typeof state.isReadyForSleep === "function" && state.isReadyForSleep()) {
        const pulse = 0.5 + 0.5 * Math.sin((time || 0) * 2.6);
        const sleepText = t("夜深了 · 可回卧室休息");
        ctx.save();
        ctx.font = "500 12.5px " + G.UI.FONT_SANS;
        const measuredPillW = Math.ceil(ctx.measureText(sleepText).width + 40);
        ctx.restore();

        const pillX = x;
        const pillY = 94;
        const pillW = Math.max(204, measuredPillW);
        const pillH = 28;
        const borderAlpha = (0.38 + 0.36 * pulse).toFixed(2);

        G.UI.drawPanel(ctx, pillX, pillY, pillW, pillH, {
          bg: "rgba(24, 16, 12, 0.84)",
          border: "rgba(216, 154, 72, " + borderAlpha + ")",
          accent: false,
          shadow: false,
          radius: 4,
        });

        ctx.save();
        // 左侧柔和呼吸暖琥珀圆点
        ctx.fillStyle = "rgba(235, 178, 92, " + (0.58 + 0.42 * pulse).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(pillX + 14, pillY + pillH / 2, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = "500 12.5px " + G.UI.FONT_SANS;
        ctx.fillStyle = C.amber;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(sleepText, pillX + 25, pillY + pillH / 2 + 0.5);
        ctx.restore();
      }
    }

    /** 右上角静音/声音切换小图标按钮 [M] */
    _renderMuteButton(ctx, engine) {
      const C = G.CONFIG.UI_C;
      const r = this._getMuteRect();
      const muted = Boolean(engine && engine.audio && engine.audio.isMuted);
      const hover = this._hoverMute;

      G.UI.drawPanel(ctx, r.x, r.y, r.w, r.h, {
        bg: hover ? "rgba(52, 32, 22, 0.88)" : C.panelSoft,
        border: hover ? C.line : muted ? "rgba(169, 74, 47, 0.55)" : C.lineDim,
        accent: false,
        shadow: false,
        radius: 3,
      });

      const cx = r.x + r.w / 2;
      const cy = r.y + 22;

      ctx.save();
      // 扬声器机身
      ctx.fillStyle = muted ? C.muted : C.amber;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 4);
      ctx.lineTo(cx - 6, cy - 4);
      ctx.lineTo(cx - 1, cy - 9);
      ctx.lineTo(cx - 1, cy + 9);
      ctx.lineTo(cx - 6, cy + 4);
      ctx.lineTo(cx - 12, cy + 4);
      ctx.closePath();
      ctx.fill();

      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      if (muted) {
        // 静音 X 标志
        ctx.strokeStyle = C.redBright;
        ctx.beginPath();
        ctx.moveTo(cx + 3, cy - 4);
        ctx.lineTo(cx + 11, cy + 4);
        ctx.moveTo(cx + 11, cy - 4);
        ctx.lineTo(cx + 3, cy + 4);
        ctx.stroke();
      } else {
        // 两道克制声波弧线
        ctx.strokeStyle = C.textBright;
        ctx.beginPath();
        ctx.arc(cx - 1, cy, 6, -0.65, 0.65);
        ctx.stroke();
        ctx.strokeStyle = "rgba(240, 211, 160, 0.72)";
        ctx.beginPath();
        ctx.arc(cx - 1, cy, 10.5, -0.65, 0.65);
        ctx.stroke();
      }

      // 底部 [M] 快捷键小标
      ctx.font = "500 10px " + G.UI.FONT_SANS;
      ctx.fillStyle = muted ? C.muted : C.dim;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText("[M]", cx, r.y + r.h - 5);
      ctx.restore();
    }

    /** 右上角：仅渲染唯一核心数值——饱腹度条（无体力条） */
    _renderTopRightHunger(ctx, state, time) {
      const C = G.CONFIG.UI_C;
      const w = 224;
      const h = 58;
      const x = G.CONFIG.SCREEN_W - w - 26;
      const y = 20;
      const hunger = state ? state.hunger : 75;
      const low = hunger <= 32;
      const pulse = low ? 0.55 + 0.45 * Math.sin(time * 5.0) : 0;

      G.UI.drawPanel(ctx, x, y, w, h, {
        bg: C.panelSoft,
        border: low ? "rgba(201, 106, 58, " + (0.45 + 0.4 * pulse).toFixed(2) + ")" : C.lineDim,
        accent: false,
        shadow: false,
      });

      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      ctx.save();
      ctx.textBaseline = "middle";
      ctx.font = (isEn ? "600 13px " + G.UI.FONT_SANS : "500 14px " + G.UI.FONT_SERIF);
      ctx.fillStyle = low ? C.redBright : C.text;
      ctx.textAlign = "left";
      ctx.fillText(t("饱腹度"), x + 16, y + 20);

      ctx.font = "600 13px " + G.UI.FONT_SANS;
      ctx.fillStyle = low ? C.redBright : C.amber;
      ctx.textAlign = "right";
      ctx.fillText(Math.round(hunger) + "%", x + w - 16, y + 20);

      G.UI.drawBar(ctx, x + 16, y + 34, w - 32, 12, this._displayHunger / 100, {
        fillColor: low ? C.redBright : C.amber,
        borderColor: low ? C.red : C.lineDim,
      });
      ctx.restore();
    }

    /** 左下角：极简操作提示 */
    _renderBottomLeftHint(ctx) {
      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      ctx.save();
      ctx.font = "400 13px " + G.UI.FONT_SANS;
      ctx.fillStyle = "rgba(240, 211, 160, 0.52)";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(t("WASD 移动  ·  点击互动  ·  TAB 观察高光"), 28, G.CONFIG.SCREEN_H - 22);
      ctx.restore();
    }

    /** 右下角：动态紧凑背包栏（默认 6 格，按物品数自动向左扩展） */
    _renderInventory(ctx, state) {
      const C = G.CONFIG.UI_C;
      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const slots = this._getSlotRects(state);
      const inv = state ? state.inventory : [];

      for (let i = 0; i < slots.length; i++) {
        const rect = slots[i];
        const item = inv[i] || null;
        const isHover = this._hoverSlot === i;
        const isEquipped = Boolean(item && state.equipped === item.id);

        G.UI.drawPanel(ctx, rect.x, rect.y, rect.w, rect.h, {
          bg: isEquipped
            ? "rgba(74, 44, 30, 0.88)"
            : isHover && item
            ? "rgba(48, 30, 22, 0.86)"
            : C.panelSoft,
          border: isEquipped ? C.lineBright : isHover && item ? C.line : C.lineDim,
          accent: false,
          shadow: false,
          radius: 3,
        });

        if (item) {
          this._drawItemIcon(ctx, item.icon || item.id, rect.x + rect.w / 2, rect.y + 23);

          ctx.save();
          const translatedName = t(item.name);
          const shortName = isEn
            ? EN_SLOT_LABELS[item.id] || EN_SLOT_LABELS[item.icon] || translatedName
            : translatedName.length > 4
            ? translatedName.slice(0, 4)
            : translatedName;
          ctx.font = (isEn ? "500 10.5px " : "400 11px ") + G.UI.FONT_SANS;
          ctx.fillStyle = isEquipped ? C.textBright : C.text;
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillText(shortName, rect.x + rect.w / 2, rect.y + rect.h - 4);

          if (item.count > 1) {
            ctx.font = "600 11px " + G.UI.FONT_SANS;
            ctx.fillStyle = C.amber;
            ctx.textAlign = "right";
            ctx.textBaseline = "top";
            ctx.fillText("×" + item.count, rect.x + rect.w - 5, rect.y + 4);
          }

          if (isEquipped) {
            ctx.font = "600 10px " + G.UI.FONT_SANS;
            ctx.fillStyle = C.amber;
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.fillText(t("手持"), rect.x + 5, rect.y + 4);
          }
          ctx.restore();
        }
      }
    }

    /** 第一幕“智能中控”浮动快捷栏 */
    _renderAct1Bar(ctx, state) {
      const C = G.CONFIG.UI_C;
      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const btns = this._getAct1Rects();

      // 极轻的“智能中控”小眉标
      const first = btns[0].rect;
      const last = btns[btns.length - 1].rect;
      const barX = first.x - 14;
      const barY = first.y - 26;
      const barW = last.x + last.w - first.x + 28;
      const barH = first.h + 38;

      G.UI.drawPanel(ctx, barX, barY, barW, barH, {
        bg: "rgba(14, 21, 23, 0.78)",
        border: C.teal,
        accent: false,
        shadow: false,
      });

      ctx.save();
      ctx.font = "500 12px " + G.UI.FONT_SANS;
      ctx.fillStyle = C.tealBright;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t("云巢 AI · 晨间托管中（无需离床）"), barX + barW / 2, barY + 13);
      ctx.restore();

      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        const done = Boolean(state.flags && state.flags[b.action.flag]);
        const label = (done ? "✓ " : "") + t(b.action.label);
        G.UI.drawButton(ctx, b.rect, label, {
          hover: this._hoverAct1 === i,
          active: done,
          fontSize: isEn ? 14 : 15,
          shadow: false,
        });
      }
    }

    /** 为背包槽绘制简洁辨识度高的矢量小图标 */
    _drawItemIcon(ctx, iconId, cx, cy) {
      const P = G.CONFIG.PAL;
      ctx.save();
      ctx.translate(cx, cy);

      if (iconId === "flashlight") {
        ctx.rotate(-0.45);
        ctx.fillStyle = P.teal3;
        ctx.fillRect(-12, -4, 16, 8);
        ctx.fillStyle = P.amber0;
        ctx.fillRect(4, -6, 6, 12);
        ctx.fillStyle = P.cream1;
        ctx.fillRect(10, -5, 3, 10);
      } else if (iconId === "hot_meal") {
        ctx.fillStyle = P.rust1;
        ctx.fillRect(-10, -2, 20, 10);
        ctx.fillStyle = P.cream0;
        ctx.fillRect(-8, -5, 16, 4);
        ctx.strokeStyle = P.cream1;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-4, -8);
        ctx.lineTo(-4, -13);
        ctx.moveTo(4, -8);
        ctx.lineTo(4, -13);
        ctx.stroke();
      } else if (iconId === "battery") {
        ctx.fillStyle = P.teal4;
        ctx.fillRect(-7, -10, 14, 20);
        ctx.fillStyle = P.amber0;
        ctx.fillRect(-7, -10, 14, 6);
        ctx.fillStyle = P.cream0;
        ctx.fillRect(-3, -13, 6, 3);
      } else if (iconId === "opener") {
        // 手动开罐器：深木/铁锈握柄 + 金属弧钩刀头
        ctx.rotate(-0.45);
        ctx.fillStyle = P.rust1;
        ctx.fillRect(-13, -3, 12, 6);
        ctx.fillStyle = P.teal6;
        ctx.fillRect(-1, -2, 10, 4);
        ctx.fillStyle = P.cream0;
        ctx.fillRect(6, -5, 5, 3);
        ctx.fillRect(9, -2, 3, 6);
      } else if (iconId === "matches") {
        // 火柴盒：暖木盒身 + 红磷擦条 + 探出的一根红头火柴
        ctx.fillStyle = P.wood1;
        ctx.fillRect(-10, -7, 16, 15);
        ctx.fillStyle = P.rust0;
        ctx.fillRect(-10, -7, 4, 15);
        ctx.fillStyle = P.cream0;
        ctx.fillRect(-3, -4, 7, 9);
        // 探出的火柴梗与红头
        ctx.fillStyle = P.tan1;
        ctx.fillRect(4, -10, 3, 12);
        ctx.fillStyle = P.orange1;
        ctx.fillRect(3, -13, 5, 4);
      } else if (iconId === "key" || iconId === "spare_key") {
        // 黄铜备用钥匙：圆环钥匙柄 + 齿状钥匙杆 + 亮金高光
        ctx.rotate(-0.35);
        ctx.strokeStyle = P.amber0;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(-7, 0, 5.2, 0, Math.PI * 2);
        ctx.moveTo(-2, 0);
        ctx.lineTo(13, 0);
        ctx.moveTo(7, 0);
        ctx.lineTo(7, 5);
        ctx.moveTo(11, 0);
        ctx.lineTo(11, 4);
        ctx.stroke();
        ctx.fillStyle = P.cream1;
        ctx.fillRect(-9, -3, 2, 2);
        ctx.fillRect(0, -1, 10, 1);
      } else if (iconId === "screwdriver") {
        ctx.rotate(-0.6);
        ctx.fillStyle = P.rust1;
        ctx.fillRect(-13, -3, 11, 6);
        ctx.fillStyle = P.teal7;
        ctx.fillRect(-2, -1.5, 15, 3);
      } else if (iconId === "coin") {
        ctx.fillStyle = P.amber0;
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = P.brown2;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-3, -3, 6, 6);
      } else {
        // 通用包裹小图标
        ctx.fillStyle = P.tan0;
        ctx.fillRect(-9, -8, 18, 16);
        ctx.strokeStyle = P.brown1;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-9, -8, 18, 16);
      }

      ctx.restore();
    }
  }

  G.HudUI = HudUI;
})(window.G = window.G || {});
