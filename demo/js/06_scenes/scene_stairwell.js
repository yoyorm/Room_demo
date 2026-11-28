/* ============================================================
   06_scenes/scene_stairwell.js
   第三幕过渡场景：漆黑步行楼梯间（G.SceneStairwell extends G.RoomScene）
   - 世界尺寸：300 x 620（纵向混凝土折返楼梯间，由 G.Camera 平滑纵向跟随）
   - 布局：12F 停摆电梯平台 -> 右侧梯段 -> 8F 平台（卡住的配送机器人）->
     左侧梯段 -> 4F 平台（住户门上手写纸条）-> 右侧梯段 -> 1F 单元铁门（暖金晨光涌入）
   - 氛围：空旷混凝土井道风声 + 回声脚步（step_echo）+ 深暗手电微颤光束 +
     1F 门底暖金阳光多边形与金色微尘
   ============================================================ */
(function (G) {
  "use strict";

  // 紧凑 5x7 像素模板字形（用于墙面剥落楼层编号 12F / 8F / 4F / 1F）
  const STENCIL_GLYPHS = {
    1: [
      "00100",
      "01100",
      "00100",
      "00100",
      "00100",
      "00100",
      "01110",
    ],
    2: [
      "01110",
      "10001",
      "00001",
      "00110",
      "01000",
      "10000",
      "11111",
    ],
    4: [
      "00010",
      "00110",
      "01010",
      "10010",
      "11111",
      "00010",
      "00010",
    ],
    8: [
      "01110",
      "10001",
      "10001",
      "01110",
      "10001",
      "10001",
      "01110",
    ],
    F: [
      "11111",
      "10000",
      "10000",
      "11110",
      "10000",
      "10000",
      "10000",
    ],
  };

  class SceneStairwell extends G.RoomScene {
    constructor(engine) {
      super(engine, "stairwell", "步行楼梯", "STAIRWELL", 300, 620);
      this.player.stepSfxId = "step_echo";
      this._enteredOnce = false;
      this._dustTimer = 0;

      // 邻居老人结伴下楼状态（仅当 neighborFed === true 时生成）
      this._neighbor = null;
      this._trail = [];
      this._neighborEngaged = false;
      this._companionTimer = 0;
      this._companionLastBeatAt = -10;
      this._companionSpoken = [false, false, false, false, false, false];
      this._soloSpoken = [false, false, false];
    }

    // ==================== 房间几何与布局声明 ====================

    getDefaultSpawn() {
      return { x: 76, y: 84, dir: 0 };
    }

    getBounds() {
      // 完整内井道可行走范围：x=26..274 (248px), y=44..604 (560px)
      return { x: 26, y: 44, w: 248, h: 560 };
    }

    getColliders() {
      return [
        // 梯段 1 隔墙（12F -> 8F 保留右侧 x=194..274，80px 宽走廊）
        { x: 24, y: 116, w: 170, h: 90 },
        // 8F 左上转角：卡住的配送机器人碰撞盒（下方留 52px、右侧留 220px 宽敞通行区）
        { x: 30, y: 210, w: 24, h: 16 },
        // 梯段 2 隔墙（8F -> 4F 保留左侧 x=26..106，80px 宽走廊）
        { x: 106, y: 278, w: 170, h: 90 },
        // 梯段 3 隔墙（4F -> 1F 保留右侧 x=194..274，80px 宽走廊）
        { x: 24, y: 440, w: 170, h: 86 },
      ];
    }

    getDoors() {
      return [
        {
          id: "stair_exit_door",
          label: "推开单元铁门（走向门外）",
          rect: { x: 122, y: 580, w: 56, h: 24 },
          anchor: { x: 150, y: 590 },
          targetRoom: "ending",
          walkTrigger: true,
          fadeOutDuration: 0.75,
          fadeInDuration: 1.0,
          transitionText: {
            title: "第三幕 · 门外",
            lines: [
              "手掌压下冰凉的推杆，最后一道单元铁门沉沉转开。",
              "白亮亮的晨光一下铺满眼前。",
            ],
            duration: 2.8,
          },
        },
      ];
    }

    getHotspots() {
      const state = this.engine ? this.engine.state : null;

      return [
        // 12F 黑屏停摆电梯（轻量内心独白提示）
        {
          id: "stair_elevator",
          label: "停摆电梯门（离线）",
          rect: { x: 42, y: 8, w: 56, h: 38 },
          anchor: { x: 70, y: 52 },
          onInteract: () => {
            if (!this.engine || !this.engine.events) return;
            this.engine.events.emit("audio:sfx", { id: "click" });
            this.engine.events.emit("thought:show", {
              text: "按钮按下去毫无回弹，液晶屏黑得像块铁皮，只剩角落一颗离线红点。十二层，走吧。",
              duration: 3.6,
            });
          },
        },
        // 8F 转角：卡在台阶边的配送机器人
        {
          id: "stair_robot",
          label: "卡在 8 楼转角的配送机器人",
          rect: { x: 26, y: 202, w: 34, h: 34 },
          anchor: { x: 48, y: 232 },
          loreId: "stair_robot",
          important: !(state && state.isLoreRead("stair_robot")),
        },
        // 4F 平台：右侧住户门上的手写纸条
        {
          id: "stair_note",
          label: "4 楼住户门上的手写纸条",
          rect: { x: 246, y: 374, w: 30, h: 52 },
          anchor: { x: 254, y: 404 },
          loreId: "stair_note",
          important: !(state && state.isLoreRead("stair_note")),
        },
      ];
    }

    // ==================== 场景生命周期 ====================

    onEnter(spawnPos, engine) {
      super.onEnter(spawnPos, engine);
      this.player.stepSfxId = "step_echo";
      this._dustTimer = 0;

      const eng = this.engine;
      const state = eng ? eng.state : null;
      if (state) {
        state.act = 3;
        state.day = 2;
        state.power = false;
        state.timeLabel = "07:05";
        // 若拥有手电筒，进入漆黑楼梯间时自动举起照明
        if (state.hasItem("flashlight")) {
          state.equipped = "flashlight";
        }
      }

      // 预撒 1F 单元铁门门缝处的暖金日光微尘
      if (eng && eng.particles) {
        const P = G.CONFIG.PAL;
        for (let i = 0; i < 12; i++) {
          eng.particles.emit("dustMote", {
            x: 108 + Math.random() * 84,
            y: 536 + Math.random() * 58,
            color: i % 3 === 0 ? P.amber0 : P.cream1,
            alpha: 0.62,
          });
        }
      }

      // 重置同行邻居状态：仅当昨晚分享过热食（neighborFed === true）时老人在 12F 楼梯口等候
      this._trail = [];
      this._neighborEngaged = false;
      this._companionTimer = 0;
      this._companionLastBeatAt = -10;
      this._companionSpoken = [false, false, false, false, false, false];
      this._soloSpoken = [false, false, false];

      const hasCompanion = Boolean(state && state.flags && state.flags.neighborFed === true);
      if (hasCompanion) {
        this._neighbor = {
          x: 112,
          y: 76,
          dir: 2,
          walkPhase: 0,
          moving: false,
          headPos: { x: 112, y: 46 },
        };
        this._enteredOnce = true;
      } else {
        this._neighbor = null;
        if (!this._enteredOnce && eng && eng.events) {
          this._enteredOnce = true;
          this._soloSpoken[0] = true;
          eng.events.emit("thought:show", {
            text: "电梯门彻底黑了。拧亮手电，水泥井道里只剩自己的脚步回声。",
            duration: 4.0,
          });
        }
      }
    }

    // ==================== Pass 1：300x620 混凝土楼梯间静态底图烘焙 ====================

    buildStaticBg(ctx) {
      const P = G.CONFIG.PAL;
      const W = this.worldW; // 300
      const H = this.worldH; // 620

      // 1. 整体深暗混凝土基色
      G.Pixel.px(ctx, 0, 0, W, H, P.void);

      // 2. 顶部 12F 混凝土背墙 (x=24..276, y=8..44)
      G.Pixel.px(ctx, 24, 8, 252, 36, P.teal1);
      G.Pixel.bayerRect(ctx, 24, 8, 252, 16, null, P.night0, 0.45);
      G.Pixel.hLine(ctx, 24, 42, 252, P.ink);
      G.Pixel.hLine(ctx, 24, 43, 252, P.teal0);

      // 3. 四个混凝土休息平台地面（12F / 8F / 4F / 1F）
      this._drawLandingFloor(ctx, 24, 44, 252, 72); // 12F
      this._drawLandingFloor(ctx, 24, 206, 252, 72); // 8F
      this._drawLandingFloor(ctx, 24, 368, 252, 72); // 4F
      this._drawLandingFloor(ctx, 24, 526, 252, 78); // 1F

      // 4. 三段向下折返水泥阶梯
      this._drawStairFlight(ctx, 194, 116, 82, 90, 9); // Flight 1: 12F -> 8F (右)
      this._drawStairFlight(ctx, 24, 278, 82, 90, 9); // Flight 2: 8F -> 4F (左)
      this._drawStairFlight(ctx, 194, 440, 82, 86, 9); // Flight 3: 4F -> 1F (右)

      // 5. 三道混凝土隔墙与铁艺栏杆（形成清晰 Z 字折返井道）
      this._drawDividerRailWall(ctx, 24, 116, 170, 90, "right");
      this._drawDividerRailWall(ctx, 106, 278, 170, 90, "left");
      this._drawDividerRailWall(ctx, 24, 440, 170, 86, "right");

      // 6. 12F 左上：黑屏停摆双开金属电梯门 (x=42..98, y=8..44)
      this._drawDeadElevator(ctx, 42, 8);

      // 7. 4F 右墙：紧闭住户防盗门 + 手写纸条 (x=256..278, y=376..424)
      this._drawResidentDoorWithNote(ctx, 258, 376);

      // 8. 四个楼层剥落喷漆编号（12F / 8F / 4F / 1F）
      this._drawFloorStencil(ctx, "12F", 214, 16);
      this._drawFloorStencil(ctx, "8F", 84, 174);
      this._drawFloorStencil(ctx, "4F", 174, 336);
      this._drawFloorStencil(ctx, "1F", 84, 496);

      // 9. 1F 门前洒入室内的暖金晨光底图渐变（配合 Pass 4 多边形光照增强纵深感）
      G.Pixel.bayerRect(ctx, 106, 548, 88, 56, null, P.wood0, 0.24);
      G.Pixel.bayerRect(ctx, 120, 574, 60, 30, null, P.amber0, 0.34);

      // 10. 两侧建筑切面厚混凝土外墙 (x=0..24, x=276..300) 与顶/底边框
      G.Pixel.bevelRect(ctx, 0, 0, W, 8, P.night0, P.teal2, P.void, P.ink);
      G.Pixel.bevelRect(ctx, 0, 0, 24, H, P.night0, P.teal1, P.void, P.ink);
      G.Pixel.bevelRect(ctx, W - 24, 0, 24, H, P.night0, P.teal1, P.void, P.ink);

      // 底部厚墙（中央 x=122..178 留给 1F 单元出口铁门）
      G.Pixel.bevelRect(ctx, 0, 604, 122, 16, P.night0, P.teal2, P.void, P.ink);
      G.Pixel.bevelRect(ctx, 178, 604, W - 178, 16, P.night0, P.teal2, P.void, P.ink);

      // 11. 1F 底部中央：厚重钢制单元出口门 + 门底暖金透光缝
      this._drawGroundExitDoor(ctx, 122, 586);
    }

    /** 绘制单个混凝土休息平台地面与细微裂缝纹理 */
    _drawLandingFloor(ctx, x, y, w, h) {
      const P = G.CONFIG.PAL;
      G.Pixel.px(ctx, x, y, w, h, P.night1);
      // 柔和 Bayer 水泥色阶过渡
      G.Pixel.bayerRect(ctx, x, y, w, 12, null, P.night0, 0.32);
      G.Pixel.bayerRect(ctx, x, y + h - 10, w, 10, null, P.teal0, 0.28);

      // 水泥分格缝
      for (let gx = x + 36; gx < x + w - 8; gx += 48) {
        G.Pixel.vLine(ctx, gx, y + 2, h - 4, P.night0);
      }
      G.Pixel.hLine(ctx, x + 2, y + Math.floor(h / 2), w - 4, P.teal0);

      // 克制墙角 AO 与细小斑驳石面
      G.Pixel.px(ctx, x, y, 4, h, "rgba(11, 10, 12, 0.28)");
      G.Pixel.px(ctx, x + w - 4, y, 4, h, "rgba(11, 10, 12, 0.28)");
      G.Pixel.px(ctx, x + 22, y + 18, 8, 1, P.teal2);
      G.Pixel.px(ctx, x + 168, y + 48, 12, 1, P.night0);
      G.Pixel.px(ctx, x + 174, y + 49, 4, 1, P.night0);
    }

    /** 绘制一段清晰可读的混凝土向下台阶 */
    _drawStairFlight(ctx, x, y, w, h, stepCount) {
      const P = G.CONFIG.PAL;
      const stepH = Math.floor(h / stepCount);

      G.Pixel.px(ctx, x, y, w, h, P.night0);

      for (let i = 0; i < stepCount; i++) {
        const sy = y + i * stepH;
        const sh = i === stepCount - 1 ? y + h - sy : stepH;

        // 踏面主体（微微交替明暗以突显阶梯节奏）
        const treadCol = i % 2 === 0 ? P.teal2 : P.night2;
        G.Pixel.px(ctx, x + 2, sy, w - 4, Math.max(2, sh - 2), treadCol);
        // 踏面前沿微亮磨白线
        G.Pixel.hLine(ctx, x + 3, sy, w - 6, P.teal3);
        // 阶梯防滑黄褐磨损条
        G.Pixel.hLine(ctx, x + 8, sy + Math.max(1, sh - 4), w - 16, P.brown3);
        // 立面暗影（表现向下高度落差）
        G.Pixel.px(ctx, x + 2, sy + sh - 2, w - 4, 2, P.ink);
      }

      // 两侧靠墙阴影带与金属侧扶手条
      G.Pixel.px(ctx, x, y, 3, h, P.teal0);
      G.Pixel.px(ctx, x + w - 3, y, 3, h, P.teal0);
      G.Pixel.vLine(ctx, x + 2, y, h, P.teal4);
      G.Pixel.vLine(ctx, x + w - 3, y, h, P.teal4);
    }

    /** 绘制隔开左右折返梯段的混凝土护栏隔墙 + 暗色楼梯井道立面 */
    _drawDividerRailWall(ctx, x, y, w, h, openSide) {
      const P = G.CONFIG.PAL;

      // 上部混凝土栏板立面（俯视厚度）
      G.Pixel.bevelRect(ctx, x, y, w, 12, P.teal1, P.teal3, P.night0, P.ink);
      // 中段深暗楼梯井空腔阴影
      G.Pixel.px(ctx, x + 2, y + 12, w - 4, h - 42, P.void);
      G.Pixel.bayerRect(ctx, x + 2, y + 12, w - 4, 14, null, P.night0, 0.4);

      // 井道内隐约可见的铁艺立柱横杆
      G.Pixel.hLine(ctx, x + 4, y + 14, w - 8, P.teal2);
      for (let px = x + 12; px < x + w - 8; px += 18) {
        G.Pixel.vLine(ctx, px, y + 14, h - 46, P.night0);
        G.Pixel.vLine(ctx, px + 1, y + 14, 10, P.teal1);
      }

      // 下部面向下一层休息平台的混凝土墙面 (高 30px，供喷涂 8F / 4F / 1F 楼层编号)
      const faceY = y + h - 30;
      G.Pixel.bevelRect(ctx, x, faceY, w, 30, P.teal1, P.teal2, P.night0, P.ink);
      G.Pixel.bayerRect(ctx, x + 2, faceY + 2, w - 4, 12, null, P.night0, 0.35);
      // 踢脚线
      G.Pixel.px(ctx, x + 1, y + h - 4, w - 2, 3, P.night0);
      G.Pixel.hLine(ctx, x + 1, y + h - 1, w - 2, P.ink);

      // 面向梯段一侧的钢管护手栏
      const railX = openSide === "right" ? x + w - 4 : x + 1;
      G.Pixel.px(ctx, railX, y, 3, h, P.teal3);
      G.Pixel.vLine(ctx, railX + 1, y, h, P.teal5);
    }

    /** 绘制 12F 左上停摆双开电梯门 */
    _drawDeadElevator(ctx, ex, ey) {
      const P = G.CONFIG.PAL;
      // 外门套
      G.Pixel.bevelRect(ctx, ex, ey, 56, 36, P.teal2, P.teal3, P.night0, P.ink);
      // 顶部黑屏楼层指示条
      G.Pixel.bevelRect(ctx, ex + 16, ey + 2, 24, 6, P.void, P.night0, P.ink, P.ink);
      // 双开拉丝暗钢门扇
      G.Pixel.bevelRect(ctx, ex + 5, ey + 10, 22, 26, P.night1, P.teal2, P.night0, P.ink);
      G.Pixel.bevelRect(ctx, ex + 29, ey + 10, 22, 26, P.night1, P.teal2, P.night0, P.ink);
      // 门缝暗线
      G.Pixel.vLine(ctx, ex + 28, ey + 10, 26, P.void);
      // 右侧停摆呼叫面板
      G.Pixel.bevelRect(ctx, ex + 58, ey + 16, 7, 14, P.teal2, P.teal3, P.night0, P.ink);
      G.Pixel.px(ctx, ex + 60, ey + 19, 3, 2, P.night0);
      G.Pixel.px(ctx, ex + 60, ey + 23, 3, 2, P.night0);
    }

    /** 绘制 4F 右侧紧闭住户防盗门与粘在门板上的手写纸条 */
    _drawResidentDoorWithNote(ctx, dx, dy) {
      const P = G.CONFIG.PAL;
      // 嵌入右侧墙体的防盗门侧视门框与门扇
      G.Pixel.bevelRect(ctx, dx, dy, 18, 48, P.brown1, P.brown3, P.shadow, P.ink);
      G.Pixel.px(ctx, dx + 3, dy + 4, 12, 40, P.brown2);
      G.Pixel.vLine(ctx, dx + 3, dy + 4, 40, P.wood0);
      // 门把手与熄灭电子猫眼
      G.Pixel.px(ctx, dx + 5, dy + 24, 2, 5, P.teal4);
      G.Pixel.px(ctx, dx + 8, dy + 12, 2, 2, P.night0);

      // 透明胶带粘在门上的亮米色手写纸条（手电扫过时一眼可见）
      G.Pixel.px(ctx, dx - 1, dy + 17, 11, 13, P.ink);
      G.Pixel.px(ctx, dx, dy + 18, 9, 11, P.cream0);
      G.Pixel.hLine(ctx, dx + 2, dy + 17, 5, P.cream1); // 顶部胶带
      // 细小手写字迹像素线
      G.Pixel.hLine(ctx, dx + 1, dy + 21, 7, P.brown0);
      G.Pixel.hLine(ctx, dx + 1, dy + 23, 6, P.brown0);
      G.Pixel.hLine(ctx, dx + 1, dy + 25, 7, P.brown0);
      G.Pixel.hLine(ctx, dx + 1, dy + 27, 4, P.brown0);
    }

    /** 绘制 1F 底部厚重单元钢门与门底涌入的暖金日光缝 */
    _drawGroundExitDoor(ctx, dx, dy) {
      const P = G.CONFIG.PAL;
      // 外钢框
      G.Pixel.bevelRect(ctx, dx, dy, 56, 30, P.teal1, P.teal3, P.void, P.ink);
      // 门扇主体
      G.Pixel.bevelRect(ctx, dx + 4, dy + 3, 48, 22, P.teal2, P.teal4, P.night0, P.ink);
      // 紧急推杆横杠
      G.Pixel.px(ctx, dx + 10, dy + 12, 36, 3, P.tan0);
      G.Pixel.hLine(ctx, dx + 10, dy + 12, 36, P.cream0);
      // 熄灭的绿色安全出口盒（门上方墙边）
      G.Pixel.bevelRect(ctx, dx + 17, dy - 6, 22, 6, P.green0, P.green1, P.ink, P.ink);
      G.Pixel.px(ctx, dx + 21, dy - 4, 14, 2, P.green2);
      // 门缝底部耀眼的暖金晨光透缝
      G.Pixel.px(ctx, dx + 4, dy + 24, 48, 3, P.amber0);
      G.Pixel.hLine(ctx, dx + 6, dy + 25, 44, P.cream1);
      // 门侧缝微光
      G.Pixel.vLine(ctx, dx + 51, dy + 4, 21, P.cream0);
    }

    /** 在水泥墙面上绘制 2x 放大的斑驳剥落楼层模板字（如 "12F", "8F", "4F", "1F"） */
    _drawFloorStencil(ctx, text, ox, oy) {
      const P = G.CONFIG.PAL;
      const chars = String(text).split("");
      const totalW = chars.length * 12 + 8;

      // 褪色暗蓝底漆条
      G.Pixel.px(ctx, ox - 4, oy - 3, totalW, 20, P.night0);
      G.Pixel.hLine(ctx, ox - 4, oy - 3, totalW, P.teal2);
      G.Pixel.hLine(ctx, ox - 4, oy + 16, totalW, P.ink);

      let cursorX = ox;
      for (let c = 0; c < chars.length; c++) {
        const glyph = STENCIL_GLYPHS[chars[c]];
        if (!glyph) {
          cursorX += 12;
          continue;
        }
        for (let r = 0; r < glyph.length; r++) {
          const row = glyph[r];
          for (let col = 0; col < row.length; col++) {
            if (row[col] !== "1") continue;
            // 轻微斑驳脱漆效果（确定性哈希，每帧完全一致）
            const chip = ((c * 17 + r * 31 + col * 13) % 19) === 0;
            const color = chip ? P.brown3 : r < 2 ? P.cream0 : P.tan0;
            ctx.fillStyle = color;
            ctx.fillRect(cursorX + col * 2, oy + r * 2, 2, 2);
          }
        }
        cursorX += 12;
      }
    }

    // ==================== Pass 2：动态物件与 Y-Sort 绘制 ====================

    drawDynamicProps(_ctx, time, yList) {
      const P = G.CONFIG.PAL;
      const sprites = this.engine ? this.engine.sprites : null;

      // 1. 12F 电梯面板微弱红点（呼吸闪烁）
      yList.push({
        y: 44,
        draw: (wctx, camera) => {
          const ox = camera ? camera.ix : 0;
          const oy = camera ? camera.iy : 0;
          const pulse = 0.42 + 0.52 * (0.5 + 0.5 * Math.sin(time * 2.4));
          wctx.save();
          wctx.globalAlpha = pulse;
          wctx.fillStyle = P.rust1;
          wctx.fillRect(102 - ox, 25 - oy, 3, 2);
          wctx.fillStyle = P.orange0;
          wctx.fillRect(103 - ox, 25 - oy, 1, 1);
          wctx.restore();
        },
      });

      // 2. 8F 转角：卡住的停摆配送机器人 + 未送出的纸箱包裹
      yList.push({
        y: 228,
        draw: (wctx, camera) => {
          const ox = camera ? camera.ix : 0;
          const oy = camera ? camera.iy : 0;
          const rx = 31 - ox;
          const ry = 203 - oy;

          // 机身落地斜影
          wctx.fillStyle = "rgba(11, 10, 12, 0.38)";
          wctx.fillRect(rx + 1, ry + 23, 24, 5);

          const botSpr = sprites ? sprites.get("furn_robot_off") : null;
          if (botSpr) {
            wctx.drawImage(botSpr, rx, ry + 2);
          } else {
            G.Pixel.bevelRect(wctx, rx + 3, ry + 8, 16, 16, P.cream0, P.cream1, P.tan0, P.ink);
            G.Pixel.px(wctx, rx + 5, ry + 10, 12, 6, P.night0);
          }

          // 机器人顶盘上未送出的配送纸箱（微微歪斜）
          G.Pixel.bevelRect(wctx, rx + 4, ry - 4, 14, 9, P.wood1, P.tan1, P.brown2, P.ink);
          G.Pixel.hLine(wctx, rx + 6, ry - 1, 10, P.cream0); // 封箱胶带
          G.Pixel.px(wctx, rx + 13, ry + 1, 3, 2, P.rust1); // 未签收红标

          // 停摆红灯极微弱闪点
          const blink = Math.sin(time * 1.9) > 0.72 ? 0.55 : 0.15;
          wctx.save();
          wctx.globalAlpha = blink;
          wctx.fillStyle = P.rust1;
          wctx.fillRect(rx + 10, ry + 20, 2, 2);
          wctx.restore();
        },
      });

      // 3. 4F 住户门纸条微弱纸角反光提示
      yList.push({
        y: 426,
        draw: (wctx, camera) => {
          const ox = camera ? camera.ix : 0;
          const oy = camera ? camera.iy : 0;
          const glint = 0.4 + 0.45 * Math.sin(time * 3.1);
          wctx.save();
          wctx.globalAlpha = glint;
          wctx.fillStyle = P.cream1;
          wctx.fillRect(259 - ox, 394 - oy, 2, 1);
          wctx.restore();
        },
      });

      // 4. 1F 单元出口门缝暖金晨光脉动高光线
      yList.push({
        y: 612,
        draw: (wctx, camera) => {
          const ox = camera ? camera.ix : 0;
          const oy = camera ? camera.iy : 0;
          const pulse = 0.7 + 0.3 * Math.sin(time * 2.5);
          wctx.save();
          wctx.globalAlpha = pulse;
          wctx.fillStyle = P.cream1;
          wctx.fillRect(128 - ox, 608 - oy, 44, 3);
          wctx.fillStyle = P.amber0;
          wctx.fillRect(126 - ox, 605 - oy, 48, 2);
          wctx.restore();
        },
      });

      // 5. 同行邻居老人（Y-Sort 融入楼梯间深度，提一盏暖琥珀小提灯）
      if (this._neighbor) {
        const n = this._neighbor;
        yList.push({
          y: Math.round(n.y),
          draw: (wctx, camera) => {
            this._drawNeighbor(wctx, camera, time);
          },
        });
      }
    }

    /** 绘制 20x30 像素邻居老人（银发、暖锈褐棉袄、温和步态、手提微光琥珀小灯） */
    _drawNeighbor(wctx, camera, time) {
      const n = this._neighbor;
      if (!n) return;
      const P = G.CONFIG.PAL;
      const ox = camera ? camera.ix : 0;
      const oy = camera ? camera.iy : 0;

      const frame = n.moving ? Math.floor(n.walkPhase) % 4 : 0;
      const bob = n.moving && (frame === 1 || frame === 3) ? -1 : 0;
      const stride = n.moving ? (frame === 1 ? 1 : frame === 3 ? -1 : 0) : 0;

      // 20x30 精灵以脚底 (n.x, n.y) 为中心对齐
      const x = Math.round(n.x - 10 - ox);
      const y = Math.round(n.y - 29 - oy);

      // 1. 柔和地面脚影
      wctx.fillStyle = "rgba(11, 10, 12, 0.34)";
      wctx.fillRect(Math.round(n.x - 6 - ox), Math.round(n.y - 2 - oy), 12, 3);

      // 2. 双腿与深褐旧布鞋（随步态轻微交替）
      wctx.fillStyle = P.ink;
      wctx.fillRect(x + 6, y + 23, 3, 6 + (stride > 0 ? 1 : 0));
      wctx.fillRect(x + 11, y + 23, 3, 6 + (stride < 0 ? 1 : 0));
      wctx.fillStyle = P.brown0;
      wctx.fillRect(x + 6, y + 23, 2, 4);
      wctx.fillRect(x + 11, y + 23, 2, 4);
      wctx.fillStyle = P.shadow;
      wctx.fillRect(x + 5, y + 27 + (stride > 0 ? 1 : 0), 4, 2);
      wctx.fillRect(x + 11, y + 27 + (stride < 0 ? 1 : 0), 4, 2);

      // 3. 暖锈褐/浅驼色厚棉袄躯干 (y+11..y+24)
      const by = y + bob;
      wctx.fillStyle = P.ink;
      wctx.fillRect(x + 4, by + 11, 12, 14);
      wctx.fillStyle = P.rust0;
      wctx.fillRect(x + 5, by + 12, 10, 12);
      // 肩部与衣襟暖色高光
      wctx.fillStyle = P.rust1;
      wctx.fillRect(x + 5, by + 12, 10, 4);
      wctx.fillRect(x + 6, by + 16, 4, 7);
      // 柔和浅驼围巾/领口
      wctx.fillStyle = P.tan0;
      wctx.fillRect(x + 6, by + 11, 8, 2);
      wctx.fillStyle = P.cream0;
      wctx.fillRect(x + 8, by + 11, 4, 1);
      // 前襟扣子（背对时不画）
      if (n.dir !== 1) {
        wctx.fillStyle = P.brown0;
        wctx.fillRect(x + 9, by + 15, 1, 8);
        wctx.fillStyle = P.tan1;
        wctx.fillRect(x + 10, by + 16, 1, 1);
        wctx.fillRect(x + 10, by + 19, 1, 1);
      }

      // 4. 头部、柔和银发与面庞 (y+2..y+11)
      wctx.fillStyle = P.ink;
      wctx.fillRect(x + 5, by + 2, 10, 10);
      // 银白头发轮廓
      wctx.fillStyle = P.teal7;
      wctx.fillRect(x + 6, by + 3, 8, 4);
      wctx.fillStyle = P.cream1;
      wctx.fillRect(x + 7, by + 3, 6, 2);
      wctx.fillStyle = P.night4;
      wctx.fillRect(x + 6, by + 6, 8, 1);

      if (n.dir === 1) {
        // 背向：满头银发后脑勺
        wctx.fillStyle = P.teal7;
        wctx.fillRect(x + 6, by + 6, 8, 4);
        wctx.fillStyle = P.night4;
        wctx.fillRect(x + 6, by + 9, 8, 2);
      } else {
        // 正面或侧向：温暖面庞与轻微慈祥眉眼
        wctx.fillStyle = P.tan1;
        wctx.fillRect(x + 6, by + 6, 8, 5);
        wctx.fillStyle = P.cream0;
        wctx.fillRect(x + 7, by + 6, 6, 3);
        // 鬓角银发
        wctx.fillStyle = P.teal7;
        wctx.fillRect(x + 6, by + 6, 1, 3);
        wctx.fillRect(x + 13, by + 6, 1, 3);
        // 眼睛
        wctx.fillStyle = P.ink;
        if (n.dir === 2) {
          wctx.fillRect(x + 7, by + 8, 1, 1);
          wctx.fillRect(x + 10, by + 8, 1, 1);
        } else if (n.dir === 3) {
          wctx.fillRect(x + 9, by + 8, 1, 1);
          wctx.fillRect(x + 12, by + 8, 1, 1);
        } else {
          wctx.fillRect(x + 8, by + 8, 1, 1);
          wctx.fillRect(x + 11, by + 8, 1, 1);
        }
      }

      // 5. 右手微抬提着的一盏暖琥珀小提灯（位于 n.x+6, n.y-12 附近，与点光源精确对齐）
      const sway = n.moving ? (frame === 1 ? 1 : frame === 3 ? -1 : 0) : 0;
      const lx = x + 14 + sway;
      const ly = by + 14;
      // 伸出的暖色棉袖与手
      wctx.fillStyle = P.rust1;
      wctx.fillRect(x + 13, by + 14, 3, 3);
      wctx.fillStyle = P.tan1;
      wctx.fillRect(lx, ly, 2, 2);
      // 提灯铁丝提梁与灯顶
      wctx.fillStyle = P.brown3;
      wctx.fillRect(lx + 1, ly + 1, 2, 1);
      wctx.fillStyle = P.ink;
      wctx.fillRect(lx, ly + 2, 4, 5);
      // 温暖闪烁灯芯（琥珀外圈 + 奶白亮芯）
      const glowBright = Math.sin(time * 5.2) > -0.25;
      wctx.fillStyle = P.amber0;
      wctx.fillRect(lx + 1, ly + 3, 2, 3);
      wctx.fillStyle = glowBright ? P.cream1 : P.orange1;
      wctx.fillRect(lx + 1, ly + 4, 1, 1);
    }

    // ==================== Pass 4：深暗楼梯间光照 + 手电微颤 + 1F 暖金门缝日光 ====================

    getAmbientColor() {
      return "rgba(8, 13, 20, 0.90)";
    }

    getLights(state, time) {
      const lights = [];
      const P = G.CONFIG.PAL;
      const center = this.player.getCenter();

      // 1. 玩家冷白手电锥形光（带极克制的手持呼吸微颤）
      if (state && state.equipped === "flashlight") {
        const flicker =
          0.95 + 0.032 * Math.sin(time * 4.7) + 0.018 * Math.sin(time * 13.1);
        lights.push({
          type: "cone",
          x: center.x,
          y: center.y,
          angle: this.player.aimAngle,
          length: 176,
          spread: 118,
          intensity: 0.96 * flicker,
          glowAlpha: 0.17 * flicker,
          bloom: true,
          bloomAlpha: 0.44,
        });
      } else {
        // 兜底暗适应轮廓光（防止未持手电直跳调试时完全失明）
        lights.push({
          type: "point",
          x: center.x,
          y: center.y,
          radius: 56,
          intensity: 0.52,
          tint: "cool",
          glowAlpha: 0.08,
        });
      }

      // 2. 12F 停摆电梯面板微弱红点微光
      lights.push({
        type: "point",
        x: 103,
        y: 26,
        radius: 22,
        intensity: 0.28,
        tint: "warm",
        glowAlpha: 0.12,
      });

      // 2.5. 同行老人的温暖手提灯点光源（轻柔呼吸微颤，与玩家冷白手电形成暖冷呼应）
      if (this._neighbor) {
        const lanternBreath =
          0.93 + 0.05 * Math.sin(time * 3.4) + 0.02 * Math.sin(time * 9.7);
        lights.push({
          type: "point",
          x: this._neighbor.x + 6,
          y: this._neighbor.y - 12,
          radius: 48 * (0.97 + 0.03 * Math.sin(time * 2.6)),
          intensity: 0.72 * lanternBreath,
          tint: "warm",
          glowAlpha: 0.17 * lanternBreath,
          bloom: true,
          bloomAlpha: 0.34 * lanternBreath,
        });
      }

      // 3. 1F 单元出口门底涌入的暖金清晨阳光多边形 + 温暖 Bloom
      const sunPulse = 0.94 + 0.06 * Math.sin(time * 1.9);
      lights.push({
        type: "polygon",
        points: [
          { x: 126, y: 604 },
          { x: 174, y: 604 },
          { x: 214, y: 526 },
          { x: 86, y: 526 },
        ],
        intensity: 0.94 * sunPulse,
        color: P.cream1,
        glowAlpha: 0.26,
        bloom: true,
        bloomAlpha: 0.54,
      });

      lights.push({
        type: "point",
        x: 150,
        y: 594,
        radius: 116 * sunPulse,
        intensity: 0.92,
        tint: "warm",
        glowAlpha: 0.28,
        bloom: true,
        bloomAlpha: 0.56,
      });

      return lights;
    }

    // ==================== 每帧更新：邻居面包屑延迟跟随、楼层对话与 1F 暖光浮尘 ====================

    onSceneUpdate(dt) {
      if (this._neighbor) {
        this._updateNeighbor(dt);
        this._updateCompanionDialogue(dt);
      } else {
        this._updateSoloThoughts();
      }

      if (!this.engine || !this.engine.particles) return;
      const P = G.CONFIG.PAL;

      this._dustTimer += dt;
      if (this._dustTimer >= 0.28) {
        this._dustTimer = 0;
        this.engine.particles.emit("dustMote", {
          x: 106 + Math.random() * 88,
          y: 540 + Math.random() * 58,
          color: Math.random() < 0.6 ? P.cream1 : P.amber0,
          alpha: 0.62,
        });
      }
    }

    /** 检测邻居脚底候选位置是否与楼梯间任何隔墙/障碍相交 */
    _neighborCollides(nx, ny, colliders) {
      if (!colliders || colliders.length === 0) return false;
      const hw = 5;
      const hh = 3;
      const box = {
        x: nx - hw,
        y: ny - hh * 2,
        w: hw * 2,
        h: hh * 2,
      };
      for (let i = 0; i < colliders.length; i++) {
        if (G.Math.rectIntersects(box, colliders[i])) {
          return true;
        }
      }
      return false;
    }

    /** 邻居面包屑轨迹延迟跟随（记录玩家每 3.5px 路径采样，落后 ~9 步约 32px 平滑尾随） */
    _updateNeighbor(dt) {
      const n = this._neighbor;
      const p = this.player;
      if (!n || !p || !Number.isFinite(dt) || dt <= 0) return;

      const sampleDist = 3.5;
      const maxSamples = 48;
      const lagSteps = 9;

      const pdx = p.x - n.x;
      const pdy = p.y - n.y;
      const distToPlayer = Math.hypot(pdx, pdy);

      // 1. 刚进入 12F 时先原地静候并面向玩家，待玩家走近或越过老人身边再开始结伴跟随
      if (!this._neighborEngaged) {
        if (Math.abs(pdx) > Math.abs(pdy)) {
          n.dir = pdx < 0 ? 2 : 3;
        } else {
          n.dir = pdy < 0 ? 1 : 0;
        }
        n.moving = false;
        n.walkPhase = 0;

        if (distToPlayer <= 26 || p.x >= 112 || p.y >= 104) {
          this._neighborEngaged = true;
          this._trail.push({ x: p.x, y: p.y, dir: p.dir });
        }

        n.headPos.x = n.x;
        n.headPos.y = n.y - 32;
        return;
      }

      // 2. 玩家每移动 >= 3.5px 追加一枚面包屑采样（最多保留 48 枚）
      if (this._trail.length === 0) {
        this._trail.push({ x: p.x, y: p.y, dir: p.dir });
      } else {
        const last = this._trail[this._trail.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) >= sampleDist) {
          this._trail.push({ x: p.x, y: p.y, dir: p.dir });
          if (this._trail.length > maxSamples) {
            this._trail.shift();
          }
        }
      }

      // 3. 锁定轨迹头部往后约 9 步 (~32px) 的目标采样点
      const targetIdx = Math.max(0, this._trail.length - 1 - lagSteps);
      const target = this._trail[targetIdx];
      const dx = target.x - n.x;
      const dy = target.y - n.y;
      const distToTarget = Math.hypot(dx, dy);

      const hasLag = this._trail.length > lagSteps;
      const shouldMove = (hasLag || distToPlayer > 28) && distToTarget > 1.5 && distToPlayer >= 20;

      if (shouldMove) {
        const bounds = this.getBounds();
        const colliders = this.getColliders();
        const lerpT = 1 - Math.exp(-8.5 * dt);
        const stepX = dx * lerpT;
        const stepY = dy * lerpT;

        // 轴分离平滑移动 + 边界/隔墙碰撞防穿模保护
        const hw = 5;
        const hh = 3;
        let nextX = n.x + stepX;
        if (bounds) {
          nextX = G.Math.clamp(nextX, bounds.x + hw, bounds.x + bounds.w - hw);
        }
        if (Number.isFinite(nextX) && !this._neighborCollides(nextX, n.y, colliders)) {
          n.x = nextX;
        }

        let nextY = n.y + stepY;
        if (bounds) {
          nextY = G.Math.clamp(nextY, bounds.y + hh * 2, bounds.y + bounds.h);
        }
        if (Number.isFinite(nextY) && !this._neighborCollides(n.x, nextY, colliders)) {
          n.y = nextY;
        }

        if (Math.abs(dx) > Math.abs(dy)) {
          n.dir = dx < 0 ? 2 : 3;
        } else {
          n.dir = dy < 0 ? 1 : 0;
        }
        n.moving = true;
        n.walkPhase = (n.walkPhase + dt * 5.8) % 4;
      } else {
        n.moving = false;
        n.walkPhase = 0;
        if (distToPlayer > 2) {
          if (Math.abs(pdx) > Math.abs(pdy)) {
            n.dir = pdx < 0 ? 2 : 3;
          } else {
            n.dir = pdy < 0 ? 1 : 0;
          }
        }
      }

      // 原地更新 headPos 对象坐标（保持对象引用供 ThoughtSystem 实时追踪）
      n.headPos.x = n.x;
      n.headPos.y = n.y - 32;
    }

    /** 独行下楼轻量内心独白（与结伴路线形成安静冷清的对照） */
    _updateSoloThoughts() {
      const p = this.player;
      const eng = this.engine;
      const events = eng ? eng.events : null;
      if (!p || !events) return;
      if (eng.monologue && eng.monologue.isOpen()) return;

      if (!this._soloSpoken[1] && p.y >= 215) {
        this._soloSpoken[1] = true;
        events.emit("thought:show", {
          text: "转角漆黑一片，手电光扫过去，连呼吸声都在墙面间轻轻弹回来。",
          duration: 4.2,
        });
        return;
      }

      if (!this._soloSpoken[2] && p.y >= 520) {
        this._soloSpoken[2] = true;
        events.emit("thought:show", {
          text: "门缝底漏进一道亮得发白的晨光，隔着厚铁门都能闻到外头的草气。",
          duration: 4.4,
        });
      }
    }

    /** 结伴下楼六层自然触发气泡（全部锚定至老人动态头顶 headPos 引用，温和节奏不生硬截断） */
    _updateCompanionDialogue(dt) {
      const n = this._neighbor;
      const p = this.player;
      const eng = this.engine;
      const events = eng ? eng.events : null;
      if (!n || !p || !events) return;
      if (eng.monologue && eng.monologue.isOpen()) return;

      this._companionTimer += dt;
      const bubbleIdle = !(eng.thought && eng.thought.active);
      const sinceLast = this._companionTimer - this._companionLastBeatAt;
      const canAdvance = bubbleIdle || sinceLast >= 2.6;

      // Beat 0（12F，进入后 0.7s）
      if (!this._companionSpoken[0] && this._companionTimer >= 0.7) {
        this._companionSpoken[0] = true;
        this._companionLastBeatAt = this._companionTimer;
        events.emit("thought:show", {
          text: "老人：慢点走，台阶上全是灰。多亏你昨晚那顿热饭，不然今早我两条腿真打哆嗦。",
          worldPos: n.headPos,
          duration: 4.6,
        });
        return;
      }

      // Beat 1（10F，player.y >= 135）
      if (!this._companionSpoken[1] && p.y >= 135 && canAdvance) {
        this._companionSpoken[1] = true;
        this._companionLastBeatAt = this._companionTimer;
        events.emit("thought:show", {
          text: "老人：头两天我还坐在藤椅里干等，以为物业换个保险丝就能来电，哪想到一停四天。",
          worldPos: n.headPos,
          duration: 4.6,
        });
        return;
      }

      // Beat 2（8F，player.y >= 215，途经卡住的配送机器人）
      if (!this._companionSpoken[2] && p.y >= 215 && canAdvance) {
        this._companionSpoken[2] = true;
        this._companionLastBeatAt = this._companionTimer;
        events.emit("thought:show", {
          text: "老人：瞧这小铁箱——平时在楼道里滴滴叫着催人让路，没了电，连一级台阶都跨不过去。",
          worldPos: n.headPos,
          duration: 4.8,
        });
        return;
      }

      // Beat 3（6F，player.y >= 295）
      if (!this._companionSpoken[3] && p.y >= 295 && canAdvance) {
        this._companionSpoken[3] = true;
        this._companionLastBeatAt = this._companionTimer;
        events.emit("thought:show", {
          text: "老人：听楼下喊话，整个片区的电网和云端一起断了，好几户头两天连智能门锁都打不开。",
          worldPos: n.headPos,
          duration: 4.8,
        });
        return;
      }

      // Beat 4（4F，player.y >= 375，途经 402 住户门纸条）
      if (!this._companionSpoken[4] && p.y >= 375 && canAdvance) {
        this._companionSpoken[4] = true;
        this._companionLastBeatAt = this._companionTimer;
        events.emit("thought:show", {
          text: "老人：402 小两口天没亮就拎着水壶下去了，门上留了条子，说南门草坪搭砖头烧水呢。",
          worldPos: n.headPos,
          duration: 4.8,
        });
        return;
      }

      // Beat 5（1F，player.y >= 520，临近门底暖金光缝）
      if (!this._companionSpoken[5] && p.y >= 520 && (bubbleIdle || sinceLast >= 1.6)) {
        this._companionSpoken[5] = true;
        this._companionLastBeatAt = this._companionTimer;
        events.emit("thought:show", {
          text: "老人：哎，膝盖总算熬到头了……瞧门缝底那道光，真亮堂。你先推门吧。",
          worldPos: n.headPos,
          duration: 4.8,
        });
      }
    }
  }

  G.SceneStairwell = SceneStairwell;
})(window.G = window.G || {});
