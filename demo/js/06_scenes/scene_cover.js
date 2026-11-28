/* ============================================================
   06_scenes/scene_cover.js
   封面场景：暖暗极简房间窗影、飘浮微尘、主标题《房间》与开始/双语切换按钮
   与正篇共享 480x270 -> 1440x810 画布与统一黑屏转场
   ============================================================ */
(function (G) {
  "use strict";

  class SceneCover {
    constructor(engine) {
      this.engine = engine || null;
      this.id = "cover";
      this.titleCn = "房间";
      this.titleEn = "THE ROOM";

      this.showHud = false;
      this.enableParticles = true;
      this.enableLighting = true;
      this.enableVignette = true;

      this.staticBgCanvas = null;
      this._dustTimer = 0;
      this._hoverStart = false;
      this._hoverLang = false;
      this._hoverDevlab = false;
    }

    /** 按钮布局（1440x810 屏幕空间，主按钮与语言切换居中左侧，幕后工坊低调置于右下角） */
    _getButtons() {
      return {
        start: { x: 136, y: 472, w: 236, h: 56 },
        lang: { x: 136, y: 546, w: 236, h: 48 },
        devlab: { x: 1236, y: 727, w: 160, h: 38 },
      };
    }

    onEnter(_spawnPos, engine) {
      if (engine) this.engine = engine;
      if (this.engine && this.engine.camera) {
        this.engine.camera.setRoomSize(G.CONFIG.WORLD_W, G.CONFIG.WORLD_H);
        this.engine.camera.follow(G.CONFIG.WORLD_W / 2, G.CONFIG.WORLD_H / 2, 0, true);
      }
      if (!this.staticBgCanvas) {
        this._bakeCoverBg();
      }
      // 预撒几颗缓慢飘浮的窗光微尘
      if (this.engine && this.engine.particles) {
        this.engine.particles.clear();
        for (let i = 0; i < 14; i++) {
          this.engine.particles.emit("dustMote", {
            x: 310 + (Math.random() - 0.5) * 96,
            y: 120 + (Math.random() - 0.5) * 110,
            color: i % 3 === 0 ? G.CONFIG.PAL.cream1 : G.CONFIG.PAL.night4,
            alpha: 0.55,
          });
        }
      }
    }

    onExit() {
      this._hoverStart = false;
      this._hoverLang = false;
      this._hoverDevlab = false;
    }

    /** 预烘焙 480x270 极简暖暗房间窗影底图 */
    _bakeCoverBg() {
      const W = G.CONFIG.WORLD_W;
      const H = G.CONFIG.WORLD_H;
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(W, H);

      // 1. 房间暗暖墙面 + 有序 Bayer 垂直暗部渐变
      G.Pixel.bayerRect(ctx, 0, 0, W, 194, P.shadow, P.ink, "v");
      // 踢脚线
      G.Pixel.px(ctx, 0, 190, W, 6, P.brown0);
      G.Pixel.hLine(ctx, 0, 190, W, P.brown1);

      // 2. 深木地板与窗影高光反射
      G.Pixel.bayerRect(ctx, 0, 196, W, H - 196, P.brown0, P.ink, "v");
      for (let y = 204; y < H; y += 10) {
        G.Pixel.hLine(ctx, 0, y, W, P.ink);
      }

      // 3. 右侧高窗（夜空、远方熄灭的城市剪影、微弱星点）
      const wx = 278;
      const wy = 34;
      const ww = 128;
      const wh = 126;

      // 外窗框
      G.Pixel.bevelRect(ctx, wx - 6, wy - 6, ww + 12, wh + 14, P.brown1, P.brown3, P.ink, P.ink);
      // 窗内夜空渐变
      G.Pixel.bayerRect(ctx, wx, wy, ww, wh, P.night0, P.night2, "v");
      // 极克制星点
      const stars = [
        [296, 48], [322, 56], [354, 44], [386, 52], [340, 70], [372, 66],
      ];
      for (let i = 0; i < stars.length; i++) {
        G.Pixel.px(ctx, stars[i][0], stars[i][1], 1, 1, P.cream1);
      }
      // 远景熄灭的高楼天际线
      const buildings = [
        [wx + 2, wy + 78, 22, 48],
        [wx + 22, wy + 64, 20, 62],
        [wx + 40, wy + 84, 24, 42],
        [wx + 62, wy + 56, 26, 70],
        [wx + 86, wy + 72, 18, 54],
        [wx + 102, wy + 60, 24, 66],
      ];
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        G.Pixel.px(ctx, b[0], b[1], b[2], b[3], P.ink);
        G.Pixel.hLine(ctx, b[0], b[1], b[2], P.night1);
      }
      // 远处楼群中仅存的 2 盏暖色小窗
      G.Pixel.px(ctx, wx + 70, wy + 74, 2, 2, P.amber0);
      G.Pixel.px(ctx, wx + 29, wy + 86, 2, 2, P.orange0);

      // 窗格十字木条
      G.Pixel.px(ctx, wx + Math.floor(ww / 2) - 2, wy, 4, wh, P.brown0);
      G.Pixel.px(ctx, wx, wy + 64, ww, 4, P.brown0);
      // 窗台板
      G.Pixel.bevelRect(ctx, wx - 10, wy + wh + 2, ww + 20, 7, P.brown2, P.wood0, P.ink, P.ink);

      // 左右半拉开的厚布窗帘剪影
      G.Pixel.bevelRect(ctx, wx - 12, wy - 8, 22, wh + 22, P.teal1, P.teal2, P.teal0, P.ink);
      G.Pixel.bevelRect(ctx, wx + ww - 10, wy - 8, 22, wh + 22, P.teal1, P.teal2, P.teal0, P.ink);

      // 地板上的梯形冷蓝月光投影（有序 Bayer 边缘）
      G.Pixel.bayerRect(ctx, wx - 16, 200, ww + 24, 42, null, P.night1, 0.35);

      // 窗台小盆栽剪影
      G.Pixel.px(ctx, wx + 18, wy + wh - 6, 8, 8, P.rust0);
      G.Pixel.px(ctx, wx + 19, wy + wh - 12, 6, 6, P.green1);

      this.staticBgCanvas = canvas;
    }

    update(dt) {
      this._dustTimer += dt;
      if (this._dustTimer >= 0.42 && this.engine && this.engine.particles) {
        this._dustTimer = 0;
        this.engine.particles.emit("dustMote", {
          x: 325 + (Math.random() - 0.5) * 90,
          y: 175 + (Math.random() - 0.5) * 60,
          color: Math.random() < 0.45 ? G.CONFIG.PAL.cream1 : G.CONFIG.PAL.night4,
          alpha: 0.5,
        });
      }
    }

    renderStaticBg(wctx) {
      if (this.staticBgCanvas) {
        wctx.drawImage(this.staticBgCanvas, 0, 0);
      }
    }

    getAmbientColor() {
      return "rgba(10, 14, 22, 0.58)";
    }

    getLights(_state, time) {
      const flicker = 0.94 + 0.06 * Math.sin(time * 2.1);
      return [
        // 窗外倾泻入室内的冷月光梯形光束
        {
          type: "polygon",
          points: [
            { x: 278, y: 34 },
            { x: 406, y: 34 },
            { x: 422, y: 248 },
            { x: 248, y: 248 },
          ],
          intensity: 0.82,
          color: G.CONFIG.PAL.night4,
          glowAlpha: 0.14,
          bloom: true,
          bloomAlpha: 0.38,
        },
        // 远处角落一丝极柔和的暖琥珀余光
        {
          type: "point",
          x: 112,
          y: 176,
          radius: 96,
          intensity: 0.42 * flicker,
          tint: "warm",
          glowAlpha: 0.14,
          bloom: true,
          bloomAlpha: 0.25,
        },
      ];
    }

    /** Pass 6：1440x810 封面主标题与按钮 */
    renderScreenUI(ctx, time) {
      const C = G.CONFIG.UI_C;
      const btns = this._getButtons();
      const breathe = 0.88 + 0.12 * Math.sin(time * 1.4);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const t = function (s) {
        return G.I18N ? G.I18N.t(s) : s;
      };

      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";

      // 眉标
      ctx.font = "500 14px " + G.UI.FONT_SANS;
      ctx.fillStyle = C.tealBright;
      ctx.fillText("AN INDIE PIXEL NARRATIVE", 138, 224);

      // 主标题《房间》 / THE ROOM
      ctx.font = (isEn ? "600 74px " : "600 84px ") + G.UI.FONT_SERIF;
      ctx.fillStyle = C.textBright;
      ctx.fillText(isEn ? "THE ROOM" : "房 间", 132, 296);

      // 副标题
      ctx.font = (isEn ? "400 18px " : "400 22px ") + G.UI.FONT_SERIF;
      ctx.fillStyle = C.amber;
      ctx.fillText(isEn ? "A N   I N T E R A C T I V E   S T O R Y" : "T H E   R O O M", 138, 356);

      // 主题副文
      ctx.font = (isEn ? "400 19px " : "400 20px ") + G.UI.FONT_SERIF;
      ctx.fillStyle = C.muted;
      ctx.globalAlpha = breathe;
      ctx.fillText(t("设备替你做的事，重新由手和人来做。"), 138, 412);
      ctx.globalAlpha = 1;

      // 两个原生 Canvas 按钮（开始体验 + 中英双语切换）
      G.UI.drawButton(ctx, btns.start, t("【  开始体验  】"), {
        hover: this._hoverStart,
        fontSize: isEn ? 18 : 20,
        accent: true,
      });

      const langLabel = isEn ? "LANG: EN  ▸  中文" : "语言：中文  ▸  EN";
      G.UI.drawButton(ctx, btns.lang, langLabel, {
        hover: this._hoverLang,
        fontSize: 16,
        fontFamily: G.UI.FONT_SANS,
        accent: false,
      });

      // 底部操作小字
      ctx.font = "400 13px " + G.UI.FONT_SANS;
      ctx.fillStyle = C.dim;
      ctx.fillText(
        t("键盘 WASD 移动 · 鼠标点击与拖拽交互 · TAB 观察高光 · M 静音"),
        138,
        G.CONFIG.SCREEN_H - 46
      );
      ctx.restore();

      // 右下角低调彩蛋入口：✦ 幕后工坊 / ✦ DEV STUDIO
      ctx.save();
      const devBtn = btns.devlab;
      const devHover = this._hoverDevlab;
      ctx.fillStyle = devHover
        ? "rgba(74, 44, 30, 0.82)"
        : "rgba(18, 12, 10, 0.56)";
      G.UI.roundRect(ctx, devBtn.x, devBtn.y, devBtn.w, devBtn.h, 3);
      ctx.fill();

      ctx.strokeStyle = devHover ? C.amber : "rgba(201, 163, 106, 0.45)";
      ctx.lineWidth = devHover ? 1.5 : 1;
      G.UI.roundRect(ctx, devBtn.x + 0.5, devBtn.y + 0.5, devBtn.w - 1, devBtn.h - 1, 3);
      ctx.stroke();

      if (devHover) {
        ctx.shadowColor = "rgba(240, 173, 90, 0.45)";
        ctx.shadowBlur = 10;
      }
      ctx.font = (devHover ? "600 " : "500 ") + "14px " + G.UI.FONT_SERIF;
      ctx.fillStyle = devHover ? C.textBright : C.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t("✦ 幕后工坊"), devBtn.x + devBtn.w / 2, devBtn.y + devBtn.h / 2 + 1);
      ctx.restore();
    }

    onPointerMove(sx, sy) {
      const btns = this._getButtons();
      this._hoverStart = G.UI.hitRect(btns.start, sx, sy);
      this._hoverLang = G.UI.hitRect(btns.lang, sx, sy);
      this._hoverDevlab = G.UI.hitRect(btns.devlab, sx, sy);
    }

    onPointerDown(sx, sy) {
      if (!this.engine) return;
      const btns = this._getButtons();

      if (G.UI.hitRect(btns.start, sx, sy)) {
        this.engine.events.emit("audio:sfx", { id: "ui" });
        if (this.engine.getScene("bedroom")) {
          this.engine.switchScene("bedroom", {
            transitionText: {
              title: "第一幕 · 托管日",
              lines: [
                "七点整，床垫微微抬高了十五度，新风送来二十三度的干燥空气。",
                "窗外挂着系统调好的晴空，早饭在八分钟前已经配比完毕。",
                "住进这栋楼第三年，你已经记不清上一次亲手拉开窗帘是什么时候。",
              ],
              duration: 5.0,
            },
          });
        } else {
          this.engine.events.emit("thought:show", {
            text: "卧室场景将在 M1-Step 3 注册接入。",
            duration: 2.4,
          });
        }
        return;
      }

      if (G.UI.hitRect(btns.lang, sx, sy)) {
        if (G.I18N) {
          G.I18N.toggle();
        }
        this.engine.events.emit("audio:sfx", { id: "ui" });
        return;
      }

      if (G.UI.hitRect(btns.devlab, sx, sy)) {
        this.engine.events.emit("audio:sfx", { id: "ui" });
        if (this.engine.getScene("devlab")) {
          this.engine.switchScene("devlab", {
            fadeOutDuration: 0.45,
            fadeInDuration: 0.55,
            transitionText: {
              title: "彩蛋 · 幕后工坊",
              subtitle: "自由走入四个展区，实时拆解画面渲染、精灵切片、跟随算法与合成音频。",
              duration: 2.2,
            },
          });
        } else {
          this.engine.events.emit("thought:show", {
            text: "幕后工坊展区即将开放。",
            duration: 2.2,
          });
        }
      }
    }
  }

  G.SceneCover = SceneCover;
})(window.G = window.G || {});
