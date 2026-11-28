/* ============================================================
   06_scenes/scene_balcony.js
   室外半开放场景：阳台（G.SceneBalcony extends G.RoomScene）
   - 世界尺寸：360 x 176（居中于 480 x 270 视口，呈微缩切面）
   - 上半区：熄灭的城市像素天际线（夜空星点 + 极少暖窗 / Day 2 雾青晨曦）
   - 中下区：金属栏杆、水泥地砖、静止空调外机、晾衣架旧衬衫、右侧邻居隔板与垂吊篮
   - 道德抉择闭环：Day 1 可分享稀缺热食给隔板后老人；Day 2 清晨回报一字螺丝刀与感谢纸条
   ============================================================ */
(function (G) {
  "use strict";

  // 城市天际线建筑剪影定义（确定性像素构图，零随机抖动）
  const SKYLINE_BUILDINGS = [
    { x: 14, w: 28, h: 30 },
    { x: 46, w: 22, h: 42 },
    { x: 72, w: 34, h: 26 },
    { x: 110, w: 26, h: 46 },
    { x: 140, w: 30, h: 34 },
    { x: 174, w: 24, h: 48 },
    { x: 202, w: 36, h: 32 },
    { x: 242, w: 28, h: 44 },
    { x: 274, w: 32, h: 28 },
    { x: 310, w: 36, h: 38 },
  ];

  // 夜空星点坐标
  const NIGHT_STARS = [
    { x: 28, y: 12 },
    { x: 64, y: 18 },
    { x: 96, y: 11 },
    { x: 132, y: 16 },
    { x: 164, y: 10 },
    { x: 212, y: 14 },
    { x: 248, y: 11 },
    { x: 286, y: 17 },
    { x: 322, y: 12 },
    { x: 186, y: 22 },
  ];

  // 停电夜里全城仅存的 4 格微弱暖窗
  const LIT_WINDOWS = [
    { x: 54, y: 40 },
    { x: 120, y: 34 },
    { x: 183, y: 38 },
    { x: 254, y: 44 },
  ];

  // 右侧邻居隔板垂吊篮基准世界坐标（供绘制、视觉波纹与求助气泡锚点共用）
  const BASKET_X = 290;
  const BASKET_Y = 96;

  class SceneBalcony extends G.RoomScene {
    constructor(engine) {
      super(engine, "balcony", "阳台", "BALCONY", 360, 176);
      this._windTimer = 0;
      this._entryPleaTimer = -1;
      this._entryPleaSent = false;
      this._basketPulse = 0;
    }

    onEnter(spawnPos, engine) {
      super.onEnter(spawnPos, engine);
      this._basketPulse = 0;

      const state = this.engine ? this.engine.state : null;
      const flags = state && state.flags ? state.flags : {};
      // Day 1 尚未交出热食时，进入阳台后 0.35s 立刻从垂吊篮处发出求助信号
      if (state && state.day === 1 && !flags.neighborFed) {
        this._entryPleaTimer = 0.35;
        this._entryPleaSent = false;
      } else {
        this._entryPleaTimer = -1;
        this._entryPleaSent = true;
      }
    }

    // ==================== 房间几何与布局声明 ====================

    getDefaultSpawn() {
      return { x: 180, y: 146, dir: 1 };
    }

    getBounds() {
      return { x: 16, y: 86, w: 290, h: 72 };
    }

    getColliders() {
      return [
        // 左侧空调外机
        { x: 20, y: 90, w: 34, h: 16 },
        // 晾衣架
        { x: 90, y: 102, w: 32, h: 12 },
      ];
    }

    getDoors() {
      return [
        {
          id: "balcony_to_lk",
          label: "返回客厨厅",
          rect: { x: 150, y: 148, w: 60, h: 20 },
          anchor: { x: 180, y: 154 },
          targetRoom: "living_kitchen",
          spawnPos: { x: 566, y: 92, dir: 0 },
          walkTrigger: false,
        },
      ];
    }

    getHotspots() {
      const state = this.engine ? this.engine.state : null;
      const flags = state && state.flags ? state.flags : {};
      const day = state ? state.day : 1;

      const basketImportant =
        (day < 2 && !flags.neighborFed) ||
        (day >= 2 && Boolean(flags.neighborFed) && !flags.neighborToolTaken);

      let basketLabel = "邻居隔板与垂吊篮";
      if (day >= 2) {
        if (flags.neighborFed && !flags.neighborToolTaken) {
          basketLabel = "垂吊篮（留有工具与纸条）";
        } else if (flags.neighborFed) {
          basketLabel = "空垂吊篮";
        } else {
          basketLabel = "邻居隔板";
        }
      } else if (flags.neighborFed) {
        basketLabel = "垂吊篮（已送出热食）";
      }

      return [
        // 核心互动：右侧邻居隔板与垂吊篮
        {
          id: "neighbor_basket",
          label: basketLabel,
          rect: { x: 288, y: 84, w: 46, h: 52 },
          anchor: { x: 292, y: 118 },
          interactDist: 54,
          important: basketImportant,
          onInteract: () => this._onInteractNeighborBasket(),
        },
        // 3 处阳台文学观察热点
        {
          id: "balcony_skyline",
          label: day >= 2 ? "晨雾中的城市天际线" : "熄灭的城市天际线",
          rect: { x: 140, y: 12, w: 152, h: 66 },
          anchor: { x: 216, y: 86 },
          interactDist: 56,
          loreId: "balcony_skyline",
        },
        {
          id: "balcony_ac",
          label: "静止的空调外机",
          rect: { x: 20, y: 82, w: 34, h: 24 },
          anchor: { x: 37, y: 108 },
          loreId: "balcony_ac",
        },
        {
          id: "balcony_rack",
          label: "晾衣架上的旧衬衫",
          rect: { x: 88, y: 86, w: 36, h: 28 },
          anchor: { x: 106, y: 114 },
          loreId: "balcony_rack",
        },
      ];
    }

    // ==================== 邻居道德抉择交互逻辑 ====================

    /** 从垂吊篮位置发送 Day 1 邻居求助信号（叩击声 + 同心波纹 + 锚定吊篮气泡） */
    _emitNeighborPlea() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      this._entryPleaTimer = -1;
      this._entryPleaSent = true;
      this._basketPulse = 2.6;
      state.flags.neighborMet = true;

      events.emit("audio:sfx", { id: "knock" });
      events.emit("thought:show", {
        text: "隔板那头先是两声压得很低的干咳：‘小伙子，在家吗？自动送餐和床头呼叫器断了四天了……我屋里实在没嚼的了，你那儿……方便匀一口热的吗？’",
        duration: 5.4,
        worldPos: { x: BASKET_X + 11, y: BASKET_Y - 4 },
      });
    }

    _onInteractNeighborBasket() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      const flags = state.flags;

      // Day 2 清晨逻辑
      if (state.day >= 2) {
        if (flags.neighborFed && !flags.neighborToolTaken) {
          flags.neighborToolTaken = true;
          state.addItem({ id: "screwdriver", name: "一字螺丝刀", icon: "screwdriver", count: 1 });
          events.emit("audio:sfx", { id: "click" });
          events.emit("monologue:open", { loreId: "balcony_neighbor_note" });
          return;
        }
        if (flags.neighborFed && flags.neighborToolTaken) {
          events.emit("thought:show", {
            text: "空竹篮挂在麻绳底端，被晨风吹得轻轻打转。",
            duration: 2.6,
          });
          return;
        }
        events.emit("thought:show", {
          text: "隔板那头静悄悄的，垂下来的麻绳已经收了回去。",
          duration: 2.8,
        });
        return;
      }

      // Day 1 断电之夜逻辑
      if (flags.neighborFed) {
        events.emit("thought:show", {
          text: "隔板那边传来轻轻放碗的声响，老人低声念叨了句‘趁热喝一口’，屋里慢慢静了下去。",
          duration: 3.8,
        });
        return;
      }

      // 防止盲目误交：若尚未听过求助（例如抢在 0.35s 入场提示弹出前点击篮子），
      // 绝不直接消耗 hot_meal，先从吊篮处发出求助让玩家明确知情后再决定交付
      if (!flags.neighborMet) {
        this._emitNeighborPlea();
        return;
      }

      if (state.hasItem("hot_meal")) {
        this._entryPleaTimer = -1;
        this._entryPleaSent = true;
        state.removeItem("hot_meal", 1);
        flags.neighborFed = true;
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text: "你把烫手的罐头放进篮子，麻绳一紧，慢慢收了上去。隔板那头长舒一口气：‘哎哟，还冒着热气……谢谢你啊孩子。’",
          duration: 4.8,
        });
        if (typeof state.tryEmitSleepCue === "function") {
          state.tryEmitSleepCue(events, { queue: true });
        }
        return;
      }

      this._emitNeighborPlea();
    }

    // ==================== Pass 1：静态底图一次性烘焙 ====================

    buildStaticBg(ctx) {
      const P = G.CONFIG.PAL;
      const W = this.worldW; // 360
      const H = this.worldH; // 176
      const sprites = this.engine ? this.engine.sprites : null;
      const day = this.engine && this.engine.state ? this.engine.state.day : 1;

      // 1. 外框底色
      G.Pixel.px(ctx, 0, 0, W, H, P.void);

      // 2. 上半区城市天空与天际线 (x=10..350, y=6..66)
      if (day >= 2) {
        // Day 2 雾青晨曦（干净 Bayer 阶梯过渡）
        G.Pixel.px(ctx, 10, 6, W - 20, 22, P.night2);
        G.Pixel.bayerRect(ctx, 10, 24, W - 20, 8, null, P.night3, 0.5);
        G.Pixel.px(ctx, 10, 32, W - 20, 18, P.night3);
        G.Pixel.bayerRect(ctx, 10, 44, W - 20, 8, null, P.night4, 0.5);
        G.Pixel.px(ctx, 10, 52, W - 20, 9, P.night4);
        G.Pixel.px(ctx, 10, 61, W - 20, 5, P.cream0);

        // 柔和清晨楼宇剪影
        for (let i = 0; i < SKYLINE_BUILDINGS.length; i++) {
          const b = SKYLINE_BUILDINGS[i];
          const by = 66 - b.h;
          G.Pixel.px(ctx, b.x, by, b.w, b.h, i % 2 === 0 ? P.night1 : P.night2);
          G.Pixel.hLine(ctx, b.x, by, b.w, P.night3);
        }
      } else {
        // Day 1 断电之夜：深蓝夜空 + 弯月 + 星点 + 熄灭楼群
        G.Pixel.px(ctx, 10, 6, W - 20, 30, P.night0);
        G.Pixel.bayerRect(ctx, 10, 32, W - 20, 10, null, P.night1, 0.5);
        G.Pixel.px(ctx, 10, 42, W - 20, 24, P.night1);

        // 弯月
        G.Pixel.px(ctx, 294, 12, 8, 8, P.cream1);
        G.Pixel.px(ctx, 297, 12, 6, 6, P.night0);

        // 清晰 1x1 星点
        for (let i = 0; i < NIGHT_STARS.length; i++) {
          const s = NIGHT_STARS[i];
          G.Pixel.px(ctx, s.x, s.y, 1, 1, i % 3 === 0 ? P.cream1 : P.night4);
        }

        // 漆黑公寓楼群轮廓
        for (let i = 0; i < SKYLINE_BUILDINGS.length; i++) {
          const b = SKYLINE_BUILDINGS[i];
          const by = 66 - b.h;
          G.Pixel.px(ctx, b.x, by, b.w, b.h, P.ink);
          G.Pixel.hLine(ctx, b.x, by, b.w, P.night0);
        }

        // 全城仅存的 4 格微弱暖窗
        for (let i = 0; i < LIT_WINDOWS.length; i++) {
          const lw = LIT_WINDOWS[i];
          G.Pixel.px(ctx, lw.x, lw.y, 2, 2, i % 2 === 0 ? P.amber0 : P.orange0);
        }
      }

      // 3. 金属栏杆与低矮混凝土护沿 (y=66..78)
      G.Pixel.px(ctx, 10, 66, 302, 2, P.ink);
      G.Pixel.hLine(ctx, 10, 66, 302, P.teal6);
      G.Pixel.hLine(ctx, 10, 72, 302, P.teal3);
      for (let rx = 14; rx <= 306; rx += 10) {
        G.Pixel.vLine(ctx, rx, 67, 9, P.ink);
        G.Pixel.vLine(ctx, rx + 1, 67, 9, P.teal4);
      }
      // 栏杆底部水泥台沿
      G.Pixel.bevelRect(ctx, 10, 75, 300, 4, P.night3, P.night4, P.night1, P.ink);

      // 4. 风化冷灰水泥阳台地砖 (x=10..310, y=79..164)
      const floorTex = sprites ? sprites.get("tex_balcony_floor") : null;
      if (floorTex) {
        for (let y = 79; y < H - 12; y += floorTex.height) {
          for (let x = 10; x < 310; x += floorTex.width) {
            const dw = Math.min(floorTex.width, 310 - x);
            const dh = Math.min(floorTex.height, H - 12 - y);
            ctx.drawImage(floorTex, 0, 0, dw, dh, x, y, dw, dh);
          }
        }
      } else {
        G.Pixel.px(ctx, 10, 79, 300, H - 91, P.night2);
      }

      // 地砖边缘柔和 AO 阴影
      G.Pixel.px(ctx, 10, 79, 300, 3, "rgba(11, 10, 12, 0.28)");
      G.Pixel.px(ctx, 10, 79, 3, H - 91, "rgba(11, 10, 12, 0.22)");

      // 5. 右侧邻居隔板墙 (x=310..350, y=42..164)
      G.Pixel.bevelRect(ctx, 310, 42, 40, H - 54, P.teal3, P.teal5, P.teal1, P.ink);
      // 隔板立柱与磨砂玻璃横格
      G.Pixel.vLine(ctx, 314, 44, H - 58, P.teal1);
      for (let py = 54; py < H - 20; py += 22) {
        G.Pixel.bevelRect(ctx, 318, py, 24, 16, P.night2, P.night3, P.night1, P.teal1);
      }
      // 隔板顶部金属滑轮挂钩
      G.Pixel.bevelRect(ctx, 306, 42, 10, 5, P.brown2, P.wood1, P.brown0, P.ink);
      // 隔板脚底地面 AO 阴影
      G.Pixel.px(ctx, 304, 79, 6, H - 91, "rgba(11, 10, 12, 0.28)");

      // 6. 静态家具脚底阴影
      const ao = "rgba(11, 10, 12, 0.30)";
      G.Pixel.px(ctx, 20, 104, 34, 4, ao); // 空调外机
      G.Pixel.px(ctx, 88, 112, 36, 4, ao); // 晾衣架

      // 7. 切面外边框（顶 / 左 / 右 / 底）
      G.Pixel.bevelRect(ctx, 0, 0, W, 6, P.night0, P.night2, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, 0, 0, 10, H, P.brown0, P.brown1, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, W - 10, 0, 10, H, P.brown0, P.brown1, P.ink, P.ink);

      // 底部切面墙（x=146..214 留出返回客厨厅的推拉玻璃门）
      G.Pixel.bevelRect(ctx, 0, H - 12, 146, 12, P.brown0, P.brown2, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, 214, H - 12, W - 214, 12, P.brown0, P.brown2, P.ink, P.ink);

      // 8. 底部推拉玻璃门滑轨与门框
      G.Pixel.px(ctx, 146, H - 12, 68, 12, P.teal1);
      G.Pixel.bevelRect(ctx, 144, H - 14, 4, 14, P.teal3, P.teal5, P.ink);
      G.Pixel.bevelRect(ctx, 212, H - 14, 4, 14, P.teal3, P.teal5, P.ink);
      G.Pixel.px(ctx, 148, H - 11, 64, 4, P.teal4);
      G.Pixel.hLine(ctx, 148, H - 11, 64, P.teal6);
      G.Pixel.hLine(ctx, 150, H - 5, 60, day >= 2 ? P.cream0 : P.night3);
    }

    // ==================== Pass 2：动态物件与 Y-Sort 绘制 ====================

    drawDynamicProps(_ctx, time, yList) {
      const sprites = this.engine ? this.engine.sprites : null;
      const state = this.engine ? this.engine.state : null;
      const flags = state && state.flags ? state.flags : {};
      const day = state ? state.day : 1;
      const P = G.CONFIG.PAL;

      // 1. 夜空极克制星光闪烁（绘制在最底层）
      if (day < 2) {
        yList.push({
          y: 1,
          draw: (wctx, camera) => {
            const camX = camera ? camera.ix : 0;
            const camY = camera ? camera.iy : 0;
            const tw = Math.sin(time * 2.4) > 0;
            wctx.fillStyle = tw ? P.cream1 : P.night3;
            wctx.fillRect(64 - camX, 18 - camY, 1, 1);
            wctx.fillStyle = !tw ? P.cream1 : P.night3;
            wctx.fillRect(212 - camX, 14 - camY, 1, 1);
          },
        });
      }

      // 2. 静止空调外机 (20, 82)
      yList.push({
        y: 106,
        draw: (wctx, camera) => {
          const spr = sprites ? sprites.get("furn_ac_unit") : null;
          if (!spr) return;
          wctx.drawImage(spr, 20 - (camera ? camera.ix : 0), 82 - (camera ? camera.iy : 0));
        },
      });

      // 3. 晾衣架与微风轻摆的旧衬衫 (88, 86)
      yList.push({
        y: 114,
        draw: (wctx, camera) => {
          const spr = sprites ? sprites.get("furn_drying_rack") : null;
          if (!spr) return;
          const dx = 88 - (camera ? camera.ix : 0);
          const dy = 86 - (camera ? camera.iy : 0);
          wctx.drawImage(spr, dx, dy);

          // 极细微的风吹衣角抖动 1px
          const flap = Math.sin(time * 3.6) > 0.45 ? 1 : 0;
          if (flap) {
            wctx.fillStyle = P.cream0;
            wctx.fillRect(dx + 9, dy + 17, 1, 3);
            wctx.fillStyle = P.tan0;
            wctx.fillRect(dx + 22, dy + 17, 1, 2);
          }
        },
      });

      // 4. 右侧隔板垂吊篮（根据 Day 与 neighborFed / neighborToolTaken 切态）
      const showBasket = day < 2 || Boolean(flags.neighborFed);
      if (showBasket) {
        let basketKey = "furn_basket_empty";
        if (day < 2) {
          basketKey = flags.neighborFed ? "furn_basket_food" : "furn_basket_empty";
        } else if (flags.neighborFed && !flags.neighborToolTaken) {
          basketKey = "furn_basket_tool";
        }

        yList.push({
          y: 122,
          draw: (wctx, camera) => {
            const spr = sprites ? sprites.get(basketKey) : null;
            if (!spr) return;
            const sway = Math.round(Math.sin(time * 2.1) * 1);
            const bx = BASKET_X + sway - (camera ? camera.ix : 0);
            const by = BASKET_Y - (camera ? camera.iy : 0);

            // 从隔板顶部滑轮垂下的麻绳
            wctx.fillStyle = P.tan0;
            wctx.fillRect(306 - (camera ? camera.ix : 0), 46 - (camera ? camera.iy : 0), 1, 52);

            // 篮子地面微影
            wctx.fillStyle = "rgba(11, 10, 12, 0.24)";
            wctx.fillRect(bx + 4, by + 23, 14, 3);

            wctx.drawImage(spr, bx, by);

            // Day 2 留有螺丝刀与纸条时：轻微暖光提示
            if (basketKey === "furn_basket_tool") {
              const glint = 0.45 + 0.55 * Math.sin(time * 4.6);
              wctx.save();
              wctx.globalAlpha = glint;
              wctx.fillStyle = P.cream1;
              wctx.fillRect(bx + 12, by + 4, 2, 2);
              wctx.fillStyle = P.amber0;
              wctx.fillRect(bx + 11, by + 5, 4, 1);
              wctx.restore();
            }
          },
        });
      }

      // 5. 垂吊篮求助信号同心像素波纹（干净 1px 点环，与客厨厅阳台门波纹风格一致）
      if (this._basketPulse > 0) {
        const pulseRemain = this._basketPulse;
        yList.push({
          y: 124,
          draw: (wctx, camera) => {
            const camX = camera ? camera.ix : 0;
            const camY = camera ? camera.iy : 0;
            const cx = BASKET_X + 11 - camX;
            const cy = BASKET_Y + 10 - camY;
            const fade = Math.min(1, pulseRemain / 0.9);

            wctx.save();
            // 3 道交错扩散的柔和淡青/暖白像素同心波纹
            for (let k = 0; k < 3; k++) {
              const prog = (time * 0.95 + k * 0.33) % 1;
              const r = 5 + prog * 18;
              const alpha = (1 - prog) * 0.85 * fade;
              if (alpha <= 0.04) continue;
              wctx.globalAlpha = alpha;
              wctx.fillStyle = k === 0 ? P.cream1 : P.night4;
              const segs = 24;
              for (let s = 0; s < segs; s++) {
                const ang = (s / segs) * Math.PI * 2;
                const px = Math.round(cx + Math.cos(ang) * r);
                const py = Math.round(cy + Math.sin(ang) * r * 0.78);
                wctx.fillRect(px, py, 1, 1);
              }
            }
            wctx.restore();
          },
        });
      }
    }

    // ==================== Pass 4：室外月光/晨光与邻居暖光 ====================

    getAmbientColor(state) {
      if (state && state.day >= 2) {
        return "rgba(26, 38, 54, 0.24)";
      }
      return "rgba(12, 22, 36, 0.56)";
    }

    getLights(state, time) {
      const lights = super.getLights(state, time);
      if (!state) return lights;

      const flags = state.flags || {};
      const isMorning = state.day >= 2;

      // 室外天光漫射
      lights.push({
        type: "point",
        x: 170,
        y: 66,
        radius: 170,
        intensity: isMorning ? 0.65 : 0.44,
        tint: "cool",
        glowAlpha: isMorning ? 0.12 : 0.08,
      });

      // Day 1 分享热食后，隔板另一侧透出一点温暖的烛光/灯影
      if (!isMorning && flags.neighborFed) {
        const pulse = 1 + Math.sin(time * 3.8) * 0.05;
        lights.push({
          type: "point",
          x: 324,
          y: 106,
          radius: 56 * pulse,
          intensity: 0.62,
          tint: "warm",
          glowAlpha: 0.18,
          bloom: true,
          bloomAlpha: 0.38,
        });
      }

      // Day 2 篮中留有工具与纸条时，柔和暖金点光引导视线
      if (isMorning && flags.neighborFed && !flags.neighborToolTaken) {
        lights.push({
          type: "point",
          x: 301,
          y: 104,
          radius: 40,
          intensity: 0.45,
          tint: "warm",
          glowAlpha: 0.14,
          bloom: true,
          bloomAlpha: 0.3,
        });
      }

      return lights;
    }

    // ==================== 每帧更新：求助触发、波纹衰减与阳台轻风微尘 ====================

    onSceneUpdate(dt) {
      const state = this.engine ? this.engine.state : null;

      // 递减垂吊篮视觉波纹计时
      if (this._basketPulse > 0) {
        this._basketPulse = Math.max(0, this._basketPulse - dt);
      }

      // 入场 0.35s 后从垂吊篮位置自动触发一次 Day 1 邻居求助信号
      if (this._entryPleaTimer > 0 && !this._entryPleaSent) {
        this._entryPleaTimer -= dt;
        if (this._entryPleaTimer <= 0) {
          this._entryPleaTimer = -1;
          this._entryPleaSent = true;
          if (state && state.day === 1 && state.flags && !state.flags.neighborFed) {
            this._emitNeighborPlea();
          }
        }
      }

      if (!this.engine || !this.engine.particles || !state) return;
      const P = G.CONFIG.PAL;
      const isMorning = state.day >= 2;

      this._windTimer += dt;
      if (this._windTimer >= 0.55) {
        this._windTimer = 0;
        this.engine.particles.emit("dustMote", {
          x: 24 + Math.random() * 260,
          y: 36 + Math.random() * 105,
          vx: 10 + Math.random() * 8,
          vy: -1 + Math.random() * 2,
          life: 2.2 + Math.random() * 1.4,
          color: isMorning ? P.cream0 : P.night4,
          alpha: isMorning ? 0.42 : 0.5,
        });
      }
    }
  }

  G.SceneBalcony = SceneBalcony;
})(window.G = window.G || {});
