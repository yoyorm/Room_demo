/* ============================================================
   06_scenes/scene_bedroom.js
   核心主房间：卧室场景（G.SceneBedroom extends G.RoomScene）
   - 世界尺寸：400 x 220（由 G.Camera 自动居中于 480 x 270 视口，呈微缩建筑切面）
   - 第一幕 · 便利（通电）：响应智能中控 3 项操作，完成后自动触发断电故障转场
   - 第二幕 · 断电之夜：冷月光梯形光束 + 窗帘直接拖拽 + 床头柜拾取手电 + 7 处文学独白观察
   ============================================================ */
(function (G) {
  "use strict";

  const WINDOW_RECT = { x: 160, y: 16, w: 80, h: 44 };
  const ROBOT_HOME = { x: 338, y: 152 };
  const ROBOT_SERVE = { x: 112, y: 128 };

  class SceneBedroom extends G.RoomScene {
    constructor(engine) {
      super(engine, "bedroom", "卧室", "BEDROOM", 400, 220);

      // 场景内直接拖拽窗帘控制器
      this.curtainController = G.CurtainController
        ? new G.CurtainController(this, WINDOW_RECT)
        : null;

      // 第一幕动效状态
      this._autoCurtainTarget = null;
      this.robotX = ROBOT_HOME.x;
      this.robotY = ROBOT_HOME.y;
      this._robotPhase = "idle"; // idle | to_bed | serving | return
      this._robotTimer = 0;

      // 第一幕 -> 第二幕 断电序列状态机
      this._blackoutPhase = "idle"; // idle | countdown | flicker | glitch | switching
      this._blackoutTimer = 0;
      this._flickerElapsed = 0;
      this._flickerDarkness = 0;
      this._flickerSfxStep = 0;
      this._commitBlackoutOnSwap = false;
      this._commitDay2OnSwap = false;

      // 第二幕环境粒子、门提示与入睡提醒状态
      this._dustTimer = 0;
      this._doorWarnedNoLight = false;
      this._hungrySleepWarned = false;
      this._unsubAct1 = null;
    }

    // ==================== 房间几何与布局声明 ====================

    getDefaultSpawn() {
      return { x: 200, y: 152, dir: 0 };
    }

    getBounds() {
      return { x: 16, y: 74, w: 368, h: 130 };
    }

    getColliders() {
      const cols = [
        // 双人床
        { x: 24, y: 82, w: 64, h: 44 },
        // 床头柜
        { x: 98, y: 78, w: 20, h: 18 },
        // 旧衣柜
        { x: 22, y: 166, w: 26, h: 26 },
        // 智能书桌
        { x: 288, y: 72, w: 60, h: 24 },
        // 书桌椅
        { x: 310, y: 100, w: 16, h: 12 },
        // 盆栽绿植
        { x: 360, y: 80, w: 16, h: 14 },
        // 送餐机器人（随位置同步）
        {
          x: Math.round(this.robotX) + 2,
          y: Math.round(this.robotY) + 12,
          w: 18,
          h: 13,
        },
      ];
      return cols;
    }

    getDoors() {
      return [
        {
          id: "bedroom_door",
          label: "卧室门",
          rect: { x: 176, y: 198, w: 48, h: 18 },
          anchor: { x: 200, y: 202 },
          targetRoom: "living_kitchen",
          spawnPos: { x: 64, y: 92, dir: 0 },
          walkTrigger: false,
          lockedCheck: (state) => {
            if (state.act === 1 && state.power) {
              return "才刚过七点，屋里的几项晨间安排还没点完。";
            }
            if (!state.flags.hasFlashlight && !this._doorWarnedNoLight) {
              this._doorWarnedNoLight = true;
              return "门外黑得伸手不见五指。床头柜抽屉里好像压着一只旧手电。";
            }
            if (!this.engine.getScene("living_kitchen")) {
              return "推开卧室门，外面是漆黑的客厨厅。（M2 场景即将接入）";
            }
            return null;
          },
        },
      ];
    }

    getHotspots() {
      const state = this.engine ? this.engine.state : null;
      const powerOn = Boolean(state && state.power);
      const hasLight = Boolean(state && state.flags && state.flags.hasFlashlight);
      const readySleep = Boolean(
        state && typeof state.isReadyForSleep === "function" && state.isReadyForSleep()
      );

      return [
        // 窗户（第一幕点按触发中控全息晴空，第二幕由 CurtainController 优先拖拽）
        {
          id: "bedroom_window",
          label: powerOn ? "全息窗幕" : "窗帘（拖拽或点击拉动）",
          rect: { x: WINDOW_RECT.x, y: WINDOW_RECT.y, w: WINDOW_RECT.w, h: WINDOW_RECT.h },
          anchor: { x: 200, y: 74 },
          interactDist: 48,
          important: !powerOn && !(state && state.flags && state.flags.curtainOpen),
          onInteract: () => {
            if (powerOn) {
              this.engine.events.emit("act1:action", { type: "curtain" });
            }
          },
        },
        // 墙面石英挂钟
        {
          id: "bedroom_clock",
          label: "石英挂钟",
          rect: { x: 122, y: 22, w: 20, h: 20 },
          anchor: { x: 132, y: 76 },
          interactDist: 46,
          loreId: "bedroom_clock",
        },
        // 墙面风景画
        {
          id: "bedroom_poster",
          label: "风景画",
          rect: { x: 64, y: 20, w: 28, h: 32 },
          anchor: { x: 78, y: 96 },
          interactDist: 56,
          loreId: "bedroom_poster",
        },
        // 智能睡眠床（第一幕查看独白，第二幕 Day 1 入睡至 Day 2 清晨）
        {
          id: "bedroom_bed",
          label: powerOn
            ? "智能睡眠床"
            : readySleep
            ? "床（上床休息 · 推进到清晨）"
            : state && state.day === 1
            ? "床铺（入睡）"
            : "床铺",
          rect: { x: 22, y: 74, w: 68, h: 54 },
          important: Boolean(
            readySleep ||
              (!powerOn && state && state.day === 1 && state.flags && state.flags.ateMealDay1)
          ),
          onInteract: () => this._onInteractBed(),
        },
        // 床头柜（第二幕核心：拾取手电筒）
        {
          id: "bedroom_nightstand",
          label: !powerOn && !hasLight ? "床头柜（抽屉微开）" : "床头柜",
          rect: { x: 96, y: 68, w: 24, h: 28 },
          important: !powerOn && !hasLight,
          onInteract: () => this._onInteractNightstand(),
        },
        // 旧衣柜
        {
          id: "bedroom_wardrobe",
          label: "旧衣柜",
          rect: { x: 20, y: 138, w: 30, h: 56 },
          loreId: "bedroom_wardrobe",
        },
        // 智能书桌
        {
          id: "bedroom_desk",
          label: powerOn ? "智能书桌" : "熄屏书桌",
          rect: { x: 286, y: 56, w: 64, h: 40 },
          loreId: "bedroom_desk",
        },
        // 自动浇水绿植
        {
          id: "bedroom_plant",
          label: "盆栽绿植",
          rect: { x: 358, y: 62, w: 20, h: 32 },
          loreId: "bedroom_plant",
        },
        // 送餐机器人
        {
          id: "bedroom_robot",
          label: powerOn ? "送餐机器人" : "停摆的机器人",
          rect: {
            x: Math.round(this.robotX),
            y: Math.round(this.robotY),
            w: 22,
            h: 26,
          },
          loreId: "bedroom_robot",
        },
      ];
    }

    // ==================== 场景生命周期 ====================

    onEnter(spawnPos, engine) {
      if (engine) this.engine = engine;
      const state = this.engine ? this.engine.state : null;

      // 若由第一幕断电转场触发：在黑屏中点正式提交第二幕状态
      if (this._commitBlackoutOnSwap && state) {
        this._commitBlackoutOnSwap = false;
        state.act = 2;
        state.day = 1;
        state.power = false;
        state.timeLabel = "21:40";
        state.hunger = 48;
        state.flags.curtainOpen = false;
        state.flags.curtainProgress = 0;
        if (typeof state._emitChanged === "function") {
          state._emitChanged("blackout");
        }
      }

      // 若由 Day 1 入睡转场触发：在黑屏中点正式提交 Day 2 清晨状态
      let wokeUpDay2 = false;
      if (this._commitDay2OnSwap && state) {
        this._commitDay2OnSwap = false;
        this._hungrySleepWarned = false;
        state.day = 2;
        state.timeLabel = "06:30";
        state.hunger = Math.max(state.hunger - 12, 22);
        if (typeof state._emitChanged === "function") {
          state._emitChanged("day2");
        }
        this.invalidateBg();
        wokeUpDay2 = true;
      }

      // 重置临时动画状态
      this._autoCurtainTarget = null;
      this._blackoutPhase = "idle";
      this._blackoutTimer = 0;
      this._flickerElapsed = 0;
      this._flickerDarkness = 0;
      this._flickerSfxStep = 0;
      this._robotPhase = "idle";
      this._robotTimer = 0;
      this.robotX = ROBOT_HOME.x;
      this.robotY = ROBOT_HOME.y;
      if (this.curtainController) {
        this.curtainController.reset();
      }

      super.onEnter(spawnPos, engine);

      if (wokeUpDay2 && this.engine && this.engine.events) {
        this.engine.events.emit("thought:show", {
          text: "窗缝钻进一阵发凉的晨风，屋里冷得发静。去阳台和玄关看看。",
          duration: 3.6,
        });
      }

      // 订阅第一幕智能中控快捷栏事件
      if (this.engine && this.engine.events) {
        if (this._unsubAct1) this._unsubAct1();
        this._unsubAct1 = this.engine.events.on("act1:action", (payload) => {
          this._onAct1Action(payload);
        });
      }
    }

    onExit() {
      super.onExit();
      if (this._unsubAct1) {
        this._unsubAct1();
        this._unsubAct1 = null;
      }
      if (this.curtainController) {
        this.curtainController.reset();
      }
    }

    // ==================== Pass 1：静态底图一次性烘焙 ====================

    buildStaticBg(ctx) {
      const P = G.CONFIG.PAL;
      const W = this.worldW; // 400
      const H = this.worldH; // 220
      const sprites = this.engine ? this.engine.sprites : null;
      const powerOn = Boolean(this.engine && this.engine.state && this.engine.state.power);

      // 1. 房间内部底色填充
      G.Pixel.px(ctx, 0, 0, W, H, P.void);

      // 2. 背墙壁纸平铺 (x=12..388, y=10..68)
      const wallTex = sprites ? sprites.get("tex_wallpaper") : null;
      if (wallTex) {
        for (let y = 10; y < 68; y += wallTex.height) {
          for (let x = 12; x < 388; x += wallTex.width) {
            const dw = Math.min(wallTex.width, 388 - x);
            const dh = Math.min(wallTex.height, 68 - y);
            ctx.drawImage(wallTex, 0, 0, dw, dh, x, y, dw, dh);
          }
        }
      } else {
        G.Pixel.px(ctx, 12, 10, 376, 58, P.tan0);
      }

      // 顶部天花线与壁纸微暗过渡
      G.Pixel.hLine(ctx, 12, 10, 376, P.brown1);
      G.Pixel.hLine(ctx, 12, 11, 376, P.wood0);
      if (!powerOn) {
        G.Pixel.bayerRect(ctx, 12, 12, 376, 16, null, P.shadow, 0.25);
      }

      // 护墙板与踢脚线 (y=58..68)
      G.Pixel.bevelRect(ctx, 12, 58, 376, 10, P.brown2, P.wood0, P.brown0);
      G.Pixel.hLine(ctx, 12, 67, 376, P.ink);

      // 3. 暖木地板平铺 (x=12..388, y=68..208)
      const floorTex = sprites ? sprites.get("tex_wood_floor") : null;
      if (floorTex) {
        for (let y = 68; y < 208; y += floorTex.height) {
          for (let x = 12; x < 388; x += floorTex.width) {
            const dw = Math.min(floorTex.width, 388 - x);
            const dh = Math.min(floorTex.height, 208 - y);
            ctx.drawImage(floorTex, 0, 0, dw, dh, x, y, dw, dh);
          }
        }
      } else {
        G.Pixel.px(ctx, 12, 68, 376, 140, P.wood0);
      }

      // 墙角柔和 AO 阴影条
      G.Pixel.px(ctx, 12, 68, 376, 3, "rgba(11, 10, 12, 0.28)");
      G.Pixel.px(ctx, 12, 68, 3, 140, "rgba(11, 10, 12, 0.22)");
      G.Pixel.px(ctx, 385, 68, 3, 140, "rgba(11, 10, 12, 0.22)");

      // 4. 中央编织地毯 (158, 122)
      const rug = sprites ? sprites.get("tex_rug") : null;
      if (rug) {
        G.Pixel.px(ctx, 160, 124, rug.width - 2, rug.height, "rgba(11, 10, 12, 0.22)");
        ctx.drawImage(rug, 158, 122);
      }

      // 5. 静态家具脚底柔和 AO 阴影
      const ao = "rgba(11, 10, 12, 0.30)";
      G.Pixel.px(ctx, 21, 124, 70, 6, ao); // 床
      G.Pixel.px(ctx, 95, 93, 26, 5, ao); // 床头柜
      G.Pixel.px(ctx, 19, 191, 32, 5, ao); // 衣柜
      G.Pixel.px(ctx, 285, 93, 66, 5, ao); // 书桌
      G.Pixel.px(ctx, 309, 111, 18, 4, ao); // 书桌椅
      G.Pixel.px(ctx, 359, 91, 18, 4, ao); // 绿植

      // 6. 建筑切面厚墙框（上/左/右/下）
      // 顶部切面墙
      G.Pixel.bevelRect(ctx, 0, 0, W, 10, P.brown0, P.brown2, P.ink, P.ink);
      // 左侧切面墙
      G.Pixel.bevelRect(ctx, 0, 0, 12, H, P.brown0, P.brown1, P.ink, P.ink);
      // 右侧切面墙
      G.Pixel.bevelRect(ctx, W - 12, 0, 12, H, P.brown0, P.brown1, P.ink, P.ink);
      // 底部切面墙（中间留出 x=176..224 卧室门洞）
      G.Pixel.bevelRect(ctx, 0, H - 12, 176, 12, P.brown0, P.brown2, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, 224, H - 12, W - 224, 12, P.brown0, P.brown2, P.ink, P.ink);

      // 7. 底部卧室门框、门槛与门缝微光
      G.Pixel.px(ctx, 176, H - 12, 48, 12, P.brown1);
      G.Pixel.bevelRect(ctx, 174, H - 14, 4, 14, P.brown2, P.wood0, P.ink);
      G.Pixel.bevelRect(ctx, 222, H - 14, 4, 14, P.brown2, P.wood0, P.ink);
      // 门槛木条
      G.Pixel.px(ctx, 178, H - 11, 44, 4, P.brown3);
      G.Pixel.hLine(ctx, 178, H - 11, 44, P.wood1);
      // 门底缝微光
      G.Pixel.hLine(ctx, 180, H - 5, 40, powerOn ? P.amber0 : P.night3);
      G.Pixel.hLine(ctx, 182, H - 4, 36, powerOn ? P.cream0 : P.night2);
    }

    // ==================== Pass 2：动态家具与 Y-Sort 绘制 ====================

    drawDynamicProps(ctx, time, yList) {
      const sprites = this.engine ? this.engine.sprites : null;
      const state = this.engine ? this.engine.state : null;
      const powerOn = Boolean(state && state.power);

      // 1. 墙面动态物件（Y 很小，永远绘制在角色后方）
      yList.push({
        y: 10,
        draw: (wctx, camera) => {
          const camX = camera ? camera.ix : 0;
          const camY = camera ? camera.iy : 0;

          // 风景画
          const poster = sprites ? sprites.get("furn_poster") : null;
          if (poster) {
            wctx.drawImage(poster, 66 - camX, 22 - camY);
          }

          // 石英挂钟 + 实时走动的指针
          this._drawWallClock(wctx, sprites, 124 - camX, 24 - camY, time);

          // 交互窗户与双开平滑窗帘
          this._drawWindowAndCurtains(wctx, camX, camY, state, time);
        },
      });

      // 2. 床（22, 74）
      yList.push({
        y: 126,
        draw: (wctx, camera) => {
          const spr = sprites ? sprites.get("furn_bed") : null;
          if (!spr) return;
          const dx = 22 - (camera ? camera.ix : 0);
          const dy = 74 - (camera ? camera.iy : 0);
          wctx.drawImage(spr, dx, dy);

          // Day 1 满足入睡条件时：枕头与被沿泛起克制柔和的暖色呼吸微光
          if (state && typeof state.isReadyForSleep === "function" && state.isReadyForSleep()) {
            const P = G.CONFIG.PAL;
            const breath = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(time * 2.8));
            wctx.save();
            // 两只枕头上沿柔和奶油高光
            wctx.globalAlpha = breath;
            wctx.fillStyle = P.cream1;
            wctx.fillRect(dx + 8, dy + 13, 22, 1);
            wctx.fillRect(dx + 38, dy + 13, 22, 1);
            // 翻折被领暖琥珀呼吸高光边
            wctx.fillStyle = P.amber0;
            wctx.fillRect(dx + 5, dy + 24, 58, 1);
            wctx.globalAlpha = breath * 0.55;
            wctx.fillStyle = P.cream0;
            wctx.fillRect(dx + 6, dy + 25, 56, 1);
            wctx.restore();
          }
        },
      });

      // 3. 床头柜（96, 68）
      yList.push({
        y: 96,
        draw: (wctx, camera) => {
          const key = powerOn ? "furn_nightstand_on" : "furn_nightstand_off";
          const spr = sprites ? sprites.get(key) : null;
          if (!spr) return;
          const dx = 96 - (camera ? camera.ix : 0);
          const dy = 68 - (camera ? camera.iy : 0);
          wctx.drawImage(spr, dx, dy);

          // 第二幕未拿手电前：抽屉缝隙微微闪动一点暖光提示
          if (!powerOn && state && !state.flags.hasFlashlight) {
            const pulse = 0.45 + 0.55 * Math.sin(time * 3.4);
            wctx.save();
            wctx.globalAlpha = pulse;
            wctx.fillStyle = G.CONFIG.PAL.amber0;
            wctx.fillRect(dx + 10, dy + 15, 4, 1);
            wctx.fillStyle = G.CONFIG.PAL.cream1;
            wctx.fillRect(dx + 11, dy + 15, 2, 1);
            wctx.restore();
          }
        },
      });

      // 4. 旧衣柜（20, 138）
      yList.push({
        y: 192,
        draw: (wctx, camera) => {
          const spr = sprites ? sprites.get("furn_wardrobe") : null;
          if (!spr) return;
          wctx.drawImage(spr, 20 - (camera ? camera.ix : 0), 138 - (camera ? camera.iy : 0));
        },
      });

      // 5. 智能书桌（286, 56）+ 第一幕 CRT 日程动画
      yList.push({
        y: 96,
        draw: (wctx, camera) => {
          const key = powerOn ? "furn_desk_on" : "furn_desk_off";
          const spr = sprites ? sprites.get(key) : null;
          if (!spr) return;
          const dx = 286 - (camera ? camera.ix : 0);
          const dy = 56 - (camera ? camera.iy : 0);
          wctx.drawImage(spr, dx, dy);

          if (powerOn) {
            this._drawDeskCrtOverlay(wctx, dx, dy, state, time);
          }
        },
      });

      // 6. 书桌椅（308, 92）
      yList.push({
        y: 113,
        draw: (wctx, camera) => {
          const spr = sprites ? sprites.get("furn_chair") : null;
          if (!spr) return;
          wctx.drawImage(spr, 308 - (camera ? camera.ix : 0), 92 - (camera ? camera.iy : 0));
        },
      });

      // 7. 绿植（358, 62）
      yList.push({
        y: 93,
        draw: (wctx, camera) => {
          const spr = sprites ? sprites.get("furn_plant") : null;
          if (!spr) return;
          wctx.drawImage(spr, 358 - (camera ? camera.ix : 0), 62 - (camera ? camera.iy : 0));
        },
      });

      // 8. 送餐机器人（可移动）
      yList.push({
        y: Math.round(this.robotY) + 25,
        draw: (wctx, camera) => {
          const key = powerOn ? "furn_robot_on" : "furn_robot_off";
          const spr = sprites ? sprites.get(key) : null;
          if (!spr) return;
          const rx = Math.round(this.robotX) - (camera ? camera.ix : 0);
          const ry = Math.round(this.robotY) - (camera ? camera.iy : 0);
          // 柔和地面阴影
          wctx.fillStyle = "rgba(11, 10, 12, 0.32)";
          wctx.fillRect(rx + 3, ry + 23, 16, 4);
          wctx.drawImage(spr, rx, ry);

          // 第一幕指示灯轻微呼吸
          if (powerOn) {
            const blink = Math.sin(time * 4.2) > 0;
            wctx.fillStyle = blink ? G.CONFIG.PAL.cream1 : G.CONFIG.PAL.amber0;
            wctx.fillRect(rx + 10, ry + 18, 2, 2);
          }
        },
      });

      // 9. 卧室门右侧底墙的云巢壁挂智能中控面板（第一幕泛青光，第二幕黑屏离线红点）
      yList.push({
        y: 218,
        draw: (wctx, camera) => {
          const hx = 232 - (camera ? camera.ix : 0);
          const hy = 207 - (camera ? camera.iy : 0);
          this._drawWallSmartHub(wctx, hx, hy, powerOn, time);
        },
      });
    }

    /** 绘制卧室门旁底墙的智能中控面板（Act 1 青光在线 / Act 2 暗屏离线红点） */
    _drawWallSmartHub(ctx, x, y, powerOn, time) {
      const P = G.CONFIG.PAL;
      // 金属外壳边框 (22x11)
      G.Pixel.bevelRect(ctx, x, y, 22, 11, P.teal1, P.teal3, P.ink, P.ink);

      if (powerOn) {
        // 第一幕：柔和青光玻璃屏 + 动态在线状态指示条
        ctx.fillStyle = P.teal2;
        ctx.fillRect(x + 2, y + 2, 18, 7);
        ctx.fillStyle = P.teal4;
        ctx.fillRect(x + 2, y + 2, 18, 2);

        // 左上实时青色在线指示点
        const pulse = Math.sin(time * 3.6) > -0.2;
        ctx.fillStyle = pulse ? P.cream1 : P.teal6;
        ctx.fillRect(x + 4, y + 4, 2, 2);

        // 右侧微型动态托管条
        const barW = 6 + Math.round((Math.sin(time * 2.8) * 0.5 + 0.5) * 4);
        ctx.fillStyle = P.teal6;
        ctx.fillRect(x + 8, y + 4, barW, 1);
        ctx.fillStyle = P.amber0;
        ctx.fillRect(x + 8, y + 6, 8, 1);
      } else {
        // 第二幕：彻底熄灭的深色玻璃矩形 + 偶发极暗离线红点 (OFFLINE)
        ctx.fillStyle = P.void;
        ctx.fillRect(x + 2, y + 2, 18, 7);
        // 极微弱暗玻璃斜反光
        ctx.fillStyle = P.night0;
        ctx.fillRect(x + 3, y + 3, 4, 1);
        ctx.fillRect(x + 4, y + 4, 3, 1);

        // 偶发微弱离线红点（每 3.4 秒短暂亮起约 0.28 秒）
        const phase = time % 3.4;
        if (phase < 0.28) {
          ctx.fillStyle = P.rust1;
          ctx.fillRect(x + 17, y + 6, 1, 1);
        }
      }
    }

    /** 绘制墙面石英挂钟 + 持续走动的分针/秒针（即使断电也在走） */
    _drawWallClock(ctx, sprites, x, y, time) {
      const spr = sprites ? sprites.get("furn_clock") : null;
      if (spr) {
        ctx.drawImage(spr, x, y);
      }
      // 重绘干净表盘中心与动态指针
      const P = G.CONFIG.PAL;
      const cx = x + 8;
      const cy = y + 8;
      ctx.fillStyle = P.cream1;
      ctx.fillRect(x + 4, y + 4, 8, 8);

      // 慢速分针与每秒一格的石英秒针
      const secStep = Math.floor(time) * (Math.PI / 30) - Math.PI / 2;
      const minAng = time * 0.04 - Math.PI / 2;

      const mx = Math.round(cx + Math.cos(minAng) * 3);
      const my = Math.round(cy + Math.sin(minAng) * 3);
      const sx = Math.round(cx + Math.cos(secStep) * 3.5);
      const sy = Math.round(cy + Math.sin(secStep) * 3.5);

      ctx.fillStyle = P.ink;
      ctx.fillRect(cx, cy, 1, 1);
      ctx.fillRect(mx, my, 1, 1);
      ctx.fillStyle = P.rust1;
      ctx.fillRect(sx, sy, 1, 1);
    }

    /** 绘制窗户天空、窗格与按 curtainProgress 平滑滑动的双开窗帘 */
    _drawWindowAndCurtains(ctx, camX, camY, state, time) {
      const P = G.CONFIG.PAL;
      const wx = WINDOW_RECT.x - camX;
      const wy = WINDOW_RECT.y - camY;
      const ww = WINDOW_RECT.w;
      const wh = WINDOW_RECT.h;

      const powerOn = Boolean(state && state.power);
      const day = state ? state.day : 1;
      const progress =
        state && state.flags && typeof state.flags.curtainProgress === "number"
          ? G.Math.clamp(state.flags.curtainProgress, 0, 1)
          : state && state.flags && state.flags.curtainOpen
          ? 1
          : 0;

      // 1. 外窗框
      G.Pixel.bevelRect(ctx, wx - 4, wy - 3, ww + 8, wh + 7, P.brown2, P.wood1, P.brown0, P.ink);

      // 2. 窗外天空
      if (powerOn) {
        // 第一幕：云巢全息模拟晴空（断电后瞬间消失，露出真实暗夜）
        ctx.fillStyle = P.teal6;
        ctx.fillRect(wx, wy, ww, Math.floor(wh * 0.58));
        ctx.fillStyle = P.cream0;
        ctx.fillRect(wx, wy + Math.floor(wh * 0.58), ww, wh - Math.floor(wh * 0.58));
        // 模拟暖色晨阳
        ctx.fillStyle = P.cream1;
        ctx.fillRect(wx + 56, wy + 7, 10, 10);
        ctx.fillStyle = P.amber0;
        ctx.fillRect(wx + 57, wy + 8, 8, 8);
        // 远处淡色楼影
        ctx.fillStyle = P.teal4;
        ctx.fillRect(wx + 4, wy + 26, 16, 18);
        ctx.fillRect(wx + 24, wy + 22, 18, 22);
        ctx.fillRect(wx + 48, wy + 28, 24, 16);

        // 全息玻璃水平扫描线（每 2px 一道轻薄全息栅纹）
        ctx.fillStyle = "rgba(184, 214, 196, 0.16)";
        for (let sy = wy; sy < wy + wh; sy += 2) {
          ctx.fillRect(wx, sy, ww, 1);
        }
        // 缓慢下滑的一像素全息刷新微光
        const scanRow = wy + (Math.floor(time * 10) % wh);
        ctx.fillStyle = "rgba(255, 240, 207, 0.14)";
        ctx.fillRect(wx, scanRow, ww, 1);

        // 窗格左上角极克制青色状态点 + 3x5 像素 "SIM" 模拟标记（开帘后可见）
        const simBlink = Math.sin(time * 3.0) > -0.35;
        ctx.fillStyle = simBlink ? P.cream1 : P.teal4;
        ctx.fillRect(wx + 12, wy + 3, 2, 2);
        ctx.fillStyle = "rgba(255, 240, 207, 0.72)";
        // S (wx+16..18, wy+2..6)
        ctx.fillRect(wx + 16, wy + 2, 3, 1);
        ctx.fillRect(wx + 16, wy + 3, 1, 1);
        ctx.fillRect(wx + 16, wy + 4, 3, 1);
        ctx.fillRect(wx + 18, wy + 5, 1, 1);
        ctx.fillRect(wx + 16, wy + 6, 3, 1);
        // I (wx+20, wy+2..6)
        ctx.fillRect(wx + 20, wy + 2, 1, 5);
        // M (wx+22..26, wy+2..6)
        ctx.fillRect(wx + 22, wy + 2, 1, 5);
        ctx.fillRect(wx + 23, wy + 3, 1, 1);
        ctx.fillRect(wx + 24, wy + 4, 1, 1);
        ctx.fillRect(wx + 25, wy + 3, 1, 1);
        ctx.fillRect(wx + 26, wy + 2, 1, 5);
      } else if (day >= 2) {
        // 第二天清晨微灰蓝天 + 淡青晨曦地平线
        ctx.fillStyle = P.night3;
        ctx.fillRect(wx, wy, ww, Math.floor(wh * 0.42));
        ctx.fillStyle = P.night4;
        ctx.fillRect(wx, wy + Math.floor(wh * 0.42), ww, Math.floor(wh * 0.30));
        ctx.fillStyle = P.teal6;
        ctx.fillRect(wx, wy + Math.floor(wh * 0.72), ww, wh - Math.floor(wh * 0.72));
        ctx.fillStyle = P.night1;
        ctx.fillRect(wx + 6, wy + 26, 16, 18);
        ctx.fillRect(wx + 26, wy + 22, 20, 22);
        ctx.fillRect(wx + 52, wy + 28, 22, 16);
      } else {
        // 第二幕断电之夜：深蓝夜空 + 弯月 + 熄灭楼宇
        ctx.fillStyle = P.night0;
        ctx.fillRect(wx, wy, ww, Math.floor(wh * 0.52));
        ctx.fillStyle = P.night1;
        ctx.fillRect(wx, wy + Math.floor(wh * 0.52), ww, wh - Math.floor(wh * 0.52));
        // 弯月
        ctx.fillStyle = P.cream1;
        ctx.fillRect(wx + 56, wy + 6, 7, 7);
        ctx.fillStyle = P.night0;
        ctx.fillRect(wx + 58, wy + 6, 5, 5);
        // 极克制星点
        const twinkle = Math.sin(time * 2.2) > 0 ? P.cream1 : P.night4;
        ctx.fillStyle = twinkle;
        ctx.fillRect(wx + 14, wy + 8, 1, 1);
        ctx.fillRect(wx + 34, wy + 12, 1, 1);
        ctx.fillRect(wx + 46, wy + 7, 1, 1);
        // 熄灭的城市剪影
        ctx.fillStyle = P.ink;
        ctx.fillRect(wx + 4, wy + 26, 18, 18);
        ctx.fillRect(wx + 24, wy + 21, 18, 23);
        ctx.fillRect(wx + 46, wy + 27, 28, 17);
      }

      // 3. 窗格十字木条
      ctx.fillStyle = P.brown1;
      ctx.fillRect(wx + Math.floor(ww / 2) - 1, wy, 2, wh);
      ctx.fillRect(wx, wy + 22, ww, 2);

      // 4. 左右双开滑动布帘（progress=0 合拢于中线，progress=1 退至两侧）
      const halfW = ww / 2;
      const minPanelW = 9;
      const panelW = Math.round(G.Math.lerp(halfW, minPanelW, progress));

      // 左帘
      G.Pixel.bevelRect(ctx, wx - 2, wy - 2, panelW + 2, wh + 4, P.teal2, P.teal4, P.teal1, P.ink);
      for (let fx = wx + 2; fx < wx + panelW - 2; fx += 5) {
        G.Pixel.vLine(ctx, fx, wy, wh, P.teal3);
      }
      // 右帘
      const rx = wx + ww - panelW;
      G.Pixel.bevelRect(ctx, rx, wy - 2, panelW + 2, wh + 4, P.teal2, P.teal4, P.teal1, P.ink);
      for (let fx = rx + 3; fx < wx + ww - 1; fx += 5) {
        G.Pixel.vLine(ctx, fx, wy, wh, P.teal3);
      }

      // 5. 顶部窗帘杆、右侧拉绳与窗台板
      G.Pixel.px(ctx, wx - 6, wy - 4, ww + 12, 2, P.brown3);
      G.Pixel.px(ctx, wx - 7, wy - 5, 2, 4, P.amber0);
      G.Pixel.px(ctx, wx + ww + 5, wy - 5, 2, 4, P.amber0);
      // 垂落拉绳（便于直觉理解可拉动）
      G.Pixel.vLine(ctx, wx + ww + 3, wy - 1, 24, P.tan0);
      G.Pixel.px(ctx, wx + ww + 2, wy + 22, 3, 3, P.amber0);
      // 窗台板
      G.Pixel.bevelRect(ctx, wx - 6, wy + wh + 2, ww + 12, 4, P.brown3, P.wood1, P.brown1, P.ink);
    }

    /** 第一幕书桌显示器上的 CRT“旧世界智能日程”微动画 */
    _drawDeskCrtOverlay(ctx, dx, dy, state, time) {
      const P = G.CONFIG.PAL;
      const sx = dx + 16;
      const sy = dy + 3;
      const watched = Boolean(state && state.flags && state.flags.act1VideoWatched);

      if (watched) {
        // 激活“今日简报”后的动态波形与滚动日程条
        ctx.fillStyle = P.teal1;
        ctx.fillRect(sx, sy, 30, 14);
        const scanY = sy + (Math.floor(time * 12) % 14);
        ctx.fillStyle = P.teal3;
        ctx.fillRect(sx, scanY, 30, 1);

        // 左侧天气太阳小图标
        ctx.fillStyle = P.amber0;
        ctx.fillRect(sx + 2, sy + 2, 5, 5);
        ctx.fillStyle = P.cream1;
        ctx.fillRect(sx + 3, sy + 3, 3, 3);

        // 右侧跳动的日程进度条
        const bars = [14, 18, 12];
        for (let i = 0; i < bars.length; i++) {
          const w = Math.max(4, Math.round(bars[i] + Math.sin(time * 3.5 + i * 1.6) * 3));
          ctx.fillStyle = i === 1 ? P.amber0 : P.teal6;
          ctx.fillRect(sx + 9, sy + 2 + i * 4, w, 2);
        }
      } else {
        // 待机呼吸小光标
        if (Math.sin(time * 3.0) > 0) {
          ctx.fillStyle = P.cream1;
          ctx.fillRect(sx + 13, sy + 13, 3, 1);
        }
      }
    }

    // ==================== Pass 4：光照与冷月光梯形光束 ====================

    getAmbientColor(state) {
      if (!state || state.power) {
        if (this._flickerDarkness > 0.01) {
          const alpha = G.Math.clamp(0.08 + this._flickerDarkness * 0.89, 0.08, 0.97);
          return "rgba(8, 10, 14, " + alpha.toFixed(3) + ")";
        }
        return "rgba(24, 14, 8, 0.08)";
      }
      if (state.day >= 2) {
        return "rgba(20, 32, 48, 0.50)";
      }
      return "rgba(10, 18, 28, 0.85)";
    }

    getLights(state, time) {
      const lights = super.getLights(state, time);
      if (!state) return lights;

      const progress =
        state.flags && typeof state.flags.curtainProgress === "number"
          ? G.Math.clamp(state.flags.curtainProgress, 0, 1)
          : state.flags && state.flags.curtainOpen
          ? 1
          : 0;

      if (state.power) {
        // 断电前三次电压闪烁时，同步骤降室内所有通电光源强度，使整个房间瞬间暗灭并回弹
        const powerMul =
          this._flickerDarkness > 0.01
            ? Math.max(0.04, 1 - this._flickerDarkness * 0.96)
            : 1.0;

        // 第一幕通电：床头台灯暖光 + 书桌青光 + 窗外晨光
        lights.push({
          type: "point",
          x: 108,
          y: 74,
          radius: 76,
          intensity: 0.72 * powerMul,
          tint: "warm",
          glowAlpha: 0.16 * powerMul,
          bloom: powerMul > 0.25,
          bloomAlpha: 0.35 * powerMul,
        });
        lights.push({
          type: "point",
          x: 318,
          y: 66,
          radius: 68,
          intensity: 0.65 * powerMul,
          tint: "cool",
          glowAlpha: 0.14 * powerMul,
          bloom: powerMul > 0.25,
          bloomAlpha: 0.32 * powerMul,
        });
        // 门旁壁挂智能中控面板的柔和青色指示光
        lights.push({
          type: "point",
          x: 243,
          y: 211,
          radius: 34,
          intensity: 0.42 * powerMul,
          tint: "cool",
          glowAlpha: 0.14 * powerMul,
          bloom: powerMul > 0.25,
          bloomAlpha: 0.22 * powerMul,
        });
        if (progress > 0.05) {
          const hwTop = 36 * progress;
          const hwBot = 54 * progress;
          lights.push({
            type: "polygon",
            points: [
              { x: 200 - hwTop, y: 58 },
              { x: 200 + hwTop, y: 58 },
              { x: 200 + hwBot, y: 170 },
              { x: 200 - hwBot, y: 170 },
            ],
            intensity: 0.65 * progress * powerMul,
            color: G.CONFIG.PAL.cream0,
            glowAlpha: 0.13 * progress * powerMul,
            bloom: powerMul > 0.25,
            bloomAlpha: 0.28 * progress * powerMul,
          });
        }
      } else {
        // 第二幕断电之夜：随 curtainProgress 缩放的冷月光梯形光束
        if (progress > 0.04) {
          const hwTop = 38 * progress;
          const hwBot = 58 * progress;
          lights.push({
            type: "polygon",
            points: [
              { x: 200 - hwTop, y: 56 },
              { x: 200 + hwTop, y: 56 },
              { x: 200 + hwBot, y: 180 },
              { x: 200 - hwBot, y: 180 },
            ],
            intensity: 0.86 * progress,
            color: G.CONFIG.PAL.night4,
            glowAlpha: 0.16 * progress,
            bloom: true,
            bloomAlpha: 0.42 * progress,
          });
          lights.push({
            type: "point",
            x: 200,
            y: 38,
            radius: 30 + 34 * progress,
            intensity: 0.55 * progress,
            tint: "cool",
            glowAlpha: 0.12 * progress,
          });
        }

        // Day 1 满足入睡条件时：床铺枕被边缘透出柔和暖色呼吸微光，便于夜色中一眼辨认
        if (typeof state.isReadyForSleep === "function" && state.isReadyForSleep()) {
          const sleepPulse = 0.5 + 0.5 * Math.sin(time * 2.8);
          lights.push({
            type: "point",
            x: 56,
            y: 98,
            radius: 38,
            intensity: 0.24 + 0.1 * sleepPulse,
            tint: "warm",
            glowAlpha: 0.08 + 0.04 * sleepPulse,
          });
        }

        // 卧室门缝微弱冷光
        lights.push({
          type: "point",
          x: 200,
          y: 210,
          radius: 34,
          intensity: 0.24,
          tint: "cool",
          glowAlpha: 0.06,
        });
      }

      return lights;
    }

    // ==================== 每帧更新：动效、粒子与断电序列 ====================

    onSceneUpdate(dt) {
      if (!this.engine || !this.engine.state) return;
      const state = this.engine.state;

      // 1. 第一幕电动窗帘平滑自动滑开
      if (this._autoCurtainTarget !== null) {
        const cur = state.flags.curtainProgress || 0;
        const next = G.Math.lerp(cur, this._autoCurtainTarget, 1 - Math.exp(-5.5 * dt));
        state.flags.curtainProgress = Math.abs(next - this._autoCurtainTarget) < 0.01 ? this._autoCurtainTarget : next;
        state.flags.curtainOpen = state.flags.curtainProgress > 0.65;
        if (state.flags.curtainProgress === this._autoCurtainTarget) {
          this._autoCurtainTarget = null;
        }
      }

      // 2. 第一幕送餐机器人滑行动画
      this._updateRobotAnim(dt, state);

      // 3. 第一幕三项动作完成后自动触发断电序列
      this._updateBlackoutSequence(dt, state);

      // 4. 窗光微尘持续缓慢飘浮
      const progress = state.flags ? state.flags.curtainProgress || 0 : 0;
      if (progress > 0.2 && this.engine.particles) {
        this._dustTimer += dt;
        if (this._dustTimer >= 0.48) {
          this._dustTimer = 0;
          const depth = Math.random();
          const halfW = (24 + depth * 30) * progress;
          this.engine.particles.emit("dustMote", {
            x: 200 + (Math.random() - 0.5) * halfW * 2,
            y: 66 + depth * 102,
            color: state.power
              ? G.CONFIG.PAL.cream1
              : Math.random() < 0.45
              ? G.CONFIG.PAL.cream1
              : G.CONFIG.PAL.night4,
            alpha: state.power ? 0.48 : 0.62,
          });
        }
      }
    }

    /** 计算第一幕送餐机器人抵达玩家身侧的动态停靠点（不穿墙、不重叠角色） */
    _getRobotServeTarget() {
      if (!this.player) {
        return { x: ROBOT_SERVE.x, y: ROBOT_SERVE.y };
      }
      const b = this.getBounds();
      const px = this.player.x;
      const py = this.player.y;

      // 优先停在玩家身侧 ~24px 处；靠近右墙时绕到左侧，靠近左墙时绕到右侧
      let side = 1;
      if (px > b.x + b.w - 48) {
        side = -1;
      } else if (px < b.x + 56) {
        side = 1;
      } else {
        side = this.robotX + 11 < px - 8 ? -1 : 1;
      }

      const tx = G.Math.clamp(px + side * 24 - 11, b.x + 4, b.x + b.w - 26);
      const ty = G.Math.clamp(py - 22, b.y - 6, b.y + b.h - 26);
      return { x: tx, y: ty };
    }

    /** 更新第一幕送餐机器人滑向玩家身侧再返航的动画 */
    _updateRobotAnim(dt, state) {
      if (this._robotPhase === "idle") return;
      const speed = 115;

      if (this._robotPhase === "to_bed") {
        const target = this._getRobotServeTarget();
        const dx = target.x - this.robotX;
        const dy = target.y - this.robotY;
        const d = Math.hypot(dx, dy);
        if (d <= 3) {
          this.robotX = target.x;
          this.robotY = target.y;
          this._robotPhase = "serving";
          this._robotTimer = 0.65;
          // 抵达玩家身侧：饱腹度升至 95 并冒出热气粒子
          state.hunger = 95;
          if (typeof state._emitChanged === "function") {
            state._emitChanged("act1:breakfast");
          }
          if (this.engine.particles) {
            this.engine.particles.emit("steam", {
              x: this.robotX + 11,
              y: this.robotY + 2,
              count: 6,
              spreadX: 8,
            });
          }
        } else {
          this.robotX += (dx / d) * speed * dt;
          this.robotY += (dy / d) * speed * dt;
        }
      } else if (this._robotPhase === "serving") {
        this._robotTimer -= dt;
        if (this._robotTimer <= 0) {
          this._robotPhase = "return";
        }
      } else if (this._robotPhase === "return") {
        const dx = ROBOT_HOME.x - this.robotX;
        const dy = ROBOT_HOME.y - this.robotY;
        const d = Math.hypot(dx, dy);
        if (d <= 2) {
          this.robotX = ROBOT_HOME.x;
          this.robotY = ROBOT_HOME.y;
          this._robotPhase = "idle";
        } else {
          this.robotX += (dx / d) * speed * dt;
          this.robotY += (dy / d) * speed * dt;
        }
      }
    }

    /** 检查并推进第一幕到第二幕的四拍断电序列（3s 静候 -> 3 次暗屏闪烁 -> 故障电火花 -> 停摆总结黑屏） */
    _updateBlackoutSequence(dt, state) {
      if (state.act !== 1 || !state.power) return;

      const f = state.flags;
      const allDone = Boolean(
        f.act1CurtainDone && f.act1BreakfastDone && f.act1VideoWatched
      );

      // Beat 1：平静延迟 3.0s，让玩家短暂沉浸于 AI 托管卧室的顺滑秩序
      if (this._blackoutPhase === "idle" && allDone) {
        this._blackoutPhase = "countdown";
        this._blackoutTimer = 3.0;
        this._flickerElapsed = 0;
        this._flickerDarkness = 0;
        this._flickerSfxStep = 0;
        return;
      }

      if (this._blackoutPhase === "countdown") {
        this._blackoutTimer -= dt;
        if (this._blackoutTimer <= 0) {
          this._blackoutPhase = "flicker";
          this._blackoutTimer = 1.35;
          this._flickerElapsed = 0;
          this._flickerDarkness = 0;
          this._flickerSfxStep = 0;
        }
        return;
      }

      // Beat 2：1.35s 内连续 3 次剧烈暗屏电压闪烁（0.00-0.16s / 0.38-0.58s / 0.85-1.25s）
      if (this._blackoutPhase === "flicker") {
        this._flickerElapsed += dt;
        this._blackoutTimer -= dt;
        const t = this._flickerElapsed;

        if (t >= 0.0 && t < 0.16) {
          if (this._flickerSfxStep < 1) {
            this._flickerSfxStep = 1;
            this.engine.events.emit("audio:sfx", { id: "click" });
          }
          this._flickerDarkness = 0.88;
        } else if (t >= 0.38 && t < 0.58) {
          if (this._flickerSfxStep < 2) {
            this._flickerSfxStep = 2;
            this.engine.events.emit("audio:sfx", { id: "click" });
          }
          this._flickerDarkness = 0.93;
        } else if (t >= 0.85 && t < 1.25) {
          if (this._flickerSfxStep < 3) {
            this._flickerSfxStep = 3;
            this.engine.events.emit("audio:sfx", { id: "click" });
          }
          this._flickerDarkness = 0.97;
        } else {
          this._flickerDarkness = 0;
        }

        if (this._blackoutTimer <= 0) {
          // Beat 3：0.65s 像素撕裂故障 + 断电下坠音 + 书桌/机器人电火花爆发
          this._blackoutPhase = "glitch";
          this._blackoutTimer = 0.65;
          this._flickerDarkness = 0.58;
          this.engine.events.emit("fx:glitch", { intensity: 1.0, duration: 0.85 });
          this.engine.events.emit("audio:sfx", { id: "blackout" });
          this.engine.events.emit("thought:show", {
            text: "……灯怎么闪了？电源——",
            duration: 1.2,
          });
          if (this.engine.particles) {
            this.engine.particles.emit("spark", {
              x: 318,
              y: 66,
              count: 22,
              spreadX: 16,
              spreadY: 8,
              color: G.CONFIG.PAL.orange1,
            });
            this.engine.particles.emit("spark", {
              x: this.robotX + 11,
              y: this.robotY + 12,
              count: 16,
              spreadX: 10,
              spreadY: 8,
              color: G.CONFIG.PAL.amber0,
            });
          }
        }
        return;
      }

      // Beat 4：切入第二幕黑屏停摆总结
      if (this._blackoutPhase === "glitch") {
        this._blackoutTimer -= dt;
        if (this._blackoutTimer <= 0) {
          this._blackoutPhase = "switching";
          this._flickerDarkness = 0;
          this._commitBlackoutOnSwap = true;
          this.engine.switchScene("bedroom", {
            fadeOutDuration: 0.42,
            fadeInDuration: 0.65,
            transitionText: {
              title: "第二幕 · 停摆第四天",
              lines: [
                "整整九十六个小时。没有电，没有网，玻璃窗外再也没响起过配送无人机的嗡声。",
                "头两天靠最后两盒代餐糊弄过去，昨晚连盒底沾的那点残粉都兑着凉水喝干了。",
                "屋里彻底安静下来。现在，每件事都得靠自己的手。",
              ],
              duration: 5.2,
            },
          });
        }
      }
    }

    // ==================== 交互处理 ====================

    /** 响应第一幕 HUD“智能中控”的 3 个快捷操作 */
    _onAct1Action(payload) {
      if (!this.engine || !this.engine.state) return;
      const state = this.engine.state;
      if (state.act !== 1 || !state.power) return;

      const type = payload && payload.type;
      if (type === "curtain") {
        state.flags.act1CurtainDone = true;
        this._autoCurtainTarget = 1;
        this.engine.events.emit("thought:show", {
          text: "电机轻响一声，窗帘滑到两侧。模拟晴空亮起来，亮度刚好不刺眼。",
          duration: 2.8,
        });
      } else if (type === "breakfast") {
        state.flags.act1BreakfastDone = true;
        if (this._robotPhase === "idle") {
          this._robotPhase = "to_bed";
        } else {
          state.hunger = 95;
        }
        this.engine.events.emit("thought:show", {
          text: "送餐机无声滑到脚边，温热代餐按昨夜睡眠数据配好了克数。",
          duration: 2.8,
        });
      } else if (type === "video") {
        state.flags.act1VideoWatched = true;
        this.engine.events.emit("thought:show", {
          text: "日程条跳出一行绿字：今日无须外出，一切由云端照常代办。",
          duration: 2.8,
        });
      }
    }

    /** 床铺交互：第一幕独白 / Day 1 夜晚入睡推进至 Day 2 清晨 / Day 2 独白与提示 */
    _onInteractBed() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      // 第一幕通电：保留原有文学独白
      if (state.power) {
        events.emit("monologue:open", { loreId: "bedroom_bed" });
        return;
      }

      // 第二幕 Day 1 夜晚：检查饱腹度后入睡推进至第二天清晨
      if (state.day === 1) {
        if (!state.flags.ateMealDay1 && state.hunger < 60 && !this._hungrySleepWarned) {
          this._hungrySleepWarned = true;
          events.emit("audio:sfx", { id: "click" });
          events.emit("thought:show", {
            text: "胃里空得发慌，躺下也睡不踏实，去厨房弄口热的吧。（再点一次床也能硬睡）",
            duration: 3.8,
          });
          return;
        }

        events.emit("audio:sfx", { id: "click" });
        this._commitDay2OnSwap = true;
        this.engine.switchScene("bedroom", {
          fadeOutDuration: 0.55,
          fadeInDuration: 0.7,
          transitionText: {
            title: "停摆第五天 · 清晨",
            lines: [
              "六点半。窗玻璃泛出一点发灰的亮色，屋里的指示灯依然全黑着。",
              "不能再等信号恢复了。今天得想办法走出这栋楼。",
            ],
            duration: 3.4,
          },
        });
        return;
      }

      // 第二幕 Day 2 清晨：首次打开床铺独白，已读则提醒出发
      if (!state.isLoreRead("bedroom_bed")) {
        events.emit("monologue:open", { loreId: "bedroom_bed" });
      } else {
        events.emit("thought:show", {
          text: "天都透亮了，再赖在床上也等不来电。",
          duration: 2.4,
        });
      }
    }

    /** 床头柜点击交互：第二幕拾取手电筒并自动装备 */
    _onInteractNightstand() {
      const state = this.engine.state;
      const events = this.engine.events;
      if (!state || !events) return;

      if (state.power) {
        events.emit("thought:show", {
          text: "床头灯把墙照得暖黄。抽屉深处压着只落灰的老手电，平常根本用不着。",
          duration: 2.6,
        });
        return;
      }

      if (!state.flags.hasFlashlight) {
        state.flags.hasFlashlight = true;
        state.addItem({
          id: "flashlight",
          name: "手电筒",
          icon: "flashlight",
          count: 1,
        });
        state.equipped = "flashlight";
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text: "抽屉里摸出那只铝合金手电，滚花筒身凉冰冰的。咔哒按响尾键，白光一下扎进暗处。",
          duration: 3.6,
        });
      } else {
        events.emit("thought:show", {
          text: "抽屉里空了，指尖蹭过底板，只沾起一层细灰。",
          duration: 2.0,
        });
      }
    }

    // ==================== 场景内直接拖拽与测试快捷键 ====================

    onPointerDownWorld(wx, wy, e) {
      if (this.curtainController && this.curtainController.onPointerDown(wx, wy, e)) {
        return true;
      }
      return false;
    }

    onPointerMoveWorld(wx, wy, e) {
      if (this.curtainController && this.curtainController.onPointerMove(wx, wy, e)) {
        return true;
      }
      return false;
    }

    onPointerUpWorld(wx, wy, wasDrag, e) {
      if (
        this.curtainController &&
        this.curtainController.onPointerUp(wx, wy, wasDrag, e)
      ) {
        return true;
      }
      return false;
    }

    /** 隐蔽开发快捷键 F9：快速切换第一幕通电 / 第二幕断电夜，便于测试 */
    onKeyDown(code) {
      if (code !== "F9" || !this.engine || !this.engine.state) return;
      const state = this.engine.state;
      if (state.power) {
        state.act = 2;
        state.day = 1;
        state.power = false;
        state.timeLabel = "21:40";
        state.hunger = 48;
        state.flags.curtainOpen = false;
        state.flags.curtainProgress = 0;
        this.engine.events.emit("fx:glitch", { intensity: 0.9, duration: 0.45 });
      } else {
        state.act = 1;
        state.day = 1;
        state.power = true;
        state.timeLabel = "07:00";
        state.hunger = 75;
        state.flags.act1CurtainDone = false;
        state.flags.act1BreakfastDone = false;
        state.flags.act1VideoWatched = false;
        state.flags.curtainOpen = false;
        state.flags.curtainProgress = 0;
      }
      this._blackoutPhase = "idle";
      this._blackoutTimer = 0;
      this._flickerElapsed = 0;
      this._flickerDarkness = 0;
      this._flickerSfxStep = 0;
      this._autoCurtainTarget = null;
      this.invalidateBg();
    }
  }

  G.SceneBedroom = SceneBedroom;
})(window.G = window.G || {});
