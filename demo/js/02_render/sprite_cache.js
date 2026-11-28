/* ============================================================
   02_render/sprite_cache.js
   享元资源池（Flyweight Pattern）
   初始化时一次性将角色 4x4 帧表、地板/壁纸/地毯纹理及家具精灵
   预烘焙到离屏 Canvas，运行时零重绘、纯 drawImage
   ============================================================ */
(function (G) {
  "use strict";

  class SpriteCache {
    constructor() {
      /** @type {Map<string, HTMLCanvasElement>} */
      this._cache = new Map();
      this._baked = false;
    }

    /** 获取缓存的离屏 Canvas */
    get(key) {
      return this._cache.get(key) || null;
    }

    /** 检查是否已缓存 */
    has(key) {
      return this._cache.has(key);
    }

    /** 手动注册或覆盖自定义精灵 */
    set(key, canvas) {
      this._cache.set(key, canvas);
    }

    /** 一次性烘焙全部基础精灵与纹理 */
    bakeAll() {
      if (this._baked) return;
      this._bakePlayerSheet();
      this._bakeTextures();
      this._bakeBedroomFurniture();
      this._bakeLivingFurniture();
      this._bakeKitchenFurniture();
      this._bakeBalconyFurniture();
      this._bakeEntrywayFurniture();
      this._baked = true;
    }

    // ==================== 1. 主角 4方向 x 4帧 SpriteSheet (80x128) ====================
    // 单元格尺寸：20x32
    // 行 (dir): 0=下(面朝镜头), 1=上(背对), 2=左, 3=右
    // 列 (frame): 0=站立, 1=迈左脚, 2=站立呼吸, 3=迈右脚
    _bakePlayerSheet() {
      const CW = 20;
      const CH = 32;
      const { canvas, ctx } = G.Pixel.makeCanvas(CW * 4, CH * 4);

      for (let dir = 0; dir < 4; dir++) {
        for (let frame = 0; frame < 4; frame++) {
          this._drawPlayerFrame(ctx, frame * CW, dir * CH, dir, frame);
        }
      }

      this._cache.set("player_sheet", canvas);
    }

    _drawPlayerFrame(ctx, ox, oy, dir, frame) {
      const P = G.CONFIG.PAL;
      const px = (x, y, w, h, c) => {
        ctx.fillStyle = c;
        ctx.fillRect(ox + x, oy + y, w, h);
      };

      // 行走上下微颠（迈步帧上抬 1px）
      const bob = frame === 1 || frame === 3 ? -1 : 0;
      const stepA = frame === 1;
      const stepB = frame === 3;
      const isSide = dir === 2 || dir === 3;
      const flip = dir === 3; // 朝右时镜像水平偏移

      const fx = (x, w) => (flip ? 20 - x - w : x);

      // 1. 脚底微阴影（贴地不随 bob 浮动）
      px(5, 29, 10, 2, "rgba(11, 10, 12, 0.35)");

      // 2. 双腿与短靴
      if (!isSide) {
        const ly = stepA ? 25 : stepB ? 27 : 26;
        const ry = stepB ? 25 : stepA ? 27 : 26;
        // 裤腿
        px(6, 23 + bob, 3, ly - (23 + bob) + 2, P.night0);
        px(11, 23 + bob, 3, ry - (23 + bob) + 2, P.night0);
        px(7, 23 + bob, 1, 3, P.night1);
        px(12, 23 + bob, 1, 3, P.night1);
        // 靴子
        px(5, ly + 1, 4, 3, P.ink);
        px(6, ly + 1, 2, 2, P.brown2);
        px(11, ry + 1, 4, 3, P.ink);
        px(12, ry + 1, 2, 2, P.brown2);
      } else {
        // 侧身迈步错位
        const frontLegX = stepA ? 7 : stepB ? 11 : 9;
        const backLegX = stepA ? 11 : stepB ? 7 : 9;
        // 后腿
        px(fx(backLegX, 3), 23 + bob, 3, 5, P.ink);
        px(fx(backLegX, 3), 27, 3, 3, P.brown1);
        // 前腿
        px(fx(frontLegX, 3), 23 + bob, 3, 5, P.night1);
        px(fx(frontLegX - 1, 4), 27, 4, 3, P.ink);
        px(fx(frontLegX, 2), 27, 2, 2, P.brown2);
      }

      // 3. 青绿风衣躯干（Eastward 招牌配色）
      if (!isSide) {
        // 外描边
        px(4, 14 + bob, 12, 11, P.ink);
        // 风衣主体
        px(5, 15 + bob, 10, 9, P.teal3);
        px(6, 15 + bob, 8, 8, P.teal4);
        // 肩部与衣襟高光
        px(6, 15 + bob, 8, 2, P.teal5);
        px(5, 22 + bob, 10, 2, P.teal2);

        if (dir === 0) {
          // 正面衣襟中缝与双排扣
          px(9, 17 + bob, 2, 7, P.teal2);
          px(8, 18 + bob, 1, 1, P.tan1);
          px(8, 21 + bob, 1, 1, P.tan1);
          // 两侧袖子与小手
          const lArmY = stepB ? 16 : stepA ? 18 : 17;
          const rArmY = stepA ? 16 : stepB ? 18 : 17;
          px(3, lArmY + bob, 2, 5, P.ink);
          px(4, lArmY + bob, 1, 4, P.teal3);
          px(3, lArmY + 4 + bob, 2, 2, P.tan1);
          px(15, rArmY + bob, 2, 5, P.ink);
          px(15, rArmY + bob, 1, 4, P.teal3);
          px(15, rArmY + 4 + bob, 2, 2, P.tan1);
        } else {
          // 背面棕色帆布背包
          px(5, 15 + bob, 10, 8, P.ink);
          px(6, 16 + bob, 8, 6, P.brown3);
          px(6, 16 + bob, 8, 2, P.wood0);
          px(7, 19 + bob, 6, 1, P.brown1);
          px(9, 18 + bob, 2, 2, P.amber0); // 铜扣
        }
      } else {
        // 侧面躯干 + 背后背包轮廓
        // 背包（在角色后方）
        px(fx(12, 5), 15 + bob, 5, 8, P.ink);
        px(fx(13, 3), 16 + bob, 3, 6, P.brown3);
        px(fx(13, 3), 16 + bob, 3, 2, P.wood0);
        px(fx(14, 1), 19 + bob, 1, 2, P.amber0);

        // 风衣侧面
        px(fx(6, 8), 14 + bob, 8, 11, P.ink);
        px(fx(7, 6), 15 + bob, 6, 9, P.teal4);
        px(fx(7, 5), 15 + bob, 5, 2, P.teal5);
        px(fx(7, 6), 22 + bob, 6, 2, P.teal2);

        // 摆动手臂
        const armShift = stepA ? -1 : stepB ? 1 : 0;
        px(fx(8 + armShift, 3), 17 + bob, 3, 5, P.teal2);
        px(fx(8 + armShift, 2), 17 + bob, 2, 4, P.teal5);
        px(fx(8 + armShift, 2), 21 + bob, 2, 2, P.tan1);
      }

      // 4. 锈红围巾（高辨识度暖色视觉锚点）
      if (!isSide) {
        px(5, 13 + bob, 10, 3, P.ink);
        px(6, 13 + bob, 8, 2, P.rust1);
        px(7, 13 + bob, 6, 1, P.orange0);
        if (dir === 0) {
          // 垂落的小围巾角
          px(11, 15 + bob, 2, 3, P.rust1);
          px(11, 15 + bob, 1, 2, P.orange0);
        }
      } else {
        px(fx(6, 8), 13 + bob, 8, 3, P.ink);
        px(fx(7, 6), 13 + bob, 6, 2, P.rust1);
        px(fx(7, 4), 13 + bob, 4, 1, P.orange0);
        // 向后微扬的围巾尾
        px(fx(13, 2), 14 + bob, 2, 2, P.rust0);
      }

      // 5. 头部与发型（比例清爽，轮廓干净）
      if (!isSide) {
        // 头部轮廓
        px(5, 3 + bob, 10, 10, P.ink);
        // 头发底色
        px(6, 4 + bob, 8, 9, P.brown1);
        px(6, 4 + bob, 8, 2, P.brown2);
        px(7, 4 + bob, 5, 1, P.brown3); // 头顶柔光

        if (dir === 0) {
          // 脸部
          px(6, 7 + bob, 8, 6, P.cream0);
          px(6, 12 + bob, 8, 1, P.tan1);
          // 齐刘海与碎发
          px(6, 6 + bob, 8, 2, P.brown1);
          px(7, 7 + bob, 2, 1, P.brown1);
          px(12, 7 + bob, 2, 1, P.brown1);
          // 眼睛（2px 高，沉静耐看）
          px(7, 9 + bob, 1, 2, P.ink);
          px(12, 9 + bob, 1, 2, P.ink);
        } else {
          // 背面后脑勺发丝层次
          px(6, 6 + bob, 8, 6, P.brown1);
          px(7, 5 + bob, 6, 2, P.brown2);
          px(6, 11 + bob, 8, 2, P.brown0);
        }
      } else {
        // 侧脸与侧发
        px(fx(5, 10), 3 + bob, 10, 10, P.ink);
        px(fx(6, 8), 4 + bob, 8, 9, P.brown1);
        px(fx(7, 6), 4 + bob, 6, 2, P.brown2);
        px(fx(8, 4), 4 + bob, 4, 1, P.brown3);
        // 脸部（朝向左侧 x=6..9）
        px(fx(6, 4), 7 + bob, 4, 6, P.cream0);
        px(fx(6, 4), 12 + bob, 4, 1, P.tan1);
        // 前额刘海
        px(fx(6, 3), 6 + bob, 3, 2, P.brown1);
        // 侧眼
        px(fx(7, 1), 9 + bob, 1, 2, P.ink);
      }
    }

    // ==================== 2. 干净程序化纹理（无脏噪） ====================
    _bakeTextures() {
      this._bakeWoodFloor();
      this._bakeWallpaper();
      this._bakeRug();
      this._bakeTileFloor();
      this._bakeBalconyFloor();
    }

    /** 64x32 可平铺暖木地板（仅接缝与 1px 阶梯高光，零杂点） */
    _bakeWoodFloor() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(64, 32);
      const plankH = 8;
      const tones = [P.wood0, P.brown3, P.wood0, P.wood1];
      const joints = [18, 46, 8, 34];

      for (let row = 0; row < 4; row++) {
        const y = row * plankH;
        const base = tones[row];
        G.Pixel.px(ctx, 0, y, 64, plankH, base);
        // 顶部 1px 暖高光边
        G.Pixel.hLine(ctx, 0, y + 1, 64, row === 1 ? P.wood0 : P.wood1);
        // 底部 1px 清晰木板接缝
        G.Pixel.hLine(ctx, 0, y + plankH - 1, 64, P.brown1);
        // 极克制的 1px 水平木纹线
        G.Pixel.hLine(ctx, (row * 13) % 40, y + 4, 14, P.brown2);
        // 错缝垂直拼口与 1px 钉孔
        const jx = joints[row];
        G.Pixel.vLine(ctx, jx, y, plankH, P.brown1);
        G.Pixel.px(ctx, jx + 2, y + 2, 1, 1, P.brown2);
        G.Pixel.px(ctx, jx + 2, y + 5, 1, 1, P.brown2);
      }

      this._cache.set("tex_wood_floor", canvas);
    }

    /** 32x32 可平铺暖色竖纹壁纸 */
    _bakeWallpaper() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(32, 32);
      G.Pixel.px(ctx, 0, 0, 32, 32, P.tan0);
      for (let x = 0; x < 32; x += 4) {
        G.Pixel.vLine(ctx, x, 0, 32, P.tan1);
      }
      // 极细腻的菱形织点
      for (let y = 4; y < 32; y += 8) {
        for (let x = 2; x < 32; x += 8) {
          G.Pixel.px(ctx, x, y, 1, 1, P.wood1);
        }
      }
      this._cache.set("tex_wallpaper", canvas);
    }

    /** 84x52 卧室编织地毯 */
    _bakeRug() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(84, 52);
      // 左右流苏
      for (let y = 3; y < 49; y += 3) {
        G.Pixel.hLine(ctx, 0, y, 3, P.cream0);
        G.Pixel.hLine(ctx, 81, y, 3, P.cream0);
      }
      // 主体
      G.Pixel.bevelRect(ctx, 3, 1, 78, 50, P.rust0, P.rust1, P.red1, P.brown0);
      // 内花纹框
      G.Pixel.bevelRect(ctx, 7, 5, 70, 42, P.rust1, P.orange0, P.rust0, P.tan0);
      G.Pixel.bevelRect(ctx, 13, 11, 58, 30, P.red1, P.rust0, P.red0, P.cream0);
      // 中心几何暖纹
      G.Pixel.px(ctx, 38, 22, 8, 8, P.tan0);
      G.Pixel.px(ctx, 40, 24, 4, 4, P.cream0);
      this._cache.set("tex_rug", canvas);
    }

    /** 32x32 简洁冷灰青厨房瓷砖（16x16 双格错色 + 1px 清晰接缝，零杂点） */
    _bakeTileFloor() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(32, 32);
      const tileSize = 16;

      for (let ty = 0; ty < 2; ty++) {
        for (let tx = 0; tx < 2; tx++) {
          const x = tx * tileSize;
          const y = ty * tileSize;
          const alt = (tx + ty) % 2 === 0;
          const fill = alt ? P.teal6 : P.teal5;
          const hi = alt ? P.teal7 : P.teal6;
          const lo = alt ? P.teal5 : P.teal4;
          G.Pixel.bevelRect(ctx, x, y, tileSize, tileSize, fill, hi, lo);
          // 顶部和左侧 1px 浅缝线
          G.Pixel.hLine(ctx, x, y + tileSize - 1, tileSize, P.teal3);
          G.Pixel.vLine(ctx, x + tileSize - 1, y, tileSize, P.teal3);
        }
      }
      // 极克制的瓷砖角落微高光点
      G.Pixel.px(ctx, 2, 2, 2, 1, P.teal7);
      G.Pixel.px(ctx, 18, 18, 2, 1, P.teal7);

      this._cache.set("tex_tile_floor", canvas);
    }

    /** 32x32 风化冷灰水泥阳台地砖（结构化拼缝 + 克制裂纹，零脏噪） */
    _bakeBalconyFloor() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(32, 32);

      // 底层冷灰蓝水泥块
      G.Pixel.bevelRect(ctx, 0, 0, 16, 16, P.night2, P.night3, P.night1);
      G.Pixel.bevelRect(ctx, 16, 0, 16, 16, P.night2, P.night3, P.night1);
      G.Pixel.bevelRect(ctx, 0, 16, 16, 16, P.night2, P.night3, P.night1);
      G.Pixel.bevelRect(ctx, 16, 16, 16, 16, P.night2, P.night3, P.night1);

      // 砖缝
      G.Pixel.hLine(ctx, 0, 15, 32, P.night0);
      G.Pixel.hLine(ctx, 0, 31, 32, P.night0);
      G.Pixel.vLine(ctx, 15, 0, 32, P.night0);
      G.Pixel.vLine(ctx, 31, 0, 32, P.night0);

      // 极克制的风化细线（非随机噪点）
      G.Pixel.hLine(ctx, 4, 6, 5, P.night1);
      G.Pixel.hLine(ctx, 21, 23, 6, P.night1);
      G.Pixel.px(ctx, 26, 24, 2, 1, P.night1);
      G.Pixel.px(ctx, 10, 20, 2, 1, P.night3);

      this._cache.set("tex_balcony_floor", canvas);
    }

    // ==================== 3. 卧室可复用家具精灵 ====================
    _bakeBedroomFurniture() {
      this._bakeBed();
      this._bakeNightstand(true);
      this._bakeNightstand(false);
      this._bakeWardrobe();
      this._bakeDesk(true);
      this._bakeDesk(false);
      this._bakeChair();
      this._bakeRobot(true);
      this._bakeRobot(false);
      this._bakePlant();
      this._bakeClock();
      this._bakePoster();
    }

    /** 68x54 双人感木床（暖木框 + 青绿被子 + 奶油枕头） */
    _bakeBed() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(68, 54);

      // 床头木板
      G.Pixel.bevelRect(ctx, 0, 0, 68, 12, P.brown2, P.wood0, P.brown0, P.ink);
      G.Pixel.hLine(ctx, 4, 4, 60, P.brown3);
      // 床身木框
      G.Pixel.bevelRect(ctx, 1, 10, 66, 40, P.brown3, P.wood1, P.brown1, P.ink);
      // 床垫奶油底
      G.Pixel.bevelRect(ctx, 4, 11, 60, 35, P.cream0, P.cream1, P.tan1);
      // 两只枕头
      G.Pixel.bevelRect(ctx, 7, 13, 24, 11, P.cream1, P.cream1, P.tan0, P.brown3);
      G.Pixel.bevelRect(ctx, 37, 13, 24, 11, P.cream1, P.cream1, P.tan0, P.brown3);
      // 青绿棉被主体（带折痕与锈红边饰）
      G.Pixel.bevelRect(ctx, 4, 24, 60, 23, P.teal4, P.teal5, P.teal2, P.teal1);
      // 翻折被领
      G.Pixel.bevelRect(ctx, 4, 24, 60, 5, P.cream0, P.cream1, P.tan0);
      // 锈红装饰织带
      G.Pixel.px(ctx, 5, 39, 58, 4, P.rust1);
      G.Pixel.hLine(ctx, 5, 39, 58, P.orange0);
      // 床尾立板与床脚
      G.Pixel.bevelRect(ctx, 0, 47, 68, 5, P.brown2, P.wood0, P.brown0, P.ink);
      G.Pixel.px(ctx, 2, 51, 5, 3, P.ink);
      G.Pixel.px(ctx, 61, 51, 5, 3, P.ink);

      this._cache.set("furn_bed", canvas);
    }

    /** 24x28 床头柜 + 台灯（通电/断电双态） */
    _bakeNightstand(powerOn) {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(24, 28);

      // 柜体
      G.Pixel.bevelRect(ctx, 1, 10, 22, 16, P.brown3, P.wood1, P.brown1, P.ink);
      // 抽屉与铜拉手
      G.Pixel.bevelRect(ctx, 4, 13, 16, 5, P.wood0, P.tan0, P.brown2);
      G.Pixel.px(ctx, 10, 15, 4, 1, P.amber0);
      G.Pixel.bevelRect(ctx, 4, 19, 16, 5, P.wood0, P.tan0, P.brown2);
      G.Pixel.px(ctx, 10, 21, 4, 1, P.amber0);
      // 柜脚
      G.Pixel.px(ctx, 2, 26, 3, 2, P.ink);
      G.Pixel.px(ctx, 19, 26, 3, 2, P.ink);

      // 台灯底座与支架
      G.Pixel.px(ctx, 9, 10, 6, 2, P.brown1);
      G.Pixel.px(ctx, 11, 7, 2, 3, P.tan0);
      // 灯罩
      const shadeFill = powerOn ? P.cream0 : P.tan0;
      const shadeHi = powerOn ? P.cream1 : P.tan1;
      const shadeLo = powerOn ? P.amber0 : P.wood0;
      G.Pixel.bevelRect(ctx, 6, 1, 12, 7, shadeFill, shadeHi, shadeLo, P.ink);
      if (powerOn) {
        G.Pixel.hLine(ctx, 8, 6, 8, P.cream1);
      }

      this._cache.set(powerOn ? "furn_nightstand_on" : "furn_nightstand_off", canvas);
    }

    /** 30x56 高衣柜 */
    _bakeWardrobe() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(30, 56);

      // 主柜体
      G.Pixel.bevelRect(ctx, 0, 0, 30, 54, P.brown2, P.wood0, P.brown0, P.ink);
      // 顶部檐线
      G.Pixel.bevelRect(ctx, 0, 0, 30, 5, P.brown3, P.wood1, P.brown1, P.ink);
      // 双开门板
      G.Pixel.bevelRect(ctx, 3, 7, 11, 41, P.wood0, P.wood1, P.brown2, P.brown0);
      G.Pixel.bevelRect(ctx, 16, 7, 11, 41, P.wood0, P.wood1, P.brown2, P.brown0);
      // 门板内框线条
      G.Pixel.bevelRect(ctx, 5, 10, 7, 16, P.brown3, P.wood0, P.brown1);
      G.Pixel.bevelRect(ctx, 18, 10, 7, 16, P.brown3, P.wood0, P.brown1);
      // 黄铜拉手
      G.Pixel.px(ctx, 12, 27, 1, 4, P.amber0);
      G.Pixel.px(ctx, 17, 27, 1, 4, P.amber0);
      // 底部踢脚
      G.Pixel.px(ctx, 2, 54, 4, 2, P.ink);
      G.Pixel.px(ctx, 24, 54, 4, 2, P.ink);

      this._cache.set("furn_wardrobe", canvas);
    }

    /** 64x40 智能书桌 + 宽屏显示器（通电/断电双态） */
    _bakeDesk(powerOn) {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(64, 40);

      // 桌面
      G.Pixel.bevelRect(ctx, 0, 14, 64, 16, P.wood0, P.tan0, P.brown2, P.ink);
      // 桌腿与右侧抽屉柜
      G.Pixel.bevelRect(ctx, 2, 29, 5, 11, P.brown2, P.brown3, P.brown0, P.ink);
      G.Pixel.bevelRect(ctx, 44, 29, 18, 11, P.brown2, P.wood0, P.brown0, P.ink);
      G.Pixel.px(ctx, 50, 34, 6, 1, P.amber0);

      // 宽屏智能中控显示器
      G.Pixel.bevelRect(ctx, 14, 1, 34, 18, P.teal1, P.teal3, P.ink, P.ink);
      if (powerOn) {
        G.Pixel.px(ctx, 16, 3, 30, 14, P.teal2);
        // 简洁清晰的模拟日程仪表界面
        G.Pixel.px(ctx, 18, 5, 12, 3, P.teal6);
        G.Pixel.px(ctx, 18, 10, 18, 2, P.teal5);
        G.Pixel.px(ctx, 18, 13, 10, 2, P.amber0);
        G.Pixel.px(ctx, 34, 5, 10, 8, P.teal4);
        G.Pixel.px(ctx, 36, 7, 6, 4, P.cream0);
      } else {
        G.Pixel.px(ctx, 16, 3, 30, 14, P.night0);
        // 熄屏微弱斜反射
        G.Pixel.px(ctx, 18, 5, 4, 1, P.night1);
        G.Pixel.px(ctx, 20, 6, 4, 1, P.night1);
        // 断电指示灯（熄灭暗红）
        G.Pixel.px(ctx, 43, 16, 2, 1, P.red1);
      }
      // 底座
      G.Pixel.px(ctx, 28, 19, 6, 3, P.ink);
      G.Pixel.px(ctx, 24, 21, 14, 2, P.teal2);

      // 键盘与小咖啡杯
      G.Pixel.bevelRect(ctx, 20, 24, 22, 4, P.teal1, P.teal3, P.ink);
      G.Pixel.bevelRect(ctx, 52, 19, 6, 7, P.cream0, P.cream1, P.tan0, P.ink);
      G.Pixel.px(ctx, 53, 20, 4, 2, P.brown2);

      this._cache.set(powerOn ? "furn_desk_on" : "furn_desk_off", canvas);
    }

    /** 20x22 书桌椅 */
    _bakeChair() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(20, 22);
      // 椅背
      G.Pixel.bevelRect(ctx, 3, 1, 14, 9, P.teal3, P.teal4, P.teal1, P.ink);
      // 坐垫
      G.Pixel.bevelRect(ctx, 2, 10, 16, 7, P.teal4, P.teal5, P.teal2, P.ink);
      // 椅腿
      G.Pixel.px(ctx, 4, 17, 2, 5, P.ink);
      G.Pixel.px(ctx, 14, 17, 2, 5, P.ink);
      this._cache.set("furn_chair", canvas);
    }

    /** 22x26 送餐机器人（通电/停摆双态） */
    _bakeRobot(powerOn) {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(22, 26);

      // 顶部托盘
      G.Pixel.bevelRect(ctx, 2, 2, 18, 4, P.tan1, P.cream1, P.wood1, P.ink);
      // 机身圆润外壳
      G.Pixel.bevelRect(ctx, 3, 6, 16, 16, P.cream0, P.cream1, P.tan0, P.ink);
      // 屏幕面罩
      G.Pixel.bevelRect(ctx, 5, 8, 12, 7, P.night0, P.night1, P.ink, P.ink);
      if (powerOn) {
        // 微笑亮眼
        G.Pixel.px(ctx, 7, 10, 2, 2, P.teal6);
        G.Pixel.px(ctx, 13, 10, 2, 2, P.teal6);
        G.Pixel.px(ctx, 10, 18, 2, 2, P.amber0);
      } else {
        // 熄屏暗眼 + 停摆红点
        G.Pixel.px(ctx, 7, 11, 2, 1, P.night2);
        G.Pixel.px(ctx, 13, 11, 2, 1, P.night2);
        G.Pixel.px(ctx, 10, 18, 2, 2, P.rust0);
      }
      // 底部滚轮
      G.Pixel.px(ctx, 4, 22, 4, 3, P.ink);
      G.Pixel.px(ctx, 14, 22, 4, 3, P.ink);

      this._cache.set(powerOn ? "furn_robot_on" : "furn_robot_off", canvas);
    }

    /** 20x32 盆栽绿植 */
    _bakePlant() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(20, 32);

      // 陶土花盆
      G.Pixel.bevelRect(ctx, 4, 20, 12, 11, P.rust1, P.orange0, P.rust0, P.ink);
      G.Pixel.bevelRect(ctx, 3, 18, 14, 4, P.orange0, P.orange1, P.rust0, P.ink);
      // 枝叶层次
      G.Pixel.px(ctx, 9, 11, 2, 8, P.green1);
      G.Pixel.bevelRect(ctx, 3, 10, 7, 6, P.green2, P.green3, P.green0, P.ink);
      G.Pixel.bevelRect(ctx, 10, 9, 7, 6, P.green2, P.green4, P.green1, P.ink);
      G.Pixel.bevelRect(ctx, 6, 3, 8, 8, P.green3, P.green4, P.green1, P.ink);

      this._cache.set("furn_plant", canvas);
    }

    /** 16x16 墙面石英挂钟 */
    _bakeClock() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(16, 16);
      G.Pixel.bevelRect(ctx, 1, 1, 14, 14, P.brown2, P.wood1, P.brown0, P.ink);
      G.Pixel.px(ctx, 3, 3, 10, 10, P.cream1);
      G.Pixel.px(ctx, 7, 4, 2, 1, P.brown1); // 12点刻度
      G.Pixel.px(ctx, 7, 11, 2, 1, P.brown1); // 6点刻度
      G.Pixel.px(ctx, 7, 5, 1, 4, P.ink); // 分针
      G.Pixel.px(ctx, 7, 8, 4, 1, P.rust1); // 时针
      this._cache.set("furn_clock", canvas);
    }

    /** 24x28 装裱墙画/海报 */
    _bakePoster() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(24, 28);
      G.Pixel.bevelRect(ctx, 0, 0, 24, 28, P.brown2, P.wood1, P.brown0, P.ink);
      G.Pixel.px(ctx, 3, 3, 18, 22, P.cream0);
      // 极简日落山景小画
      G.Pixel.px(ctx, 4, 4, 16, 12, P.teal5);
      G.Pixel.px(ctx, 13, 6, 4, 4, P.amber0);
      G.Pixel.px(ctx, 4, 16, 16, 8, P.rust1);
      G.Pixel.px(ctx, 6, 14, 8, 4, P.orange0);
      this._cache.set("furn_poster", canvas);
    }

    // ==================== 4. 客厅可复用家具精灵 ====================
    _bakeLivingFurniture() {
      this._bakeSofa();
      this._bakeCoffeeTable();
      this._bakeTvOff();
      this._bakeVacRobot(false);
      this._bakeVacRobot(true);
      this._bakeRadio(false);
      this._bakeRadio(true);
      this._bakeSpeakerOff();
      this._bakeVrStand();
      this._bakeBookshelfDusty();
      this._bakeFloorLampOff();
      this._bakeBoxStack();
      this._bakeSideTable();
    }

    /** 68x32 复古暖锈红布艺双人沙发（正面朝下） */
    _bakeSofa() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(68, 32);

      // 沙发高背
      G.Pixel.bevelRect(ctx, 4, 1, 60, 14, P.rust1, P.orange0, P.rust0, P.ink);
      // 靠背中缝与靠垫折痕
      G.Pixel.vLine(ctx, 34, 3, 10, P.red1);
      G.Pixel.hLine(ctx, 7, 4, 24, P.orange1);
      G.Pixel.hLine(ctx, 37, 4, 24, P.orange1);
      // 小奶油抱枕（左侧）
      G.Pixel.bevelRect(ctx, 10, 6, 10, 8, P.cream0, P.cream1, P.tan0, P.brown1);

      // 左右厚扶手
      G.Pixel.bevelRect(ctx, 0, 8, 9, 20, P.rust0, P.rust1, P.red1, P.ink);
      G.Pixel.bevelRect(ctx, 59, 8, 9, 20, P.rust0, P.rust1, P.red1, P.ink);
      G.Pixel.hLine(ctx, 2, 10, 5, P.orange0);
      G.Pixel.hLine(ctx, 61, 10, 5, P.orange0);

      // 两个坐垫
      G.Pixel.bevelRect(ctx, 8, 14, 26, 11, P.orange0, P.orange1, P.rust0, P.ink);
      G.Pixel.bevelRect(ctx, 34, 14, 26, 11, P.orange0, P.orange1, P.rust0, P.ink);

      // 底部木裙边与沙发脚
      G.Pixel.bevelRect(ctx, 4, 24, 60, 5, P.brown2, P.wood0, P.brown0, P.ink);
      G.Pixel.px(ctx, 4, 29, 4, 3, P.ink);
      G.Pixel.px(ctx, 60, 29, 4, 3, P.ink);

      this._cache.set("furn_sofa", canvas);
    }

    /** 44x20 暖木低矮茶几 */
    _bakeCoffeeTable() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(44, 20);

      // 桌面
      G.Pixel.bevelRect(ctx, 0, 1, 44, 12, P.wood0, P.tan0, P.brown2, P.ink);
      // 桌面细木纹
      G.Pixel.hLine(ctx, 4, 5, 16, P.wood1);
      G.Pixel.hLine(ctx, 22, 8, 14, P.brown3);
      // 一本摊放的小册子 + 陶瓷杯垫
      G.Pixel.bevelRect(ctx, 7, 4, 10, 6, P.cream0, P.cream1, P.tan0, P.brown1);
      G.Pixel.px(ctx, 9, 6, 6, 1, P.teal4);
      G.Pixel.bevelRect(ctx, 31, 5, 5, 4, P.teal4, P.teal5, P.teal2);

      // 桌腿与下层横隔板
      G.Pixel.px(ctx, 3, 13, 3, 7, P.ink);
      G.Pixel.px(ctx, 4, 13, 1, 6, P.brown2);
      G.Pixel.px(ctx, 38, 13, 3, 7, P.ink);
      G.Pixel.px(ctx, 39, 13, 1, 6, P.brown2);
      G.Pixel.bevelRect(ctx, 6, 15, 32, 3, P.brown2, P.brown3, P.brown0, P.ink);

      this._cache.set("furn_coffee_table", canvas);
    }

    /** 64x36 熄屏巨幕电视与低矮电视柜（含斜向玻璃反光与暗红待机点） */
    _bakeTvOff() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(64, 36);

      // 低矮木质电视柜
      G.Pixel.bevelRect(ctx, 2, 24, 60, 11, P.brown2, P.wood0, P.brown0, P.ink);
      G.Pixel.bevelRect(ctx, 5, 27, 25, 5, P.brown1, P.brown2, P.shadow);
      G.Pixel.bevelRect(ctx, 34, 27, 25, 5, P.brown1, P.brown2, P.shadow);
      G.Pixel.px(ctx, 16, 29, 3, 1, P.amber0);
      G.Pixel.px(ctx, 45, 29, 3, 1, P.amber0);
      G.Pixel.px(ctx, 4, 34, 3, 2, P.ink);
      G.Pixel.px(ctx, 57, 34, 3, 2, P.ink);

      // 电视支架
      G.Pixel.px(ctx, 28, 21, 8, 4, P.ink);
      G.Pixel.px(ctx, 22, 23, 20, 2, P.teal1);

      // 巨幕超薄黑框与死寂黑镜屏
      G.Pixel.bevelRect(ctx, 4, 1, 56, 21, P.teal0, P.teal2, P.void, P.ink);
      G.Pixel.px(ctx, 6, 3, 52, 17, P.night0);
      // 柔和斜向玻璃反光带（干净像素阶梯）
      for (let i = 0; i < 12; i++) {
        G.Pixel.px(ctx, 11 + i, 4 + i, 3, 1, P.night1);
        G.Pixel.px(ctx, 18 + i, 4 + i, 1, 1, P.night2);
      }
      // 顶部 1px 金属高光与右下角暗红死机指示点
      G.Pixel.hLine(ctx, 6, 3, 52, P.night1);
      G.Pixel.px(ctx, 55, 20, 2, 1, P.red1);

      this._cache.set("furn_tv_off", canvas);
    }

    /** 20x20 圆形深青色扫地机器人（合盖/掀开空电池仓双态） */
    _bakeVacRobot(isOpen) {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(20, 20);

      // 圆形底盘轮廓（像素圆）
      G.Pixel.px(ctx, 5, 2, 10, 16, P.ink);
      G.Pixel.px(ctx, 3, 4, 14, 12, P.ink);
      G.Pixel.px(ctx, 2, 6, 16, 8, P.ink);

      // 主体深青外壳
      G.Pixel.px(ctx, 5, 3, 10, 14, P.teal2);
      G.Pixel.px(ctx, 4, 4, 12, 12, P.teal2);
      G.Pixel.px(ctx, 3, 6, 14, 8, P.teal2);

      // 顶部高光弧与防撞圈
      G.Pixel.hLine(ctx, 6, 3, 8, P.teal4);
      G.Pixel.hLine(ctx, 4, 5, 2, P.teal3);
      G.Pixel.hLine(ctx, 14, 5, 2, P.teal3);
      G.Pixel.hLine(ctx, 5, 16, 10, P.teal1);

      if (!isOpen) {
        // 合盖态：激光测距小圆塔 + 暗红停摆灯
        G.Pixel.bevelRect(ctx, 7, 7, 6, 6, P.teal3, P.teal5, P.teal1, P.ink);
        G.Pixel.px(ctx, 9, 9, 2, 2, P.rust0);
        G.Pixel.hLine(ctx, 6, 14, 8, P.teal1);
      } else {
        // 拆开态：露出空电池仓与翻起的小盖板
        G.Pixel.bevelRect(ctx, 6, 6, 8, 7, P.void, P.shadow, P.teal0, P.teal1);
        // 铜片弹簧触点
        G.Pixel.px(ctx, 7, 8, 1, 3, P.amber0);
        G.Pixel.px(ctx, 12, 8, 1, 3, P.amber0);
        // 右侧掀开的底盖
        G.Pixel.bevelRect(ctx, 13, 3, 5, 6, P.teal3, P.teal5, P.teal1, P.ink);
      }

      this._cache.set(isOpen ? "furn_vac_robot_open" : "furn_vac_robot_closed", canvas);
    }

    /** 22x16 复古木壳黄铜便携收音机（关闭/暖琥珀点亮双态） */
    _bakeRadio(isOn) {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(22, 16);

      // 伸缩金属天线（向右上方斜伸）
      G.Pixel.px(ctx, 16, 1, 1, 3, P.teal6);
      G.Pixel.px(ctx, 17, 0, 2, 1, P.cream0);
      // 提手
      G.Pixel.hLine(ctx, 5, 2, 10, P.brown1);
      G.Pixel.px(ctx, 5, 3, 1, 2, P.ink);
      G.Pixel.px(ctx, 14, 3, 1, 2, P.ink);

      // 暖木机身
      G.Pixel.bevelRect(ctx, 1, 4, 20, 11, P.brown3, P.wood1, P.brown1, P.ink);
      // 左侧金属扬声器栅格
      G.Pixel.bevelRect(ctx, 3, 6, 7, 7, P.brown1, P.brown2, P.shadow);
      G.Pixel.hLine(ctx, 4, 7, 5, P.tan0);
      G.Pixel.hLine(ctx, 4, 9, 5, P.tan0);
      G.Pixel.hLine(ctx, 4, 11, 5, P.tan0);

      // 右侧频率表盘窗
      if (isOn) {
        G.Pixel.bevelRect(ctx, 11, 6, 8, 4, P.amber0, P.cream1, P.orange0, P.brown0);
        G.Pixel.px(ctx, 14, 7, 1, 2, P.rust1); // 红色调频指针
      } else {
        G.Pixel.bevelRect(ctx, 11, 6, 8, 4, P.teal1, P.teal2, P.void, P.brown0);
        G.Pixel.px(ctx, 13, 7, 1, 2, P.rust0);
      }

      // 右下两颗黄铜旋钮
      G.Pixel.px(ctx, 12, 11, 2, 2, P.tan1);
      G.Pixel.px(ctx, 16, 11, 2, 2, P.amber0);

      this._cache.set(isOn ? "furn_radio_on" : "furn_radio_off", canvas);
    }

    /** 12x18 柱状死机智能音箱 */
    _bakeSpeakerOff() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(12, 18);

      // 圆柱主体
      G.Pixel.bevelRect(ctx, 2, 2, 8, 15, P.teal1, P.teal3, P.void, P.ink);
      // 顶面与熄灭的环形灯槽
      G.Pixel.px(ctx, 3, 2, 6, 2, P.teal2);
      G.Pixel.hLine(ctx, 4, 3, 4, P.night2);
      // 织物声孔横纹
      for (let y = 7; y <= 13; y += 2) {
        G.Pixel.hLine(ctx, 4, y, 4, P.teal2);
      }
      // 顶部暗红静音点
      G.Pixel.px(ctx, 5, 5, 2, 1, P.red1);

      this._cache.set("furn_speaker_off", canvas);
    }

    /** 18x22 落灰 VR 头显边几 */
    _bakeVrStand() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(18, 22);

      // 小边几台面与支架
      G.Pixel.bevelRect(ctx, 1, 9, 16, 4, P.wood0, P.tan0, P.brown2, P.ink);
      G.Pixel.px(ctx, 3, 13, 2, 9, P.ink);
      G.Pixel.px(ctx, 13, 13, 2, 9, P.ink);
      G.Pixel.hLine(ctx, 5, 17, 8, P.brown2);

      // 放置在台面上的积灰 VR 头显
      G.Pixel.bevelRect(ctx, 3, 2, 12, 7, P.teal5, P.teal7, P.teal3, P.ink);
      // 黑色前视镜片
      G.Pixel.px(ctx, 4, 4, 10, 3, P.night0);
      G.Pixel.px(ctx, 5, 4, 3, 1, P.night3); // 镜面冷反光
      // 头带弧线
      G.Pixel.hLine(ctx, 5, 1, 8, P.teal2);

      this._cache.set("furn_vr_stand", canvas);
    }

    /** 38x48 落灰暖木高书架（三层错落书脊 + 搁板边缘浅灰积尘高光） */
    _bakeBookshelfDusty() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(38, 48);

      // 书架外框与顶部冠线
      G.Pixel.bevelRect(ctx, 1, 2, 36, 44, P.brown2, P.wood0, P.brown0, P.ink);
      G.Pixel.bevelRect(ctx, 0, 0, 38, 4, P.brown3, P.wood1, P.brown1, P.ink);
      // 顶面淡灰积尘边
      G.Pixel.hLine(ctx, 2, 1, 22, P.tan1);
      G.Pixel.hLine(ctx, 26, 1, 8, P.cream0);

      // 三层内腔背板
      const shelfYs = [5, 18, 31];
      for (let i = 0; i < shelfYs.length; i++) {
        const sy = shelfYs[i];
        G.Pixel.px(ctx, 4, sy, 30, 11, P.brown0);
        G.Pixel.hLine(ctx, 4, sy, 30, P.shadow);
        // 搁板横木 + 淡色积尘高光
        G.Pixel.px(ctx, 3, sy + 11, 32, 2, P.brown3);
        G.Pixel.hLine(ctx, 4, sy + 11, 30, P.tan0);
      }

      // 书脊绘制辅助：每层错落排布（暖锈红/深青/琥珀/奶油/暗绿）
      const drawRow = (sy, books) => {
        let bx = 5;
        for (let i = 0; i < books.length; i++) {
          const b = books[i];
          if (b.gap) {
            bx += b.gap;
            continue;
          }
          const by = sy + 11 - b.h;
          G.Pixel.px(ctx, bx, by, b.w, b.h, b.c);
          G.Pixel.vLine(ctx, bx, by, b.h, b.hi || P.tan1);
          G.Pixel.vLine(ctx, bx + b.w - 1, by, b.h, P.ink);
          if (b.band) {
            G.Pixel.hLine(ctx, bx, by + 2, b.w - 1, b.band);
          }
          bx += b.w;
        }
      };

      // 第一层：精装书 + 小空隙
      drawRow(5, [
        { w: 4, h: 9, c: P.rust1, hi: P.orange0, band: P.cream0 },
        { w: 3, h: 8, c: P.teal3, hi: P.teal5 },
        { w: 4, h: 10, c: P.brown3, hi: P.wood1, band: P.amber0 },
        { w: 3, h: 7, c: P.night3, hi: P.night4 },
        { gap: 3 },
        { w: 4, h: 9, c: P.teal4, hi: P.teal6, band: P.cream0 },
        { w: 3, h: 8, c: P.rust0, hi: P.rust1 },
        { w: 4, h: 9, c: P.green2, hi: P.green3 },
      ]);

      // 第二层：旧小说与横放平装书
      drawRow(18, [
        { w: 3, h: 9, c: P.amber0, hi: P.cream0 },
        { w: 4, h: 10, c: P.teal2, hi: P.teal4, band: P.tan0 },
        { w: 3, h: 8, c: P.rust1, hi: P.orange0 },
        { w: 4, h: 9, c: P.cream0, hi: P.cream1, band: P.rust0 },
        { gap: 2 },
        { w: 3, h: 7, c: P.night2, hi: P.night4 },
        { w: 4, h: 8, c: P.brown3, hi: P.wood1 },
      ]);
      // 右侧两本平叠小册
      G.Pixel.px(ctx, 27, 26, 6, 3, P.tan0);
      G.Pixel.hLine(ctx, 27, 26, 6, P.cream1);
      G.Pixel.px(ctx, 28, 24, 5, 2, P.teal4);

      // 第三层：厚词典与收纳盒
      drawRow(31, [
        { w: 5, h: 10, c: P.red1, hi: P.rust1, band: P.amber0 },
        { w: 4, h: 9, c: P.teal3, hi: P.teal5 },
        { w: 4, h: 8, c: P.wood0, hi: P.tan0 },
        { gap: 4 },
      ]);
      // 底层右侧小牛皮纸档案盒
      G.Pixel.bevelRect(ctx, 22, 34, 11, 8, P.wood0, P.tan0, P.brown2, P.ink);
      G.Pixel.px(ctx, 25, 37, 5, 2, P.cream0);

      // 底部脚座
      G.Pixel.px(ctx, 2, 46, 5, 2, P.ink);
      G.Pixel.px(ctx, 31, 46, 5, 2, P.ink);

      this._cache.set("furn_bookshelf_dusty", canvas);
    }

    /** 16x42 熄灭的细长落地灯（布艺灯罩 + 细铜杆 + 沉色底座） */
    _bakeFloorLampOff() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(16, 42);

      // 梯形布艺灯罩（断电暗淡米褐）
      G.Pixel.px(ctx, 4, 1, 8, 1, P.ink);
      G.Pixel.bevelRect(ctx, 3, 2, 10, 4, P.tan0, P.tan1, P.wood0, P.ink);
      G.Pixel.bevelRect(ctx, 2, 5, 12, 8, P.tan0, P.cream0, P.wood0, P.ink);
      // 灯罩竖向细褶
      G.Pixel.vLine(ctx, 6, 4, 8, P.wood1);
      G.Pixel.vLine(ctx, 10, 4, 8, P.wood1);
      // 灯罩下缘暗影与熄灭灯泡轮廓
      G.Pixel.hLine(ctx, 3, 12, 10, P.brown2);
      G.Pixel.px(ctx, 7, 13, 2, 2, P.brown1);

      // 细长立杆（带微弱右侧高光）
      G.Pixel.px(ctx, 7, 15, 2, 22, P.ink);
      G.Pixel.vLine(ctx, 7, 15, 22, P.brown2);
      G.Pixel.vLine(ctx, 8, 15, 22, P.wood1);

      // 圆形金属底座
      G.Pixel.bevelRect(ctx, 3, 37, 10, 4, P.teal1, P.teal3, P.void, P.ink);
      G.Pixel.hLine(ctx, 5, 38, 6, P.teal4);

      this._cache.set("furn_floor_lamp_off", canvas);
    }

    /** 28x24 堆叠纸箱与旧杂志垛 */
    _bakeBoxStack() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(28, 24);

      // 底层宽牛皮纸箱
      G.Pixel.bevelRect(ctx, 1, 10, 18, 13, P.wood0, P.tan0, P.brown2, P.ink);
      // 封口胶带与箱侧折缝
      G.Pixel.px(ctx, 8, 11, 4, 4, P.cream0);
      G.Pixel.hLine(ctx, 2, 14, 16, P.brown2);
      G.Pixel.px(ctx, 13, 17, 4, 3, P.cream0); // 白色物流贴纸

      // 上层偏置小纸箱
      G.Pixel.bevelRect(ctx, 4, 2, 13, 9, P.brown3, P.wood1, P.brown1, P.ink);
      G.Pixel.px(ctx, 9, 3, 3, 3, P.tan1);
      G.Pixel.hLine(ctx, 5, 6, 11, P.brown1);

      // 右侧一摞旧杂志（错落层次）
      G.Pixel.bevelRect(ctx, 19, 14, 8, 9, P.cream0, P.cream1, P.tan0, P.ink);
      G.Pixel.hLine(ctx, 20, 16, 6, P.teal4);
      G.Pixel.hLine(ctx, 20, 18, 6, P.rust1);
      G.Pixel.hLine(ctx, 20, 20, 6, P.teal3);

      this._cache.set("furn_box_stack", canvas);
    }

    /** 20x22 小边几与凉透的陶瓷杯 */
    _bakeSideTable() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(20, 22);

      // 桌腿与下层小隔板
      G.Pixel.px(ctx, 3, 12, 2, 10, P.ink);
      G.Pixel.px(ctx, 15, 12, 2, 10, P.ink);
      G.Pixel.bevelRect(ctx, 5, 16, 10, 3, P.brown2, P.brown3, P.brown0, P.ink);

      // 暖木方桌面
      G.Pixel.bevelRect(ctx, 1, 7, 18, 6, P.wood0, P.tan0, P.brown2, P.ink);
      G.Pixel.hLine(ctx, 3, 9, 14, P.wood1);

      // 桌上凉透的陶瓷马克杯
      G.Pixel.bevelRect(ctx, 7, 2, 6, 6, P.cream0, P.cream1, P.tan0, P.ink);
      G.Pixel.px(ctx, 8, 3, 4, 2, P.brown1); // 凉咖啡液面
      G.Pixel.px(ctx, 13, 3, 2, 3, P.ink); // 杯耳
      G.Pixel.px(ctx, 13, 4, 1, 1, P.cream0);

      this._cache.set("furn_side_table", canvas);
    }

    // ==================== 5. 厨房与杂物角可复用家具精灵 ====================
    _bakeKitchenFurniture() {
      this._bakeFridgeOff();
      this._bakeCounter();
      this._bakeStove(false);
      this._bakeStove(true);
      this._bakeDrawerUnit();
      this._bakeDiningTable();
      this._bakeUtilityShelf();
    }

    /** 34x52 失温渗水的智能大冰箱（含黑屏触控板与底部水渍线索） */
    _bakeFridgeOff() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(34, 52);

      // 底部渗水浅水渍（冷蓝反光线索）
      G.Pixel.px(ctx, 6, 48, 16, 3, P.night2);
      G.Pixel.px(ctx, 9, 49, 10, 2, P.night3);
      G.Pixel.px(ctx, 11, 49, 4, 1, P.teal6);

      // 拉丝青灰冰箱主体
      G.Pixel.bevelRect(ctx, 2, 0, 30, 48, P.teal5, P.teal7, P.teal3, P.ink);
      // 上下门缝分界
      G.Pixel.hLine(ctx, 3, 28, 28, P.teal2);
      G.Pixel.hLine(ctx, 3, 29, 28, P.teal6);

      // 门板左侧熄屏智能触摸面板
      G.Pixel.bevelRect(ctx, 6, 6, 12, 16, P.night0, P.night1, P.void, P.teal2);
      G.Pixel.px(ctx, 8, 8, 3, 1, P.night2);
      G.Pixel.px(ctx, 15, 20, 2, 1, P.red1); // 失温红点

      // 右侧拉丝金属竖把手
      G.Pixel.bevelRect(ctx, 25, 10, 3, 14, P.cream0, P.cream1, P.tan0, P.teal2);
      G.Pixel.bevelRect(ctx, 25, 32, 3, 10, P.cream0, P.cream1, P.tan0, P.teal2);

      // 底部散热栅与垫脚
      G.Pixel.px(ctx, 4, 46, 26, 2, P.teal2);
      G.Pixel.px(ctx, 4, 48, 3, 1, P.ink);
      G.Pixel.px(ctx, 27, 48, 3, 1, P.ink);

      this._cache.set("furn_fridge_off", canvas);
    }

    /** 76x32 厨房整体橱柜 + 不锈钢水槽与水龙头 */
    _bakeCounter() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(76, 32);

      // 台面（冷灰奶油石材）
      G.Pixel.bevelRect(ctx, 0, 3, 76, 11, P.cream0, P.cream1, P.tan0, P.ink);
      // 下方暖木橱柜体
      G.Pixel.bevelRect(ctx, 1, 13, 74, 19, P.brown3, P.wood0, P.brown1, P.ink);

      // 3 扇橱柜门板
      for (let i = 0; i < 3; i++) {
        const dx = 4 + i * 24;
        G.Pixel.bevelRect(ctx, dx, 16, 20, 13, P.wood0, P.wood1, P.brown2, P.brown0);
        G.Pixel.px(ctx, dx + 8, 19, 4, 1, P.amber0);
      }

      // 嵌入式不锈钢水槽（偏右中）
      G.Pixel.bevelRect(ctx, 36, 5, 22, 8, P.teal3, P.teal2, P.teal5, P.teal1);
      G.Pixel.px(ctx, 38, 7, 18, 5, P.teal2);
      G.Pixel.px(ctx, 46, 9, 2, 2, P.void); // 排水口

      // 弧形感应水龙头
      G.Pixel.px(ctx, 46, 0, 2, 5, P.ink);
      G.Pixel.px(ctx, 46, 1, 2, 4, P.teal6);
      G.Pixel.px(ctx, 44, 0, 5, 2, P.teal7);
      G.Pixel.px(ctx, 44, 2, 2, 2, P.teal5);

      // 左侧砧板细节
      G.Pixel.bevelRect(ctx, 6, 5, 16, 7, P.wood1, P.tan1, P.brown3, P.brown1);

      this._cache.set("furn_counter", canvas);
    }

    /** 34x32 便携卡式炉灶台 + 小汤锅（熄火/暖琥珀火焰双态） */
    _bakeStove(lit) {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(34, 32);

      // 灶台台面与木柜底座（与 furn_counter 无缝衔接）
      G.Pixel.bevelRect(ctx, 0, 3, 34, 11, P.cream0, P.cream1, P.tan0, P.ink);
      G.Pixel.bevelRect(ctx, 1, 13, 32, 19, P.brown3, P.wood0, P.brown1, P.ink);
      G.Pixel.bevelRect(ctx, 4, 16, 26, 13, P.wood0, P.wood1, P.brown2, P.brown0);
      G.Pixel.px(ctx, 15, 19, 4, 1, P.amber0);

      // 便携金属卡式炉底座
      G.Pixel.bevelRect(ctx, 4, 5, 26, 8, P.teal2, P.teal4, P.teal1, P.ink);
      // 左侧红色旋钮
      G.Pixel.px(ctx, 6, 9, 3, 2, P.rust1);

      // 炉头火焰（点燃态）
      if (lit) {
        G.Pixel.px(ctx, 13, 8, 10, 3, P.orange0);
        G.Pixel.px(ctx, 14, 7, 8, 3, P.amber0);
        G.Pixel.px(ctx, 16, 7, 4, 2, P.cream1);
      }

      // 金属小汤锅（坐落在炉架上）
      G.Pixel.bevelRect(ctx, 11, 1, 14, 8, P.teal5, P.teal7, P.teal3, P.ink);
      // 左右锅耳
      G.Pixel.px(ctx, 9, 3, 2, 2, P.ink);
      G.Pixel.px(ctx, 25, 3, 2, 2, P.ink);
      // 锅盖与提钮
      G.Pixel.hLine(ctx, 12, 2, 12, P.cream1);
      G.Pixel.px(ctx, 17, 0, 2, 2, P.brown1);

      this._cache.set(lit ? "furn_stove_lit" : "furn_stove_off", canvas);
    }

    /** 32x32 木质厨房三层抽屉柜 */
    _bakeDrawerUnit() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(32, 32);

      // 台面
      G.Pixel.bevelRect(ctx, 0, 2, 32, 8, P.cream0, P.cream1, P.tan0, P.ink);
      // 柜身
      G.Pixel.bevelRect(ctx, 1, 9, 30, 22, P.brown2, P.wood0, P.brown0, P.ink);
      // 三层抽屉与铜拉手
      for (let i = 0; i < 3; i++) {
        const dy = 11 + i * 6;
        G.Pixel.bevelRect(ctx, 4, dy, 24, 5, P.wood0, P.tan0, P.brown2, P.brown0);
        G.Pixel.px(ctx, 13, dy + 2, 6, 1, P.amber0);
      }
      // 底部踢脚
      G.Pixel.px(ctx, 2, 30, 4, 2, P.ink);
      G.Pixel.px(ctx, 26, 30, 4, 2, P.ink);

      this._cache.set("furn_drawer_unit", canvas);
    }

    /** 52x34 暖木餐桌 + 左右两把木凳 */
    _bakeDiningTable() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(52, 34);

      // 左木凳
      G.Pixel.bevelRect(ctx, 0, 12, 9, 10, P.wood0, P.tan0, P.brown2, P.ink);
      G.Pixel.px(ctx, 2, 22, 2, 7, P.ink);
      G.Pixel.px(ctx, 6, 22, 2, 7, P.ink);

      // 右木凳
      G.Pixel.bevelRect(ctx, 43, 12, 9, 10, P.wood0, P.tan0, P.brown2, P.ink);
      G.Pixel.px(ctx, 44, 22, 2, 7, P.ink);
      G.Pixel.px(ctx, 48, 22, 2, 7, P.ink);

      // 餐桌主体台面
      G.Pixel.bevelRect(ctx, 8, 4, 36, 18, P.wood1, P.tan1, P.brown3, P.ink);
      // 桌布/餐垫条纹
      G.Pixel.px(ctx, 21, 5, 10, 16, P.cream0);
      G.Pixel.vLine(ctx, 22, 5, 16, P.rust1);
      G.Pixel.vLine(ctx, 29, 5, 16, P.rust1);
      // 桌上的空外卖盒与小碗
      G.Pixel.bevelRect(ctx, 12, 8, 7, 6, P.cream1, P.cream1, P.tan0, P.brown2);
      G.Pixel.bevelRect(ctx, 34, 9, 6, 5, P.teal5, P.teal6, P.teal3, P.teal1);

      // 桌裙与四条桌腿
      G.Pixel.bevelRect(ctx, 10, 21, 32, 4, P.brown2, P.brown3, P.brown0, P.ink);
      G.Pixel.px(ctx, 11, 25, 3, 9, P.ink);
      G.Pixel.px(ctx, 12, 25, 1, 8, P.brown2);
      G.Pixel.px(ctx, 38, 25, 3, 9, P.ink);
      G.Pixel.px(ctx, 39, 25, 1, 8, P.brown2);

      this._cache.set("furn_dining_table", canvas);
    }

    /** 34x46 金属木板杂物架（纸箱、玻璃罐与零碎旧物） */
    _bakeUtilityShelf() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(34, 46);

      // 两侧金属立柱
      G.Pixel.px(ctx, 1, 0, 3, 46, P.ink);
      G.Pixel.px(ctx, 2, 1, 1, 44, P.teal3);
      G.Pixel.px(ctx, 30, 0, 3, 46, P.ink);
      G.Pixel.px(ctx, 31, 1, 1, 44, P.teal3);

      // 三层隔板
      const ys = [12, 26, 40];
      for (let i = 0; i < ys.length; i++) {
        G.Pixel.bevelRect(ctx, 2, ys[i], 30, 3, P.brown3, P.wood1, P.brown1, P.ink);
      }

      // 顶层：牛皮纸箱 + 小玻璃罐
      G.Pixel.bevelRect(ctx, 5, 3, 13, 9, P.tan0, P.tan1, P.wood0, P.ink);
      G.Pixel.hLine(ctx, 7, 7, 9, P.brown2);
      G.Pixel.bevelRect(ctx, 21, 5, 6, 7, P.teal6, P.teal7, P.teal4, P.teal1);
      G.Pixel.px(ctx, 22, 4, 4, 2, P.rust1);

      // 中层：两听罐头 + 折叠旧工具盒
      G.Pixel.bevelRect(ctx, 5, 18, 6, 8, P.rust1, P.orange0, P.rust0, P.ink);
      G.Pixel.px(ctx, 6, 20, 4, 3, P.cream0);
      G.Pixel.bevelRect(ctx, 12, 19, 6, 7, P.teal4, P.teal5, P.teal2, P.ink);
      G.Pixel.px(ctx, 13, 21, 4, 2, P.amber0);
      G.Pixel.bevelRect(ctx, 20, 17, 9, 9, P.brown2, P.wood0, P.brown0, P.ink);
      G.Pixel.px(ctx, 23, 20, 3, 1, P.amber0);

      // 底层：大号杂物收纳箱
      G.Pixel.bevelRect(ctx, 5, 30, 24, 10, P.teal3, P.teal4, P.teal1, P.ink);
      G.Pixel.hLine(ctx, 6, 32, 22, P.teal5);
      G.Pixel.px(ctx, 14, 35, 6, 2, P.cream0);

      this._cache.set("furn_utility_shelf", canvas);
    }

    // ==================== 6. 阳台可复用家具精灵 ====================
    _bakeBalconyFurniture() {
      this._bakeAcUnit();
      this._bakeDryingRack();
      this._bakeBasket("empty");
      this._bakeBasket("food");
      this._bakeBasket("tool");
    }

    /** 34x24 静止的空调室外机 */
    _bakeAcUnit() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(34, 24);

      // 金属外壳
      G.Pixel.bevelRect(ctx, 0, 1, 34, 21, P.teal6, P.teal7, P.teal4, P.ink);
      // 左侧圆形风扇格栅（静止）
      G.Pixel.bevelRect(ctx, 3, 4, 15, 15, P.night0, P.night1, P.void, P.teal2);
      // 静止扇叶轮廓
      G.Pixel.px(ctx, 9, 10, 3, 3, P.teal3);
      G.Pixel.px(ctx, 6, 7, 4, 2, P.teal2);
      G.Pixel.px(ctx, 12, 13, 4, 2, P.teal2);
      G.Pixel.px(ctx, 12, 7, 3, 3, P.teal2);
      // 水平铁丝防护栏
      for (let y = 6; y <= 16; y += 3) {
        G.Pixel.hLine(ctx, 4, y, 13, P.teal4);
      }
      // 右侧散热百叶与铭牌
      G.Pixel.px(ctx, 22, 5, 8, 2, P.teal3);
      for (let y = 9; y <= 17; y += 2) {
        G.Pixel.hLine(ctx, 21, y, 10, P.teal3);
      }
      // 底座脚架
      G.Pixel.px(ctx, 3, 22, 5, 2, P.ink);
      G.Pixel.px(ctx, 26, 22, 5, 2, P.ink);

      this._cache.set("furn_ac_unit", canvas);
    }

    /** 36x28 阳台晾衣架 + 挂着的旧衬衫 */
    _bakeDryingRack() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(36, 28);

      // 金属横杆与左右支架
      G.Pixel.hLine(ctx, 2, 3, 32, P.ink);
      G.Pixel.hLine(ctx, 2, 4, 32, P.teal6);
      G.Pixel.vLine(ctx, 3, 3, 24, P.ink);
      G.Pixel.vLine(ctx, 4, 4, 23, P.teal5);
      G.Pixel.vLine(ctx, 31, 3, 24, P.ink);
      G.Pixel.vLine(ctx, 32, 4, 23, P.teal5);
      G.Pixel.hLine(ctx, 1, 26, 7, P.ink);
      G.Pixel.hLine(ctx, 28, 26, 7, P.ink);

      // 衣架挂钩
      G.Pixel.px(ctx, 15, 2, 2, 3, P.amber0);
      // 晾挂的浅奶油/青灰旧衬衫
      G.Pixel.bevelRect(ctx, 10, 6, 12, 14, P.cream0, P.cream1, P.tan0, P.ink);
      // 左右短袖
      G.Pixel.bevelRect(ctx, 6, 6, 5, 7, P.cream0, P.cream1, P.tan0, P.ink);
      G.Pixel.bevelRect(ctx, 21, 6, 5, 7, P.cream0, P.cream1, P.tan0, P.ink);
      // 门襟与小口袋
      G.Pixel.vLine(ctx, 16, 7, 12, P.tan1);
      G.Pixel.px(ctx, 18, 10, 2, 2, P.tan0);

      // 右侧搭着的小毛巾
      G.Pixel.bevelRect(ctx, 26, 5, 4, 10, P.teal4, P.teal5, P.teal2, P.ink);

      this._cache.set("furn_drying_rack", canvas);
    }

    /** 22x20 悬吊在右侧隔板的编织篮子（空 / 盛热食 / 盛螺丝刀+纸条） */
    _bakeBasket(mode) {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(22, 20);

      // 悬吊麻绳（两条斜向上）
      G.Pixel.vLine(ctx, 5, 0, 8, P.tan0);
      G.Pixel.vLine(ctx, 16, 0, 8, P.tan0);
      G.Pixel.px(ctx, 6, 0, 1, 2, P.brown2);
      G.Pixel.px(ctx, 15, 0, 1, 2, P.brown2);

      // 篮内物品（在篮口上方露出）
      if (mode === "food") {
        // 温热的加盖瓷碗/罐头饭
        G.Pixel.bevelRect(ctx, 5, 4, 12, 6, P.cream0, P.cream1, P.tan0, P.ink);
        G.Pixel.hLine(ctx, 7, 5, 8, P.amber0); // 暖食微光色带
        G.Pixel.px(ctx, 10, 3, 2, 1, P.rust1);
      } else if (mode === "tool") {
        // 一字螺丝刀（红柄 + 金属杆斜露）与折叠纸条
        G.Pixel.px(ctx, 5, 3, 4, 5, P.ink);
        G.Pixel.px(ctx, 6, 4, 2, 4, P.rust1);
        G.Pixel.px(ctx, 7, 4, 1, 2, P.orange1);
        G.Pixel.px(ctx, 8, 6, 3, 2, P.teal6);
        // 奶油色折叠感谢纸条
        G.Pixel.bevelRect(ctx, 11, 3, 6, 6, P.cream1, P.cream1, P.tan0, P.brown1);
        G.Pixel.hLine(ctx, 12, 5, 4, P.brown2);
        G.Pixel.hLine(ctx, 12, 7, 3, P.brown2);
      }

      // 编织篮口与篮身
      G.Pixel.bevelRect(ctx, 2, 7, 18, 3, P.wood1, P.tan1, P.brown3, P.ink);
      G.Pixel.bevelRect(ctx, 3, 9, 16, 10, P.wood0, P.wood1, P.brown1, P.ink);
      // 编织横竖格纹（干净有序）
      G.Pixel.hLine(ctx, 4, 12, 14, P.brown2);
      G.Pixel.hLine(ctx, 4, 15, 14, P.brown2);
      G.Pixel.vLine(ctx, 7, 10, 8, P.brown3);
      G.Pixel.vLine(ctx, 11, 10, 8, P.brown3);
      G.Pixel.vLine(ctx, 15, 10, 8, P.brown3);

      const key =
        mode === "food"
          ? "furn_basket_food"
          : mode === "tool"
          ? "furn_basket_tool"
          : "furn_basket_empty";
      this._cache.set(key, canvas);
    }

    // ==================== 7. 玄关可复用家具精灵 ====================
    _bakeEntrywayFurniture() {
      this._bakeDoormat(false);
      this._bakeDoormat(true);
      this._bakeShoeCabinet();
      this._bakeIntercomOff();
      this._bakeNoticeBoard();
      this._bakeFrontDoor(false);
      this._bakeFrontDoor(true);
    }

    /** 44x22 编织锈红/暖棕门垫（平放 / 右角掀开双态） */
    _bakeDoormat(lifted) {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(44, 22);

      // 贴地微阴影
      G.Pixel.px(ctx, 2, 19, 40, 3, "rgba(11, 10, 12, 0.30)");

      // 门垫主体（平放轮廓）
      G.Pixel.bevelRect(ctx, 1, 2, 42, 18, P.rust0, P.rust1, P.brown0, P.ink);
      // 编织内框
      G.Pixel.bevelRect(ctx, 4, 4, 36, 14, P.brown3, P.wood0, P.brown1, P.brown0);
      // 有序编织横竖纹理（零脏噪）
      for (let y = 6; y <= 15; y += 3) {
        G.Pixel.hLine(ctx, 5, y, 34, P.rust1);
        G.Pixel.hLine(ctx, 6, y + 1, 32, P.brown2);
      }
      for (let x = 8; x <= 36; x += 6) {
        G.Pixel.vLine(ctx, x, 5, 12, P.wood0);
      }
      // 中心暖色小织框
      G.Pixel.bevelRect(ctx, 14, 7, 16, 8, P.rust0, P.orange0, P.red1, P.tan0);
      G.Pixel.hLine(ctx, 17, 10, 10, P.cream0);
      G.Pixel.hLine(ctx, 19, 12, 6, P.tan1);

      if (lifted) {
        // 右下角被掀开：露出下方深色地面三角形区域
        for (let r = 0; r < 12; r++) {
          const span = r + 2;
          G.Pixel.px(ctx, 43 - span, 8 + r, span, 1, P.void);
          if (span > 2) {
            G.Pixel.px(ctx, 43 - span + 1, 8 + r, span - 2, 1, P.shadow);
          }
        }
        // 掀起的门垫背面折角（向左上方翻折）
        for (let r = 0; r < 10; r++) {
          const w = 10 - r;
          G.Pixel.px(ctx, 31, 8 + r, w, 1, P.brown1);
          G.Pixel.px(ctx, 32, 8 + r, Math.max(1, w - 2), 1, P.brown2);
        }
        // 折痕高光与描边
        G.Pixel.hLine(ctx, 31, 8, 11, P.ink);
        G.Pixel.vLine(ctx, 31, 8, 10, P.ink);
        for (let i = 0; i < 10; i++) {
          G.Pixel.px(ctx, 41 - i, 8 + i, 1, 1, P.tan0);
          G.Pixel.px(ctx, 42 - i, 8 + i, 1, 1, P.ink);
        }
      }

      this._cache.set(lifted ? "furn_mat_lifted" : "furn_mat_down", canvas);
    }

    /** 36x42 断电锁死的智能鞋柜/快递柜（含熄屏密码键盘） */
    _bakeShoeCabinet() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(36, 42);

      // 暖木置物台面
      G.Pixel.bevelRect(ctx, 0, 2, 36, 7, P.wood0, P.tan0, P.brown2, P.ink);
      // 柜体深青灰钢板外壳
      G.Pixel.bevelRect(ctx, 1, 8, 34, 32, P.teal2, P.teal3, P.teal1, P.ink);

      // 左侧智能密码键盘区（断电黑屏）
      G.Pixel.bevelRect(ctx, 4, 11, 10, 14, P.night0, P.night1, P.void, P.ink);
      // 微弱斜反光与暗红锁死 LED
      G.Pixel.px(ctx, 6, 13, 2, 1, P.night2);
      G.Pixel.px(ctx, 7, 14, 2, 1, P.night2);
      G.Pixel.px(ctx, 11, 12, 2, 1, P.red1);
      // 熄灭的数字键点阵
      for (let ky = 17; ky <= 21; ky += 2) {
        for (let kx = 6; kx <= 10; kx += 2) {
          G.Pixel.px(ctx, kx, ky, 1, 1, P.teal3);
        }
      }

      // 右侧上层智能快递格门
      G.Pixel.bevelRect(ctx, 16, 11, 16, 12, P.teal3, P.teal4, P.teal1, P.teal0);
      G.Pixel.px(ctx, 18, 16, 2, 3, P.tan0);

      // 下层双开鞋柜门
      G.Pixel.bevelRect(ctx, 4, 27, 13, 11, P.brown2, P.wood0, P.brown0, P.ink);
      G.Pixel.bevelRect(ctx, 19, 27, 13, 11, P.brown2, P.wood0, P.brown0, P.ink);
      // 透气百叶细线
      G.Pixel.hLine(ctx, 6, 30, 9, P.brown0);
      G.Pixel.hLine(ctx, 6, 33, 9, P.brown0);
      G.Pixel.hLine(ctx, 21, 30, 9, P.brown0);
      G.Pixel.hLine(ctx, 21, 33, 9, P.brown0);
      // 黄铜小拉手
      G.Pixel.px(ctx, 14, 31, 1, 3, P.amber0);
      G.Pixel.px(ctx, 21, 31, 1, 3, P.amber0);

      // 柜脚
      G.Pixel.px(ctx, 3, 40, 4, 2, P.ink);
      G.Pixel.px(ctx, 29, 40, 4, 2, P.ink);

      this._cache.set("furn_shoe_cabinet", canvas);
    }

    /** 16x22 墙面黑屏人脸识别可视对讲机 */
    _bakeIntercomOff() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(16, 22);

      // 金属拉丝机身
      G.Pixel.bevelRect(ctx, 1, 1, 14, 20, P.teal2, P.teal4, P.teal0, P.ink);
      // 顶部人脸识别广角镜头与红外窗
      G.Pixel.px(ctx, 6, 3, 4, 2, P.void);
      G.Pixel.px(ctx, 7, 3, 1, 1, P.night3);
      G.Pixel.px(ctx, 11, 3, 2, 1, P.red1); // 暗红断电点

      // 熄灭的竖屏玻璃
      G.Pixel.bevelRect(ctx, 3, 6, 10, 9, P.night0, P.night1, P.void, P.teal1);
      G.Pixel.px(ctx, 4, 7, 3, 1, P.night2);
      G.Pixel.px(ctx, 6, 8, 2, 1, P.night2);

      // 下方扬声器孔与静音键
      G.Pixel.hLine(ctx, 4, 17, 8, P.teal1);
      G.Pixel.hLine(ctx, 4, 19, 8, P.teal1);
      G.Pixel.px(ctx, 7, 16, 2, 1, P.teal5);

      this._cache.set("furn_intercom_off", canvas);
    }

    /** 28x20 装框物业告示铭牌（“24H 智能管家”） */
    _bakeNoticeBoard() {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(28, 20);

      // 深暖木外框
      G.Pixel.bevelRect(ctx, 0, 0, 28, 20, P.brown2, P.wood1, P.brown0, P.ink);
      // 内底板（微暖旧纸/金属铭牌）
      G.Pixel.bevelRect(ctx, 2, 2, 24, 16, P.cream0, P.cream1, P.tan0, P.brown1);

      // 顶部深青标题横幅条（“24H”）
      G.Pixel.px(ctx, 3, 3, 22, 4, P.teal2);
      G.Pixel.px(ctx, 5, 4, 5, 2, P.amber0); // 24H 金色字块
      G.Pixel.px(ctx, 12, 4, 10, 2, P.cream1); // 智能管家字块

      // 铭牌正文像素行
      G.Pixel.hLine(ctx, 5, 9, 18, P.brown2);
      G.Pixel.hLine(ctx, 5, 11, 14, P.brown3);
      G.Pixel.hLine(ctx, 5, 13, 16, P.brown2);
      // 右下角小型红色物业印章点
      G.Pixel.px(ctx, 20, 14, 3, 2, P.rust1);

      // 四角黄铜铆钉
      G.Pixel.px(ctx, 3, 3, 1, 1, P.amber0);
      G.Pixel.px(ctx, 24, 3, 1, 1, P.amber0);
      G.Pixel.px(ctx, 3, 16, 1, 1, P.amber0);
      G.Pixel.px(ctx, 24, 16, 1, 1, P.amber0);

      this._cache.set("furn_notice_board", canvas);
    }

    /** 52x58 厚重钢木入户防盗门（锁闭黑屏智能锁 / 推开一线晨光双态） */
    _bakeFrontDoor(isOpen) {
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(52, 58);

      // 厚重外门框
      G.Pixel.bevelRect(ctx, 0, 0, 52, 58, P.brown0, P.brown2, P.void, P.ink);
      // 门槛金属压条
      G.Pixel.bevelRect(ctx, 3, 54, 46, 4, P.teal2, P.teal4, P.teal0, P.ink);

      if (!isOpen) {
        // 锁闭态：厚重钢木入户门扇
        G.Pixel.bevelRect(ctx, 4, 4, 44, 50, P.brown1, P.brown3, P.shadow, P.ink);
        // 钢木饰面内嵌几何框
        G.Pixel.bevelRect(ctx, 8, 8, 28, 18, P.brown2, P.wood0, P.brown0, P.ink);
        G.Pixel.bevelRect(ctx, 8, 30, 28, 20, P.brown2, P.wood0, P.brown0, P.ink);
        // 猫眼金属圈
        G.Pixel.px(ctx, 21, 15, 4, 4, P.ink);
        G.Pixel.px(ctx, 22, 16, 2, 2, P.amber0);
        G.Pixel.px(ctx, 22, 16, 1, 1, P.night0);

        // 右侧断电智能门锁黑色竖面板
        G.Pixel.bevelRect(ctx, 38, 22, 7, 19, P.night0, P.night1, P.void, P.ink);
        // 熄灭触控区微弱反光
        G.Pixel.px(ctx, 39, 24, 2, 1, P.night2);
        G.Pixel.px(ctx, 40, 25, 2, 1, P.night2);
        // 微弱暗红死机 LED
        G.Pixel.px(ctx, 42, 23, 2, 1, P.red1);
        // 金属横向门把手
        G.Pixel.bevelRect(ctx, 33, 31, 10, 3, P.teal5, P.teal7, P.teal2, P.ink);
        // 底部应急机械钥匙盖缝
        G.Pixel.px(ctx, 39, 37, 5, 3, P.teal2);
        G.Pixel.hLine(ctx, 39, 37, 5, P.teal4);

        // 左侧三枚重型铰链
        G.Pixel.px(ctx, 4, 11, 2, 5, P.teal3);
        G.Pixel.px(ctx, 4, 28, 2, 5, P.teal3);
        G.Pixel.px(ctx, 4, 44, 2, 5, P.teal3);
      } else {
        // 开启态：门扇向内微推半开，右侧透出明亮的清晨冷暖光缝
        // 门洞外明亮的晨光底色（由冷青向暖奶油过渡）
        G.Pixel.px(ctx, 32, 4, 16, 50, P.cream0);
        G.Pixel.px(ctx, 36, 4, 12, 50, P.cream1);
        G.Pixel.px(ctx, 32, 4, 4, 50, P.night4);
        G.Pixel.px(ctx, 34, 10, 12, 26, P.cream1);
        // 门缝底部溢出的暖金光带
        G.Pixel.px(ctx, 28, 52, 20, 3, P.amber0);
        G.Pixel.hLine(ctx, 30, 54, 18, P.cream1);

        // 微开的厚重门扇（占左侧 x=4..33）
        G.Pixel.bevelRect(ctx, 4, 4, 29, 50, P.brown1, P.brown3, P.shadow, P.ink);
        // 透视收窄的门板嵌框
        G.Pixel.bevelRect(ctx, 7, 8, 19, 18, P.brown2, P.wood0, P.brown0, P.ink);
        G.Pixel.bevelRect(ctx, 7, 30, 19, 20, P.brown2, P.wood0, P.brown0, P.ink);
        // 门侧边受光亮棱（被晨光照亮）
        G.Pixel.vLine(ctx, 32, 4, 50, P.amber0);
        G.Pixel.vLine(ctx, 33, 4, 50, P.cream1);
        // 简化的侧视角门锁与把手
        G.Pixel.px(ctx, 27, 23, 4, 16, P.night0);
        G.Pixel.px(ctx, 24, 31, 7, 3, P.teal5);
        // 左侧铰链
        G.Pixel.px(ctx, 4, 11, 2, 5, P.teal3);
        G.Pixel.px(ctx, 4, 28, 2, 5, P.teal3);
        G.Pixel.px(ctx, 4, 44, 2, 5, P.teal3);
      }

      this._cache.set(isOpen ? "furn_front_door_open" : "furn_front_door_locked", canvas);
    }
  }

  G.SpriteCache = SpriteCache;
})(window.G = window.G || {});
