/* ============================================================
   06_scenes/scene_living_kitchen.js
   核心宽幅滚动房间：客厨厅场景（G.SceneLivingKitchen extends G.RoomScene）
   - 世界尺寸：680 x 260（由 G.Camera 平滑横向卷动）
   - 左侧客厅：暖木地板、巨幕黑屏电视、语音音箱、沙发、茶几与复古收音机、
     落灰 VR 头显、扫地机器人（拆解取电池）
   - 右侧厨房与杂物角：冷灰青瓷砖、失温渗水冰箱、橱柜水槽、便携卡式炉（烹饪）、
     抽屉柜（开罐器+火柴）、餐桌、杂物架（Day 2 Plan B 硬币）、阳台推拉玻璃门
   ============================================================ */
(function (G) {
  "use strict";

  const ZONE_SPLIT_X = 340;
  const BALCONY_DOOR_X = 524;
  const BALCONY_DOOR_Y = 16;
  const BALCONY_DOOR_W = 68;
  const BALCONY_DOOR_H = 52;

  class SceneLivingKitchen extends G.RoomScene {
    constructor(engine) {
      super(engine, "living_kitchen", "客厨厅", "LIVING & KITCHEN", 680, 260);
      this._dustTimer = 0;
      this._stoveFxTimer = 0;
      this._balconyKnockPulse = 0;
    }

    onEnter(spawnPos, engine) {
      super.onEnter(spawnPos, engine);
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (state && events && typeof state.tryEmitSleepCue === "function") {
        state.tryEmitSleepCue(events, { queue: true });
      }
    }

    // ==================== 房间几何与布局声明 ====================

    getDefaultSpawn() {
      return { x: 58, y: 90, dir: 0 };
    }

    getBounds() {
      return { x: 16, y: 74, w: 648, h: 170 };
    }

    getColliders() {
      return [
        // 客厅：落灰旧书架
        { x: 93, y: 72, w: 36, h: 14 },
        // 客厅：巨幕电视柜
        { x: 142, y: 70, w: 60, h: 14 },
        // 客厅：语音音箱
        { x: 212, y: 72, w: 12, h: 12 },
        // 客厅：VR 头显边几
        { x: 287, y: 74, w: 16, h: 12 },
        // 客厅：扫地机器人
        { x: 66, y: 160, w: 16, h: 12 },
        // 客厅：茶几（含收音机）
        { x: 152, y: 132, w: 40, h: 14 },
        // 客厅：沙发左侧小边几
        { x: 113, y: 182, w: 18, h: 14 },
        // 客厅：布艺沙发
        { x: 140, y: 180, w: 64, h: 22 },
        // 客厅：沙发右侧熄灭落地灯
        { x: 214, y: 188, w: 12, h: 12 },
        // 客厅：左下堆叠纸箱与旧杂志
        { x: 23, y: 212, w: 26, h: 16 },
        // 客厅：客厨分界处盆栽绿植
        { x: 300, y: 214, w: 16, h: 14 },
        // 厨房：停电大冰箱
        { x: 356, y: 74, w: 30, h: 16 },
        // 厨房：橱柜与水槽
        { x: 392, y: 72, w: 76, h: 20 },
        // 厨房：便携卡式炉灶台
        { x: 468, y: 72, w: 34, h: 20 },
        // 厨房：三层抽屉柜
        { x: 604, y: 72, w: 32, h: 20 },
        // 厨房：暖木餐桌
        { x: 440, y: 164, w: 44, h: 22 },
        // 杂物角：金属杂物架
        { x: 628, y: 174, w: 32, h: 20 },
      ];
    }

    getDoors() {
      const state = this.engine ? this.engine.state : null;
      const readySleep = Boolean(
        state && typeof state.isReadyForSleep === "function" && state.isReadyForSleep()
      );
      return [
        // 左上：返回卧室
        {
          id: "lk_to_bedroom",
          label: readySleep ? "卧室门（回房休息）" : "卧室门",
          rect: { x: 36, y: 54, w: 44, h: 24 },
          anchor: { x: 58, y: 76 },
          targetRoom: "bedroom",
          spawnPos: { x: 200, y: 186, dir: 1 },
          walkTrigger: false,
        },
        // 右上：通往阳台（推拉玻璃门）
        {
          id: "lk_to_balcony",
          label: "阳台玻璃门",
          rect: { x: 528, y: 52, w: 60, h: 26 },
          anchor: { x: 558, y: 78 },
          targetRoom: "balcony",
          spawnPos: { x: 180, y: 146, dir: 1 },
          walkTrigger: false,
        },
        // 左下：通往玄关
        {
          id: "lk_to_entryway",
          label: "玄关门",
          rect: { x: 136, y: 232, w: 48, h: 20 },
          anchor: { x: 160, y: 240 },
          targetRoom: "entryway",
          spawnPos: { x: 150, y: 76, dir: 0 },
          walkTrigger: false,
        },
      ];
    }

    getHotspots() {
      const state = this.engine ? this.engine.state : null;
      const flags = state && state.flags ? state.flags : {};
      const mealsCooked = flags.mealsCooked || 0;
      const needPlanB =
        Boolean(state && state.day >= 2) &&
        !flags.neighborFed &&
        !state.hasItem("coin") &&
        !state.hasItem("screwdriver");

      return [
        // ========== 客厅解谜核心热点 ==========
        {
          id: "vac_robot",
          label: flags.robotDisassembled ? "扫地机器人（底仓已空）" : "扫地机器人",
          rect: { x: 62, y: 152, w: 24, h: 24 },
          anchor: { x: 74, y: 166 },
          important: !flags.robotDisassembled,
          onInteract: () => this._onInteractVacRobot(),
        },
        {
          id: "radio",
          label: flags.radioTuned ? "旧收音机（96.4 MHz）" : "旧收音机",
          rect: { x: 164, y: 114, w: 30, h: 26 },
          anchor: { x: 178, y: 138 },
          important: !flags.radioTuned,
          onInteract: () => this._onInteractRadio(),
        },

        // ========== 厨房解谜核心热点 ==========
        {
          id: "drawer",
          label: flags.hasKitchenTools ? "厨房抽屉" : "厨房抽屉（略微卡住）",
          rect: { x: 604, y: 60, w: 32, h: 32 },
          anchor: { x: 620, y: 92 },
          important: !flags.hasKitchenTools,
          onInteract: () => this._onInteractDrawer(),
        },
        {
          id: "stove",
          label: mealsCooked >= 2 ? "便携炉灶（食材已用完）" : "便携炉灶",
          rect: { x: 468, y: 58, w: 34, h: 34 },
          anchor: { x: 485, y: 92 },
          important: Boolean(flags.hasKitchenTools) && mealsCooked < 2,
          onInteract: () => this._onInteractStove(),
        },
        {
          id: "utility_shelf",
          label: needPlanB ? "杂物架（有东西反光）" : "杂物架",
          rect: { x: 624, y: 146, w: 36, h: 48 },
          anchor: { x: 626, y: 184 },
          important: needPlanB,
          onInteract: () => this._onInteractUtilityShelf(),
        },

        // ========== 7 处 Disco 风格文学观察热点 ==========
        {
          id: "lk_bookshelf",
          label: "落灰的旧书架",
          rect: { x: 90, y: 38, w: 42, h: 48 },
          anchor: { x: 111, y: 90 },
          loreId: "lk_bookshelf",
        },
        {
          id: "lk_tv",
          label: "黑屏巨幕电视",
          rect: { x: 140, y: 48, w: 64, h: 36 },
          anchor: { x: 172, y: 84 },
          loreId: "lk_tv",
        },
        {
          id: "lk_speaker",
          label: "瘫痪语音音箱",
          rect: { x: 210, y: 64, w: 16, h: 22 },
          anchor: { x: 218, y: 84 },
          loreId: "lk_speaker",
        },
        {
          id: "lk_vr",
          label: "积灰 VR 头显",
          rect: { x: 284, y: 62, w: 22, h: 26 },
          anchor: { x: 295, y: 86 },
          loreId: "lk_vr",
        },
        {
          id: "lk_fridge",
          label: "停电智能冰箱",
          rect: { x: 354, y: 40, w: 34, h: 52 },
          anchor: { x: 371, y: 90 },
          loreId: "lk_fridge",
          onInteract: () => this._onInteractFridge(),
        },
        {
          id: "lk_sink",
          label: "感应水龙头",
          rect: { x: 422, y: 58, w: 36, h: 34 },
          anchor: { x: 440, y: 92 },
          loreId: "lk_sink",
        },
        {
          id: "lk_dining_table",
          label: "餐桌与旧外卖盒",
          rect: { x: 436, y: 154, w: 52, h: 34 },
          anchor: { x: 462, y: 178 },
          loreId: "lk_dining_table",
        },
      ];
    }

    // ==================== 交互逻辑处理 ====================

    _onInteractVacRobot() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      if (state.flags.robotDisassembled) {
        events.emit("thought:show", {
          text: "底盖滑在一边，电池槽空着，只剩两根松垮的铜片。",
          duration: 2.6,
        });
        return;
      }

      if (G.RobotBatteryModal) {
        events.emit("audio:sfx", { id: "click" });
        this.engine.pushModal(new G.RobotBatteryModal());
      }
    }

    _onInteractRadio() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      if (state.flags.radioTuned) {
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text: "96.4 MHz 还在夹着电流声循环：‘电网与云端暂未恢复，请住户节约余水，天亮走楼梯去南门绿地登记……’",
          duration: 4.4,
        });
        return;
      }

      if (state.hasItem("battery") || state.flags.radioBatteryInserted) {
        if (G.RadioTuneModal) {
          events.emit("audio:sfx", { id: "click" });
          this.engine.pushModal(
            new G.RadioTuneModal(() => {
              this._balconyKnockPulse = 4.5;
              if (this.engine && this.engine.events) {
                this.engine.events.emit("audio:sfx", { id: "knock" });
                this.engine.events.emit("thought:show", {
                  text: "收音机刚静下来，右上角阳台玻璃那边忽然响起几声很轻的叩击……",
                  duration: 4.0,
                });
                if (
                  this.engine.state &&
                  typeof this.engine.state.tryEmitSleepCue === "function"
                ) {
                  this.engine.state.tryEmitSleepCue(this.engine.events, { queue: true });
                }
              }
            })
          );
        }
        return;
      }

      events.emit("audio:sfx", { id: "click" });
      events.emit("thought:show", {
        text: "旋钮拧到底也没声响，电池仓空着。客厅里那些歇菜的家电，说不定还能抠出电池。",
        duration: 3.4,
      });
    }

    _onInteractDrawer() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      if (!state.flags.hasKitchenTools) {
        state.flags.hasKitchenTools = true;
        state.addItem({ id: "opener", name: "手动开罐器", icon: "opener", count: 1 });
        state.addItem({ id: "matches", name: "火柴盒", icon: "matches", count: 1 });
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text: "拉开卡涩的抽屉，最里头压着把老式开罐器和一盒没受潮的火柴。",
          duration: 3.4,
        });
        return;
      }

      events.emit("thought:show", {
        text: "里头只剩几把塑料勺、半卷保鲜膜，还有几根干硬的橡皮筋。",
        duration: 2.6,
      });
    }

    _onInteractStove() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      const mealsCooked = state.flags.mealsCooked || 0;
      if (mealsCooked >= 2) {
        events.emit("thought:show", {
          text: "灶台还留着点余温。橱柜里翻出来的两罐老罐头，已经全用光了。",
          duration: 3.4,
        });
        return;
      }

      if (!state.hasItem("opener") || !state.hasItem("matches")) {
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text: "两罐落灰的铁皮罐头摆在灶边，拉环早就锈没了。得先翻出开罐器和火柴。",
          duration: 3.8,
        });
        return;
      }

      if (G.CookingModal) {
        events.emit("audio:sfx", { id: "click" });
        this.engine.pushModal(
          new G.CookingModal(() => {
            if (
              this.engine &&
              this.engine.state &&
              this.engine.events &&
              typeof this.engine.state.tryEmitSleepCue === "function"
            ) {
              this.engine.state.tryEmitSleepCue(this.engine.events, { queue: true });
            }
          })
        );
      }
    }

    _onInteractUtilityShelf() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!state || !events) return;

      if (state.day < 2) {
        events.emit("thought:show", {
          text: "旧快递箱摞得歪歪斜斜，木板缝里卡着枚发亮的老硬币，眼下还用不着。",
          duration: 3.0,
        });
        return;
      }

      // Day 2 Plan B：若前晚未帮助邻居且手中尚无拆锁盖工具，可拾取厚硬币
      if (!state.flags.neighborFed && !state.hasItem("coin") && !state.hasItem("screwdriver")) {
        state.addItem({ id: "coin", name: "厚硬币", icon: "coin", count: 1 });
        events.emit("audio:sfx", { id: "click" });
        events.emit("thought:show", {
          text: "从铁架缝里抠出那枚旧硬币，边齿还挺利，拿来当撬片兴许凑合。",
          duration: 3.6,
        });
        return;
      }

      events.emit("thought:show", {
        text: "铁架落了层薄灰，压扁的牛皮纸箱和空玻璃瓶叠在一块。",
        duration: 2.6,
      });
    }

    _onInteractFridge() {
      const state = this.engine ? this.engine.state : null;
      const events = this.engine ? this.engine.events : null;
      if (!events) return;

      events.emit("monologue:open", {
        loreId: "lk_fridge",
        onClose: () => {
          if (!state || !state.flags) return;
          const mealsCooked = state.flags.mealsCooked || 0;
          if (!state.flags.fridgeCounted && mealsCooked < 2) {
            state.flags.fridgeCounted = true;
            events.emit("thought:show", {
              text: "冰箱里早没了冷气，封条滴着浑水。加上橱柜底那两罐旧罐头，家里就剩最后两顿。",
              duration: 4.4,
            });
          }
        },
      });
    }

    // ==================== Pass 1：静态底图一次性烘焙 ====================

    buildStaticBg(ctx) {
      const P = G.CONFIG.PAL;
      const W = this.worldW; // 680
      const H = this.worldH; // 260
      const sprites = this.engine ? this.engine.sprites : null;
      const day = this.engine && this.engine.state ? this.engine.state.day : 1;

      // 1. 房间外缘深色底
      G.Pixel.px(ctx, 0, 0, W, H, P.void);

      // 2. 左侧客厅背墙壁纸 (x=12..340, y=10..68)
      const wallTex = sprites ? sprites.get("tex_wallpaper") : null;
      if (wallTex) {
        for (let y = 10; y < 68; y += wallTex.height) {
          for (let x = 12; x < ZONE_SPLIT_X; x += wallTex.width) {
            const dw = Math.min(wallTex.width, ZONE_SPLIT_X - x);
            const dh = Math.min(wallTex.height, 68 - y);
            ctx.drawImage(wallTex, 0, 0, dw, dh, x, y, dw, dh);
          }
        }
      } else {
        G.Pixel.px(ctx, 12, 10, ZONE_SPLIT_X - 12, 58, P.tan0);
      }

      // 3. 右侧厨房背墙浅青砖/粉刷墙 (x=340..668, y=10..68)
      G.Pixel.px(ctx, ZONE_SPLIT_X, 10, W - 12 - ZONE_SPLIT_X, 58, P.teal6);
      // 简洁厨房背墙瓷砖横竖缝（y=34..58）
      for (let ty = 34; ty < 58; ty += 8) {
        G.Pixel.hLine(ctx, ZONE_SPLIT_X, ty, W - 12 - ZONE_SPLIT_X, P.teal5);
      }
      for (let tx = ZONE_SPLIT_X + 8; tx < W - 12; tx += 16) {
        G.Pixel.vLine(ctx, tx, 34, 24, P.teal5);
      }
      G.Pixel.hLine(ctx, ZONE_SPLIT_X, 33, W - 12 - ZONE_SPLIT_X, P.teal4);

      // 顶部天花线与暗角过渡
      G.Pixel.hLine(ctx, 12, 10, W - 24, P.brown1);
      G.Pixel.hLine(ctx, 12, 11, W - 24, P.wood0);
      G.Pixel.bayerRect(ctx, 12, 12, W - 24, 14, null, P.shadow, 0.22);

      // 背墙护墙板与踢脚线 (y=58..68)
      G.Pixel.bevelRect(ctx, 12, 58, ZONE_SPLIT_X - 12, 10, P.brown2, P.wood0, P.brown0);
      G.Pixel.bevelRect(ctx, ZONE_SPLIT_X, 58, W - 12 - ZONE_SPLIT_X, 10, P.teal3, P.teal4, P.teal1);
      G.Pixel.hLine(ctx, 12, 67, W - 24, P.ink);

      // 客厅/厨房背墙竖向木收边柱
      G.Pixel.bevelRect(ctx, ZONE_SPLIT_X - 2, 10, 4, 58, P.brown2, P.wood0, P.brown0, P.ink);

      // 4. 左侧客厅暖木地板 (x=12..340, y=68..248)
      const woodTex = sprites ? sprites.get("tex_wood_floor") : null;
      if (woodTex) {
        for (let y = 68; y < H - 12; y += woodTex.height) {
          for (let x = 12; x < ZONE_SPLIT_X; x += woodTex.width) {
            const dw = Math.min(woodTex.width, ZONE_SPLIT_X - x);
            const dh = Math.min(woodTex.height, H - 12 - y);
            ctx.drawImage(woodTex, 0, 0, dw, dh, x, y, dw, dh);
          }
        }
      } else {
        G.Pixel.px(ctx, 12, 68, ZONE_SPLIT_X - 12, H - 80, P.wood0);
      }

      // 5. 右侧厨房冷灰青瓷砖地板 (x=340..668, y=68..248)
      const tileTex = sprites ? sprites.get("tex_tile_floor") : null;
      if (tileTex) {
        for (let y = 68; y < H - 12; y += tileTex.height) {
          for (let x = ZONE_SPLIT_X; x < W - 12; x += tileTex.width) {
            const dw = Math.min(tileTex.width, W - 12 - x);
            const dh = Math.min(tileTex.height, H - 12 - y);
            ctx.drawImage(tileTex, 0, 0, dw, dh, x, y, dw, dh);
          }
        }
      } else {
        G.Pixel.px(ctx, ZONE_SPLIT_X, 68, W - 12 - ZONE_SPLIT_X, H - 80, P.teal5);
      }

      // 客厨分区木门槛压条 (x=338..342)
      G.Pixel.px(ctx, ZONE_SPLIT_X - 2, 68, 5, H - 80, P.brown1);
      G.Pixel.vLine(ctx, ZONE_SPLIT_X - 1, 68, H - 80, P.wood1);
      G.Pixel.vLine(ctx, ZONE_SPLIT_X + 1, 68, H - 80, P.brown3);
      G.Pixel.vLine(ctx, ZONE_SPLIT_X + 2, 68, H - 80, P.ink);

      // 墙角柔和 AO 阴影
      G.Pixel.px(ctx, 12, 68, W - 24, 3, "rgba(11, 10, 12, 0.28)");
      G.Pixel.px(ctx, 12, 68, 3, H - 80, "rgba(11, 10, 12, 0.22)");
      G.Pixel.px(ctx, W - 15, 68, 3, H - 80, "rgba(11, 10, 12, 0.22)");

      // 6. 客厅中央编织地毯 (130, 128)
      const rug = sprites ? sprites.get("tex_rug") : null;
      if (rug) {
        G.Pixel.px(ctx, 132, 130, rug.width - 2, rug.height, "rgba(11, 10, 12, 0.22)");
        ctx.drawImage(rug, 130, 128);
      }

      // 7. 左上卧室门（嵌于背墙 x=38..78, y=18..68）
      G.Pixel.bevelRect(ctx, 36, 16, 44, 52, P.brown2, P.wood1, P.brown0, P.ink);
      G.Pixel.bevelRect(ctx, 40, 20, 36, 47, P.brown3, P.wood0, P.brown1, P.ink);
      // 门板上下嵌框与黄铜门把
      G.Pixel.bevelRect(ctx, 45, 25, 26, 16, P.wood0, P.tan0, P.brown2, P.brown0);
      G.Pixel.bevelRect(ctx, 45, 45, 26, 17, P.wood0, P.tan0, P.brown2, P.brown0);
      G.Pixel.px(ctx, 68, 42, 3, 2, P.amber0);
      // 门底缝与门槛
      G.Pixel.px(ctx, 38, 67, 40, 3, P.brown1);
      G.Pixel.hLine(ctx, 40, 68, 36, P.night3);

      // 7.5 客厅背墙装饰画（音箱与 VR 边几之间）及墙面插座与蜿蜒电源线
      G.Pixel.bevelRect(ctx, 238, 20, 34, 26, P.brown2, P.wood1, P.brown0, P.ink);
      G.Pixel.px(ctx, 241, 23, 28, 20, P.cream0);
      G.Pixel.px(ctx, 242, 24, 26, 10, P.teal4);
      G.Pixel.px(ctx, 242, 34, 26, 8, P.brown3);
      G.Pixel.px(ctx, 245, 31, 10, 4, P.teal2);
      G.Pixel.px(ctx, 256, 29, 9, 6, P.rust1);
      G.Pixel.px(ctx, 260, 26, 4, 4, P.amber0);

      // 墙面电源插座与通向电视/音箱的暗色像素电源线
      G.Pixel.bevelRect(ctx, 227, 58, 6, 6, P.cream0, P.cream1, P.tan0, P.brown1);
      G.Pixel.px(ctx, 229, 60, 1, 2, P.ink);
      G.Pixel.px(ctx, 231, 60, 1, 2, P.ink);
      // 通向音箱的细电源线
      G.Pixel.vLine(ctx, 229, 64, 9, P.ink);
      G.Pixel.hLine(ctx, 221, 72, 9, P.ink);
      G.Pixel.px(ctx, 224, 71, 2, 1, P.teal1);
      // 通向电视柜后方的细电源线（绕过音箱脚下）
      G.Pixel.vLine(ctx, 231, 64, 15, P.ink);
      G.Pixel.hLine(ctx, 202, 78, 30, P.ink);
      G.Pixel.hLine(ctx, 204, 77, 10, P.teal1);
      // VR 边几旁垂落的电源线
      G.Pixel.bevelRect(ctx, 275, 58, 5, 5, P.cream0, P.cream1, P.tan0, P.brown1);
      G.Pixel.vLine(ctx, 277, 63, 10, P.ink);
      G.Pixel.hLine(ctx, 277, 73, 11, P.ink);

      // 8. 右上阳台双扇推拉玻璃门 (x=524..592, y=16..68)
      this._drawBalconyGlassDoorBg(ctx, day);

      // 9. 静态家具脚底柔和 AO 阴影
      const ao = "rgba(11, 10, 12, 0.28)";
      G.Pixel.px(ctx, 92, 83, 38, 5, ao); // 旧书架
      G.Pixel.px(ctx, 141, 82, 62, 5, ao); // 电视柜
      G.Pixel.px(ctx, 211, 82, 14, 4, ao); // 音箱
      G.Pixel.px(ctx, 286, 84, 18, 4, ao); // VR 边几
      G.Pixel.px(ctx, 151, 144, 42, 5, ao); // 茶几
      G.Pixel.px(ctx, 112, 193, 20, 5, ao); // 沙发左侧小边几
      G.Pixel.px(ctx, 139, 198, 66, 6, ao); // 沙发
      G.Pixel.px(ctx, 213, 196, 14, 5, ao); // 沙发右侧落地灯
      G.Pixel.px(ctx, 22, 224, 28, 5, ao); // 左下堆叠纸箱
      G.Pixel.px(ctx, 299, 224, 18, 5, ao); // 分界处绿植
      G.Pixel.px(ctx, 355, 89, 32, 5, ao); // 冰箱
      G.Pixel.px(ctx, 392, 90, 110, 5, ao); // 橱柜+灶台
      G.Pixel.px(ctx, 604, 90, 32, 5, ao); // 抽屉柜
      G.Pixel.px(ctx, 437, 185, 50, 5, ao); // 餐桌
      G.Pixel.px(ctx, 626, 192, 34, 5, ao); // 杂物架

      // 10. 建筑切面厚墙框（上/左/右/下）
      G.Pixel.bevelRect(ctx, 0, 0, W, 10, P.brown0, P.brown2, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, 0, 0, 12, H, P.brown0, P.brown1, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, W - 12, 0, 12, H, P.brown0, P.brown1, P.ink, P.ink);

      // 底部厚墙（x=136..184 留出玄关门洞）
      G.Pixel.bevelRect(ctx, 0, H - 12, 136, 12, P.brown0, P.brown2, P.ink, P.ink);
      G.Pixel.bevelRect(ctx, 184, H - 12, W - 184, 12, P.brown0, P.brown2, P.ink, P.ink);

      // 11. 底部玄关门框与门槛
      G.Pixel.px(ctx, 136, H - 12, 48, 12, P.brown1);
      G.Pixel.bevelRect(ctx, 134, H - 14, 4, 14, P.brown2, P.wood0, P.ink);
      G.Pixel.bevelRect(ctx, 182, H - 14, 4, 14, P.brown2, P.wood0, P.ink);
      G.Pixel.px(ctx, 138, H - 11, 44, 4, P.brown3);
      G.Pixel.hLine(ctx, 138, H - 11, 44, P.wood1);
      G.Pixel.hLine(ctx, 140, H - 5, 40, day >= 2 ? P.night4 : P.night2);
    }

    /** 绘制右上阳台双扇玻璃推拉门（透出室外夜空或晨光） */
    _drawBalconyGlassDoorBg(ctx, day) {
      const P = G.CONFIG.PAL;
      const x = BALCONY_DOOR_X;
      const y = BALCONY_DOOR_Y;
      const w = BALCONY_DOOR_W;
      const h = BALCONY_DOOR_H;

      // 金属外框
      G.Pixel.bevelRect(ctx, x - 3, y - 2, w + 6, h + 3, P.teal2, P.teal4, P.teal0, P.ink);

      // 玻璃内天空底色
      if (day >= 2) {
        G.Pixel.px(ctx, x, y, w, 28, P.night3);
        G.Pixel.px(ctx, x, y + 28, w, h - 28, P.night4);
        G.Pixel.px(ctx, x, y + 36, w, 5, P.cream0);
        // 远处淡楼影
        G.Pixel.px(ctx, x + 6, y + 26, 14, 24, P.night2);
        G.Pixel.px(ctx, x + 26, y + 22, 16, 28, P.night2);
        G.Pixel.px(ctx, x + 46, y + 28, 16, 22, P.night2);
      } else {
        G.Pixel.px(ctx, x, y, w, 28, P.night0);
        G.Pixel.px(ctx, x, y + 28, w, h - 28, P.night1);
        // 细星点
        G.Pixel.px(ctx, x + 12, y + 8, 1, 1, P.cream1);
        G.Pixel.px(ctx, x + 46, y + 10, 1, 1, P.night4);
        G.Pixel.px(ctx, x + 56, y + 6, 1, 1, P.cream1);
        // 暗城市剪影与极少微光窗
        G.Pixel.px(ctx, x + 5, y + 26, 15, 24, P.ink);
        G.Pixel.px(ctx, x + 24, y + 20, 18, 30, P.ink);
        G.Pixel.px(ctx, x + 46, y + 27, 17, 23, P.ink);
        G.Pixel.px(ctx, x + 31, y + 30, 2, 2, P.amber0);
      }

      // 推拉门中缝竖框与玻璃斜向高光
      G.Pixel.px(ctx, x + Math.floor(w / 2) - 2, y, 4, h, P.teal1);
      G.Pixel.vLine(ctx, x + Math.floor(w / 2), y, h, P.teal4);
      G.Pixel.hLine(ctx, x, y + 34, w, P.teal2); // 室外阳台栏杆投影线
      // 左侧门把手
      G.Pixel.px(ctx, x + Math.floor(w / 2) - 5, y + 22, 2, 8, P.cream0);
      // 玻璃斜反光
      for (let i = 0; i < 10; i++) {
        G.Pixel.px(ctx, x + 6 + i, y + 5 + i, 2, 1, "rgba(255, 240, 207, 0.20)");
        G.Pixel.px(ctx, x + 42 + i, y + 7 + i, 2, 1, "rgba(255, 240, 207, 0.18)");
      }
      // 金属滑轨门槛
      G.Pixel.px(ctx, x - 2, y + h - 1, w + 4, 3, P.teal3);
      G.Pixel.hLine(ctx, x - 2, y + h, w + 4, P.teal6);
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

      // 客厅背墙与中区家具
      pushSprite(86, "furn_bookshelf_dusty", 92, 38);
      pushSprite(83, "furn_tv_off", 140, 48);
      pushSprite(84, "furn_speaker_off", 212, 66);
      pushSprite(86, "furn_vr_stand", 286, 64);

      // 扫地机器人（合盖 / 拆开空仓）
      const vacKey = flags.robotDisassembled ? "furn_vac_robot_open" : "furn_vac_robot_closed";
      pushSprite(172, vacKey, 64, 154, (wctx, dx, dy) => {
        wctx.fillStyle = "rgba(11, 10, 12, 0.28)";
        wctx.fillRect(dx + 3, dy + 17, 14, 3);
      });

      // 茶几
      pushSprite(146, "furn_coffee_table", 150, 126);

      // 茶几上的复古收音机
      const radioKey = flags.radioTuned ? "furn_radio_on" : "furn_radio_off";
      pushSprite(147, radioKey, 168, 117, (wctx, dx, dy) => {
        if (flags.radioTuned) {
          const pulse = 0.55 + 0.45 * Math.sin(time * 4.5);
          wctx.save();
          wctx.globalAlpha = pulse;
          wctx.fillStyle = P.cream1;
          wctx.fillRect(dx + 12, dy + 7, 6, 2);
          wctx.restore();
        }
      });

      // 客厅沙发与两侧边几、落地灯及角落杂物/绿植
      pushSprite(196, "furn_side_table", 112, 174);
      pushSprite(200, "furn_sofa", 138, 168);
      pushSprite(200, "furn_floor_lamp_off", 212, 158);
      pushSprite(228, "furn_box_stack", 22, 204);
      pushSprite(228, "furn_plant", 298, 196);

      // 厨房家具
      pushSprite(90, "furn_fridge_off", 354, 40);
      pushSprite(92, "furn_counter", 392, 60);

      // 便携炉灶（做过饭后呈余温点燃态，带微颤火焰像素）
      const stoveLit = (flags.mealsCooked || 0) > 0;
      const stoveKey = stoveLit ? "furn_stove_lit" : "furn_stove_off";
      pushSprite(92, stoveKey, 468, 60, (wctx, dx, dy) => {
        if (stoveLit) {
          const flick = Math.sin(time * 11) > 0 ? 1 : 0;
          wctx.fillStyle = flick ? P.cream1 : P.amber0;
          wctx.fillRect(dx + 15, dy + 7, 6, 2);
        }
      });

      // 厨房抽屉柜（未拿工具时抽屉缝微微闪动暖金提示）
      pushSprite(92, "furn_drawer_unit", 604, 60, (wctx, dx, dy) => {
        if (!flags.hasKitchenTools) {
          const pulse = 0.4 + 0.6 * Math.sin(time * 3.2);
          wctx.save();
          wctx.globalAlpha = pulse;
          wctx.fillStyle = P.amber0;
          wctx.fillRect(dx + 13, dy + 13, 6, 1);
          wctx.restore();
        }
      });

      // 暖木餐桌
      pushSprite(186, "furn_dining_table", 436, 154);

      // 杂物架（Day 2 Plan B 若可拾取硬币则闪动一点微光）
      const canGetCoin =
        Boolean(state && state.day >= 2) &&
        !flags.neighborFed &&
        !state.hasItem("coin") &&
        !state.hasItem("screwdriver");
      pushSprite(194, "furn_utility_shelf", 626, 148, (wctx, dx, dy) => {
        if (canGetCoin) {
          const glint = 0.45 + 0.55 * Math.sin(time * 4.8);
          wctx.save();
          wctx.globalAlpha = glint;
          wctx.fillStyle = P.cream1;
          wctx.fillRect(dx + 22, dy + 22, 2, 2);
          wctx.fillStyle = P.amber0;
          wctx.fillRect(dx + 21, dy + 23, 4, 1);
          wctx.restore();
        }
      });

      // 调频听到敲击声后的阳台门视觉波纹提示（引导视线望向右上角阳台）
      if (this._balconyKnockPulse > 0) {
        const pulseRemain = this._balconyKnockPulse;
        yList.push({
          y: 96,
          draw: (wctx, camera) => {
            const camX = camera ? camera.ix : 0;
            const camY = camera ? camera.iy : 0;
            const cx = BALCONY_DOOR_X + Math.floor(BALCONY_DOOR_W * 0.5) - camX;
            const cy = BALCONY_DOOR_Y + 26 - camY;
            const fade = Math.min(1, pulseRemain / 1.1);

            wctx.save();
            // 3 道交错扩散的柔和淡青/暖白像素同心波纹
            for (let k = 0; k < 3; k++) {
              const prog = ((time * 0.95 + k * 0.33) % 1);
              const r = 4 + prog * 24;
              const alpha = (1 - prog) * 0.85 * fade;
              if (alpha <= 0.04) continue;
              wctx.globalAlpha = alpha;
              wctx.fillStyle = k === 0 ? P.cream1 : P.night4;
              const segs = 24;
              for (let s = 0; s < segs; s++) {
                const ang = (s / segs) * Math.PI * 2;
                const px = Math.round(cx + Math.cos(ang) * r);
                const py = Math.round(cy + Math.sin(ang) * r * 0.72);
                wctx.fillRect(px, py, 1, 1);
              }
            }
            wctx.restore();
          },
        });
      }
    }

    // ==================== Pass 4：光照与阳台门月光多边形 ====================

    getAmbientColor(state) {
      if (state && state.day >= 2) {
        return "rgba(20, 32, 48, 0.50)";
      }
      return "rgba(10, 18, 28, 0.84)";
    }

    getLights(state, time) {
      const lights = super.getLights(state, time);
      if (!state) return lights;

      const P = G.CONFIG.PAL;
      const isMorning = state.day >= 2;
      const flags = state.flags || {};

      // 1. 右上阳台推拉门投射到厨房地板的冷月光/晨光梯形多边形
      lights.push({
        type: "polygon",
        points: [
          { x: BALCONY_DOOR_X + 2, y: 66 },
          { x: BALCONY_DOOR_X + BALCONY_DOOR_W - 2, y: 66 },
          { x: BALCONY_DOOR_X + BALCONY_DOOR_W + 26, y: 186 },
          { x: BALCONY_DOOR_X - 24, y: 186 },
        ],
        intensity: isMorning ? 0.78 : 0.72,
        color: isMorning ? P.cream0 : P.night4,
        glowAlpha: isMorning ? 0.16 : 0.14,
        bloom: true,
        bloomAlpha: isMorning ? 0.34 : 0.38,
      });

      lights.push({
        type: "point",
        x: BALCONY_DOOR_X + BALCONY_DOOR_W * 0.5,
        y: 44,
        radius: this._balconyKnockPulse > 0 ? 72 : 56,
        intensity:
          this._balconyKnockPulse > 0
            ? 0.68 + 0.14 * Math.sin(time * 8.0)
            : isMorning
            ? 0.58
            : 0.45,
        tint: "cool",
        glowAlpha: this._balconyKnockPulse > 0 ? 0.18 : 0.1,
      });

      // 2. 调频成功后的收音机暖琥珀微光
      if (flags.radioTuned) {
        lights.push({
          type: "point",
          x: 179,
          y: 124,
          radius: 48,
          intensity: 0.62,
          tint: "warm",
          glowAlpha: 0.16,
          bloom: true,
          bloomAlpha: 0.36,
        });
      }

      // 3. 炉灶点燃后的温暖摇曳火光
      if ((flags.mealsCooked || 0) > 0) {
        const flick = 1 + Math.sin(time * 9.5) * 0.08 + Math.cos(time * 15) * 0.04;
        lights.push({
          type: "point",
          x: 485,
          y: 68,
          radius: 62 * flick,
          intensity: 0.74,
          tint: "warm",
          glowAlpha: 0.2,
          bloom: true,
          bloomAlpha: 0.44,
        });
      }

      // 4. 卧室门缝微光（Day 1 待入睡时亮起柔和暖琥珀光，温柔引导回卧室休息）
      const readySleep = Boolean(
        typeof state.isReadyForSleep === "function" && state.isReadyForSleep()
      );
      lights.push({
        type: "point",
        x: 58,
        y: 68,
        radius: readySleep ? 44 : 30,
        intensity: readySleep ? 0.42 : 0.22,
        tint: readySleep ? "warm" : "cool",
        glowAlpha: readySleep ? 0.14 : 0.05,
      });

      return lights;
    }

    // ==================== 每帧更新：门光微尘 & 炉灶热气余烬 ====================

    onSceneUpdate(dt) {
      if (!this.engine || !this.engine.state) return;

      // 0. 阳台敲门波纹衰减
      if (this._balconyKnockPulse > 0) {
        this._balconyKnockPulse = Math.max(0, this._balconyKnockPulse - dt);
      }

      if (!this.engine.particles) return;
      const state = this.engine.state;
      const P = G.CONFIG.PAL;

      // 1. 阳台门光柱中飘浮的像素微尘
      this._dustTimer += dt;
      if (this._dustTimer >= 0.45) {
        this._dustTimer = 0;
        const depth = Math.random();
        const halfW = 28 + depth * 22;
        this.engine.particles.emit("dustMote", {
          x: BALCONY_DOOR_X + BALCONY_DOOR_W * 0.5 + (Math.random() - 0.5) * halfW * 2,
          y: 72 + depth * 102,
          color: state.day >= 2 ? P.cream1 : Math.random() < 0.45 ? P.cream1 : P.night4,
          alpha: state.day >= 2 ? 0.5 : 0.6,
        });
      }

      // 2. 炉灶点燃后持续升起柔和热气与偶发火星余烬
      if (state.flags && (state.flags.mealsCooked || 0) > 0) {
        this._stoveFxTimer += dt;
        if (this._stoveFxTimer >= 0.28) {
          this._stoveFxTimer = 0;
          this.engine.particles.emit("steam", {
            x: 485,
            y: 60,
            spreadX: 8,
            color: P.cream0,
            alpha: 0.48,
          });
          if (Math.random() < 0.35) {
            this.engine.particles.emit("ember", {
              x: 485,
              y: 66,
              spreadX: 8,
              alpha: 0.8,
            });
          }
        }
      }
    }
  }

  G.SceneLivingKitchen = SceneLivingKitchen;
})(window.G = window.G || {});
