/* ============================================================
   06_scenes/scene_entryway.js
   核心出口房间：玄关场景（G.SceneEntryway extends G.RoomScene）
   - 世界尺寸：300 x 196（紧凑公寓玄关，由 G.Camera 居中呈现）
   - 上方门洞返回客厨厅；左侧断电智能快递鞋柜；右侧黑屏人脸对讲机与
     “24H 智能管家”物业铭牌；底部中央门垫（藏备用钥匙）与厚重钢木入户门
   - 开锁后门扇微推半开，清晨暖金光线涌入玄关，点击大门步入第三幕结局
   ============================================================ */
(function (G) {
  "use strict";

  class SceneEntryway extends G.RoomScene {
    constructor(engine) {
      super(engine, "entryway", "玄关", "ENTRYWAY", 300, 196);
      this._dustTimer = 0;
    }

    // ==================== 房间几何与布局声明 ====================

    getDefaultSpawn() {
      return { x: 150, y: 74, dir: 0 };
    }

    getBounds() {
      return { x: 16, y: 64, w: 268, h: 112 };
    }

    getColliders() {
      return [
        // 左侧：断电智能快递鞋柜
        { x: 18, y: 90, w: 36, h: 24 },
        // 底部中央：厚重入户防盗门本体（玩家可走到门垫前，不可穿门）
        { x: 122, y: 146, w: 56, h: 46 },
      ];
    }

    getDoors() {
      return [
        // 顶部中央：返回客厨厅
        {
          id: "entry_to_lk",
          label: "客厨厅",
          rect: { x: 128, y: 46, w: 44, h: 24 },
          anchor: { x: 150, y: 70 },
          targetRoom: "living_kitchen",
          spawnPos: { x: 164, y: 214, dir: 1 },
          walkTrigger: false,
        },
      ];
    }

    getHotspots() {
      const state = this.engine ? this.engine.state : null;
      const flags = state && state.flags ? state.flags : {};

      return [
        // ========== 核心解谜热点 ==========
        {
          id: "doormat",
          label: flags.matLifted ? "玄关门垫（已掀开）" : "玄关门垫",
          rect: { x: 126, y: 118, w: 48, h: 24 },
          anchor: { x: 150, y: 132 },
          important: !flags.matLifted,
          onInteract: () => this._onInteractDoormat(),
        },
        {
          id: "front_door",
          label: flags.doorUnlocked ? "推开防盗门（走下楼梯）" : "入户防盗门（智能锁已断电）",
          rect: { x: 122, y: 142, w: 56, h: 52 },
          anchor: { x: 150, y: 138 },
          important: true,
          onInteract: () => this._onInteractFrontDoor(),
        },

        // ========== 3 处 Disco 风格文学观察热点 ==========
        {
          id: "entry_cabinet",
          label: "智能快递鞋柜",
          rect: { x: 18, y: 72, w: 36, h: 42 },
          anchor: { x: 58, y: 98 },
          loreId: "entry_cabinet",
        },
        {
          id: "entry_intercom",
          label: "黑屏可视对讲机",
          rect: { x: 208, y: 24, w: 24, h: 36 },
          anchor: { x: 220, y: 70 },
          loreId: "entry_intercom",
        },
        {
          id: "entry_notice",
          label: "“24H 智能管家”铭牌",
          rect: { x: 244, y: 24, w: 34, h: 34 },
          anchor: { x: 260, y: 70 },
          loreId: "entry_notice",
        },
      ];
    }

    // ==================== 交互逻辑处理 ====================

    _onInteractDoormat() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      if (!state.flags.matLifted) {
        state.flags.matLifted = true;
        state.addItem({ id: "key", name: "备用钥匙", icon: "key", count: 1 });
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text: "掀开硬邦邦的椰棕门垫，下面压着把发凉的黄铜机械钥匙，齿口沾了点灰。",
          duration: 3.6,
        });
        return;
      }

      events.emit("thought:show", {
        text: "门垫卷在一边，地砖上留着一道浅灰印。",
        duration: 2.2,
      });
    }

    _onInteractFrontDoor() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      if (!state.flags.doorUnlocked) {
        if (G.SmartLockModal) {
          events.emit("audio:sfx", { id: "click" });
          this.engine.pushModal(
            new G.SmartLockModal(() => {
              if (!this.engine || !this.engine.events) return;
              const st = this.engine.state;
              if (st && st.day >= 2 && st.flags && st.flags.neighborFed) {
                this.engine.events.emit("audio:sfx", { id: "knock" });
                this.engine.events.emit("thought:show", {
                  text: "门外轻轻敲了两下——‘小伙子，锁拧开啦？不急，我提了盏手电在楼梯口等你，天黑路滑，咱们一块儿往下走。’",
                  duration: 5.2,
                });
              } else {
                this.engine.events.emit("thought:show", {
                  text: "厚重的防盗门松出一道缝，楼道里的凉风混着灰尘味钻了进来。再推一把就能出门。",
                  duration: 3.8,
                });
              }
            })
          );
        }
        return;
      }

      // 门已解锁：进入第三幕 · 下楼（十二层漆黑步行楼梯间）
      if (this.engine.getScene("stairwell")) {
        events.emit("audio:sfx", { id: "door_open" });
        this.engine.switchScene("stairwell", {
          fadeOutDuration: 0.65,
          fadeInDuration: 0.75,
          transitionText: {
            title: "第三幕 · 下楼",
            lines: [
              "电梯早就黑着屏停在井道里。",
              "十二层水泥台阶，只能扶着冰凉的铁栏杆，一步一步踩下去。",
            ],
            duration: 3.0,
          },
        });
      } else if (this.engine.getScene("ending")) {
        events.emit("audio:sfx", { id: "door_open" });
        this.engine.switchScene("ending", {
          fadeOutDuration: 0.7,
          fadeInDuration: 0.9,
          transitionText: {
            title: "第三幕 · 门外",
            subtitle: "防盗门吱呀一声推开。没有提示音，先迎上来的是带着青草味的凉风。",
            duration: 2.6,
          },
        });
      } else {
        events.emit("thought:show", {
          text: "厚重的防盗门吱呀推开，带着凉意的晨风迎面灌了进来。",
          duration: 3.2,
        });
      }
    }

    // ==================== Pass 1：静态底图一次性烘焙 ====================

    buildStaticBg(ctx) {
      const P = G.CONFIG.PAL;
      const W = this.worldW; // 300
      const H = this.worldH; // 196
      const sprites = this.engine ? this.engine.sprites : null;

      // 1. 房间外缘深色底
      G.Pixel.px(ctx, 0, 0, W, H, P.void);

      // 2. 背墙壁纸 (x=12..288, y=10..56)
      const wallTex = sprites ? sprites.get("tex_wallpaper") : null;
      if (wallTex) {
        for (let y = 10; y < 56; y += wallTex.height) {
          for (let x = 12; x < W - 12; x += wallTex.width) {
            const dw = Math.min(wallTex.width, W - 12 - x);
            const dh = Math.min(wallTex.height, 56 - y);
            ctx.drawImage(wallTex, 0, 0, dw, dh, x, y, dw, dh);
          }
        }
      } else {
        G.Pixel.px(ctx, 12, 10, W - 24, 46, P.tan0);
      }

      // 顶部天花线与克制暗角过渡
      G.Pixel.hLine(ctx, 12, 10, W - 24, P.brown1);
      G.Pixel.hLine(ctx, 12, 11, W - 24, P.wood0);
      G.Pixel.bayerRect(ctx, 12, 12, W - 24, 12, null, P.shadow, 0.24);

      // 背墙护墙板与踢脚线 (y=54..64)
      G.Pixel.bevelRect(ctx, 12, 54, W - 24, 10, P.brown2, P.wood0, P.brown0);
      G.Pixel.hLine(ctx, 12, 63, W - 24, P.ink);

      // 3. 玄关冷灰青瓷砖地面 (x=12..288, y=64..184) + 轻微压暗营造玄关纵深感
      const tileTex = sprites ? sprites.get("tex_tile_floor") : null;
      if (tileTex) {
        for (let y = 64; y < H - 12; y += tileTex.height) {
          for (let x = 12; x < W - 12; x += tileTex.width) {
            const dw = Math.min(tileTex.width, W - 12 - x);
            const dh = Math.min(tileTex.height, H - 12 - y);
            ctx.drawImage(tileTex, 0, 0, dw, dh, x, y, dw, dh);
          }
        }
      } else {
        G.Pixel.px(ctx, 12, 64, W - 24, H - 76, P.teal4);
      }
      // 柔和暗色覆层使玄关瓷砖略沉稳于厨房
      ctx.fillStyle = "rgba(14, 21, 23, 0.28)";
      ctx.fillRect(12, 64, W - 24, H - 76);

      // 四周细暖木收边条（勾勒玄关地面边界）
      G.Pixel.px(ctx, 12, 64, W - 24, 3, P.brown2);
      G.Pixel.hLine(ctx, 12, 64, W - 24, P.wood0);
      G.Pixel.px(ctx, 12, H - 15, W - 24, 3, P.brown2);
      G.Pixel.px(ctx, 12, 64, 3, H - 76, P.brown2);
      G.Pixel.px(ctx, W - 15, 64, 3, H - 76, P.brown2);

      // 墙角柔和 AO 阴影
      G.Pixel.px(ctx, 15, 67, W - 30, 3, "rgba(11, 10, 12, 0.26)");
      G.Pixel.px(ctx, 15, 67, 3, H - 82, "rgba(11, 10, 12, 0.20)");
      G.Pixel.px(ctx, W - 18, 67, 3, H - 82, "rgba(11, 10, 12, 0.20)");

      // 4. 顶部中央：通往客厨厅的室内木门洞 (x=128..172, y=14..64)
      G.Pixel.bevelRect(ctx, 128, 14, 44, 50, P.brown2, P.wood1, P.brown0, P.ink);
      G.Pixel.px(ctx, 132, 18, 36, 45, P.shadow);
      // 门洞内微弱过渡阴影
      G.Pixel.bayerRect(ctx, 132, 18, 36, 18, null, P.void, 0.35);
      // 木门槛
      G.Pixel.px(ctx, 130, 62, 40, 4, P.brown3);
      G.Pixel.hLine(ctx, 130, 62, 40, P.wood1);
      G.Pixel.hLine(ctx, 130, 65, 40, P.ink);

      // 5. 左侧鞋柜脚底 AO 阴影
      G.Pixel.px(ctx, 17, 111, 38, 5, "rgba(11, 10, 12, 0.30)");

      // 6. 建筑切面厚墙框（上/左/右/下）
      G.Pixel.bevelRect(ctx, 0, 0, W, 10, P.brown0, P.brown2, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, 0, 0, 12, H, P.brown0, P.brown1, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, W - 12, 0, 12, H, P.brown0, P.brown1, P.ink, P.ink);

      // 底部厚墙（中央 x=122..178 留给入户防盗门）
      G.Pixel.bevelRect(ctx, 0, H - 12, 122, 12, P.brown0, P.brown2, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, 178, H - 12, W - 178, 12, P.brown0, P.brown2, P.ink, P.ink);
    }

    // ==================== Pass 2：动态家具与 Y-Sort 绘制 ====================

    drawDynamicProps(_ctx, time, yList) {
      const sprites = this.engine ? this.engine.sprites : null;
      const state = this.engine ? this.engine.state : null;
      const flags = state && state.flags ? state.flags : {};
      const P = G.CONFIG.PAL;

      const pushSprite = (ySort, key, wx, wy, extraDraw) => {
        yList.push({
          y: ySort,
          draw: (wctx, camera) => {
            const spr = sprites ? sprites.get(key) : null;
            const dx = wx - (camera ? camera.ix : 0);
            const dy = wy - (camera ? camera.iy : 0);
            if (spr) wctx.drawImage(spr, dx, dy);
            if (extraDraw) extraDraw(wctx, dx, dy);
          },
        });
      };

      // 右侧背墙：黑屏人脸对讲机 + 24H 智能管家铭牌（在角色后方）
      pushSprite(58, "furn_intercom_off", 212, 28);
      pushSprite(58, "furn_notice_board", 246, 28);

      // 左侧墙：断电智能快递鞋柜
      pushSprite(114, "furn_shoe_cabinet", 18, 72);

      // 底部中央门垫（铺在地面，ySort 设为 1 确保角色可踩在门垫上而不被遮挡）
      const matKey = flags.matLifted ? "furn_mat_lifted" : "furn_mat_down";
      pushSprite(1, matKey, 128, 118, (wctx, dx, dy) => {
        // 未掀开时在右角给出极克制的 1px 黄铜微光线索
        if (!flags.matLifted) {
          const glint = 0.35 + 0.55 * Math.sin(time * 3.8);
          wctx.save();
          wctx.globalAlpha = glint;
          wctx.fillStyle = P.amber0;
          wctx.fillRect(dx + 38, dy + 16, 2, 1);
          wctx.restore();
        }
      });

      // 底部中央：厚重钢木入户防盗门（锁闭黑屏智能锁 / 推开晨光缝）
      const doorKey = flags.doorUnlocked ? "furn_front_door_open" : "furn_front_door_locked";
      pushSprite(194, doorKey, 124, 138, (wctx, dx, dy) => {
        if (flags.doorUnlocked) {
          // 门缝中轻微脉动的清晨高光线
          const pulse = 0.65 + 0.35 * Math.sin(time * 2.8);
          wctx.save();
          wctx.globalAlpha = pulse;
          wctx.fillStyle = P.cream1;
          wctx.fillRect(dx + 36, dy + 6, 8, 46);
          wctx.restore();
        }
      });
    }

    // ==================== Pass 4：光照与门缝晨光 ====================

    getAmbientColor(state) {
      if (state && state.day >= 2) {
        return "rgba(20, 32, 48, 0.54)";
      }
      return "rgba(10, 18, 28, 0.86)";
    }

    getLights(state, time) {
      const lights = super.getLights(state, time);
      if (!state) return lights;

      const P = G.CONFIG.PAL;
      const flags = state.flags || {};

      // 1. 顶部客厨厅门洞渗入的微弱室内冷光
      lights.push({
        type: "point",
        x: 150,
        y: 62,
        radius: 40,
        intensity: state.day >= 2 ? 0.36 : 0.24,
        tint: "cool",
        glowAlpha: 0.08,
      });

      // 2. 入户防盗门光缝：未开锁为微弱冷光渗漏；开锁后转为温暖晨光涌入玄关
      if (flags.doorUnlocked) {
        lights.push({
          type: "polygon",
          points: [
            { x: 156, y: 142 },
            { x: 172, y: 142 },
            { x: 196, y: 88 },
            { x: 118, y: 88 },
          ],
          intensity: 0.88,
          color: P.cream1,
          glowAlpha: 0.22,
          bloom: true,
          bloomAlpha: 0.44,
        });

        lights.push({
          type: "point",
          x: 162,
          y: 156,
          radius: 78,
          intensity: 0.84,
          tint: "warm",
          glowAlpha: 0.22,
          bloom: true,
          bloomAlpha: 0.48,
        });
      } else {
        lights.push({
          type: "point",
          x: 150,
          y: 144,
          radius: 44,
          intensity: state.day >= 2 ? 0.38 : 0.26,
          tint: "cool",
          glowAlpha: 0.08,
        });
      }

      return lights;
    }

    // ==================== 每帧更新：门开后晨光微尘 ====================

    onSceneUpdate(dt) {
      if (!this.engine || !this.engine.particles || !this.engine.state) return;
      const flags = this.engine.state.flags || {};
      if (!flags.doorUnlocked) return;

      const P = G.CONFIG.PAL;
      this._dustTimer += dt;
      if (this._dustTimer >= 0.36) {
        this._dustTimer = 0;
        this.engine.particles.emit("dustMote", {
          x: 146 + (Math.random() - 0.5) * 44,
          y: 102 + Math.random() * 44,
          color: Math.random() < 0.65 ? P.cream1 : P.amber0,
          alpha: 0.58,
        });
      }
    }
  }

  G.SceneEntryway = SceneEntryway;
})(window.G = window.G || {});
