/* ============================================================
   06_scenes/scene_ending.js
   第三幕 · 门外：清晨暖阳庭院结局场景（G.SceneEnding）
   - 全视口 480x270 -> 1440x810 自然清晨庭院（无暗框、无虚假路人）：
     上 68% 为清朗晨空（有序 Bayer 渐变、低垂朝阳、飘浮淡云、远山与安静天际线、
     断电弧垂电线与歇息/起飞滑翔的像素晨鸟）；
     下 32% 为绿意庭院（左侧暖石单元门拱与石阶、青草花丛、微风摇曳的左右庭院大树、
     斑驳树影、远处树梢升起的淡淡晨间炊烟、树荫木长椅）
   - 动态演出：主角缓步走出石拱门停在石板路上，投下修长暖金晨影；
     金色微尘与花瓣微叶随风飘浮
   - 双分支温暖结局（onEnter 快照 _neighborFed）：
     - neighborFed === true：隔壁老人坐在右侧树荫木长椅上晒太阳，身旁帆布袋露出
       两颗鲜橙色橘子，待主角停步后温和招手，投下第二道暖长影
     - neighborFed === false：木长椅空着一角，两只小麻雀在温热石阶旁轻巧蹦跳
   - Pass 6 高清 1440x810 渐显三句诗意结语、落款与交互按钮
   ============================================================ */
(function (G) {
  "use strict";

  /** 计算断电弧垂电线在 x 处的纵坐标（温和抛物线弧垂） */
  function wireY(x, leftY, rightY, sag) {
    const t = x / 480;
    return leftY + (rightY - leftY) * t + 4 * sag * t * (1 - t);
  }

  class SceneEnding {
    constructor(engine) {
      this.engine = engine || null;
      this.id = "ending";
      this.titleCn = "清晨庭院";
      this.titleEn = "MORNING COURTYARD";

      this.showHud = false;
      this.enableParticles = true;
      this.enableLighting = true;
      this.enableVignette = true;

      this.staticBgCanvas = null;
      this._elapsed = 0;
      this._dustTimer = 0;
      this._hoverReturn = false;
      this._returning = false;
      this._neighborFed = false;

      // 主角走出石拱门演出状态（脚底中心坐标）
      this._playerX = 56;
      this._playerY = 222;
      this._playerDir = 3; // 0=下, 3=右
      this._playerFrame = 0;
      this._playerDone = false;

      // 3 朵飘浮淡云
      this._clouds = [
        { x: 64, y: 26, w: 58, speed: 2.2 },
        { x: 232, y: 42, w: 74, speed: 1.6 },
        { x: 386, y: 22, w: 50, speed: 2.6 },
      ];

      // 4 只停在断电电线上的晨鸟（周期性轮流起飞滑翔过清晨天空）
      this._birds = [];
      this._birdFlyCooldown = 3.2;

      // 飘浮在微风里的细小暖色花瓣/嫩叶
      this._petals = [];
    }

    /** 底部交互按钮屏幕坐标（1440x810）：【返回封面】右对齐落款基线 */
    _getButtons() {
      return {
        returnBtn: { x: 1152, y: 704, w: 232, h: 52 },
      };
    }

    _initBirdsAndPetals() {
      // 4 只电线晨鸟，分布在不同弧线上
      const perches = [
        { wire: 0, x: 138, facing: 1 },
        { wire: 0, x: 156, facing: -1 },
        { wire: 1, x: 268, facing: 1 },
        { wire: 1, x: 312, facing: -1 },
      ];
      this._birds = perches.map((p, idx) => {
        const py =
          p.wire === 0
            ? wireY(p.x, 70, 74, 15)
            : wireY(p.x, 82, 86, 17);
        return {
          idx: idx,
          wire: p.wire,
          perchX: p.x,
          perchY: py,
          x: p.x,
          y: py,
          vx: 0,
          vy: 0,
          facing: p.facing,
          state: "perched", // "perched" | "flying" | "returning"
          timer: 0,
          hopPhase: idx * 1.7,
        };
      });
      this._birdFlyCooldown = 3.0;

      // 8 枚随清晨微风轻飘的微小暖叶/花瓣
      this._petals = [];
      for (let i = 0; i < 8; i++) {
        this._petals.push({
          x: 60 + i * 54,
          y: 120 + (i % 4) * 28,
          vx: -8 - (i % 3) * 3.5,
          vy: 4 + (i % 2) * 2.5,
          phase: i * 1.15,
          warm: i % 2 === 0,
        });
      }
    }

    onEnter(_spawnPos, engine) {
      if (engine) this.engine = engine;
      const eng = this.engine;

      // 锁定结局分支快照，避免返回封面重置 state 时淡出期间跳变
      this._neighborFed = Boolean(
        eng && eng.state && eng.state.flags && eng.state.flags.neighborFed
      );
      this._returning = false;
      this._hoverReturn = false;
      this._elapsed = 0;
      this._dustTimer = 0;

      // 同步宏观状态为第三幕清晨
      if (eng && eng.state) {
        eng.state.act = 3;
        eng.state.day = 2;
        eng.state.power = false;
        eng.state.timeLabel = "07:10";
      }

      if (eng && eng.camera) {
        eng.camera.setRoomSize(G.CONFIG.WORLD_W, G.CONFIG.WORLD_H);
        eng.camera.follow(G.CONFIG.WORLD_W / 2, G.CONFIG.WORLD_H / 2, 0, true);
      }

      if (!this.staticBgCanvas) {
        this._bakeEndingBg();
      }

      // 重置主角出场位置（左侧石拱单元门内）
      this._playerX = 56;
      this._playerY = 222;
      this._playerDir = 0;
      this._playerFrame = 0;
      this._playerDone = false;

      this._initBirdsAndPetals();

      // 预撒柔和金色晨光微尘
      if (eng && eng.particles) {
        eng.particles.clear();
        const P = G.CONFIG.PAL;
        for (let i = 0; i < 20; i++) {
          eng.particles.emit("dustMote", {
            x: 80 + Math.random() * 380,
            y: 90 + Math.random() * 165,
            color: i % 3 === 0 ? P.cream1 : i % 2 === 0 ? P.amber0 : P.cream0,
            alpha: 0.56,
          });
        }
      }
    }

    onExit() {
      this._hoverReturn = false;
    }

    // ==================== Pass 1：480x270 清晨自然庭院底图烘焙 ====================

    _bakeEndingBg() {
      const W = G.CONFIG.WORLD_W; // 480
      const H = G.CONFIG.WORLD_H; // 270
      const P = G.CONFIG.PAL;
      const { canvas, ctx } = G.Pixel.makeCanvas(W, H);

      // 1. 广袤清朗晨空 (y=0..182，占画面 68%)：#7d9bb5 -> #b8d6c4 -> #f0d3a0 -> #fff0cf
      G.Pixel.bayerRect(ctx, 0, 0, W, 44, P.night4, P.teal7, "v");
      G.Pixel.bayerRect(ctx, 0, 44, W, 56, P.teal7, P.cream0, "v");
      G.Pixel.bayerRect(ctx, 0, 100, W, 58, P.cream0, P.cream1, "v");
      G.Pixel.px(ctx, 0, 158, W, 26, P.cream1);

      // 2. 右侧地平线低垂柔光朝阳 (x=370, y=142)
      const sunX = 370;
      const sunY = 142;
      const drawDisc = (cx, cy, r, color) => {
        ctx.fillStyle = color;
        for (let dy = -r; dy <= r; dy++) {
          const dx = Math.floor(Math.sqrt(r * r - dy * dy));
          ctx.fillRect(cx - dx, cy + dy, dx * 2, 1);
        }
      };
      drawDisc(sunX, sunY, 34, "rgba(255, 240, 207, 0.22)");
      drawDisc(sunX, sunY, 22, "rgba(255, 240, 207, 0.46)");
      drawDisc(sunX, sunY, 13, P.cream1);

      // 3. 远方淡雾山峦与极低矮安静的远城天际线
      this._drawDistantHillsAndSkyline(ctx, W, sunX);

      // 4. 断电弧垂架空电线（y ~ 68..96，横贯晨空）
      this._drawPowerLines(ctx, W);

      // 5. 阳光草地与低矮花丛灌木 (y=182..270，占画面 32%)
      this._drawCourtyardGround(ctx, W, H);

      // 6. 左侧暖石公寓出口拱门与温热石阶 (x=16..88)
      this._drawLeftStoneArchway(ctx);

      // 7. 左侧边缘与右侧庭院两棵大树主体树干与静态冠层
      this._drawLeftEdgeTree(ctx);
      this._drawRightCourtyardTree(ctx);

      // 8. 右侧树荫下的温润木长椅 (x=298..346, y=214..234)
      this._drawWoodenBench(ctx, 298, 214);

      this.staticBgCanvas = canvas;
    }

    /** 绘制远方淡雾山丘与克制低矮的静谧城市轮廓 */
    _drawDistantHillsAndSkyline(ctx, W, sunX) {
      const P = G.CONFIG.PAL;

      // 远山薄雾层（淡青灰过渡）
      for (let x = 0; x < W; x++) {
        const ridgeA =
          156 +
          Math.round(
            Math.sin(x * 0.015) * 9 +
              Math.sin(x * 0.037 + 1.2) * 5
          );
        ctx.fillStyle = P.teal6;
        ctx.fillRect(x, ridgeA, 1, 184 - ridgeA);
        ctx.fillStyle = P.cream0;
        ctx.fillRect(x, ridgeA, 1, 1);
      }

      // 安静疏朗的远景街区与低层屋顶剪影（隐在晨雾里，不压迫天空）
      const skyline = [
        [108, 152, 16, 30],
        [128, 146, 20, 36],
        [152, 156, 14, 26],
        [182, 149, 18, 33],
        [204, 158, 22, 24],
        [278, 150, 18, 32],
        [300, 144, 22, 38],
        [326, 155, 16, 27],
        [412, 148, 20, 34],
        [436, 154, 18, 28],
      ];
      for (let i = 0; i < skyline.length; i++) {
        const b = skyline[i];
        G.Pixel.px(ctx, b[0], b[1], b[2], b[3], P.teal5);
        G.Pixel.hLine(ctx, b[0], b[1], b[2], P.cream0);
        const rimX = b[0] + b[2] <= sunX ? b[0] + b[2] - 1 : b[0];
        G.Pixel.vLine(ctx, rimX, b[1], b[3], P.cream0);
      }

      // 中景远院树丛带（y=166..184，远处炊烟从中升起）
      for (let x = 82; x < W; x += 6) {
        const h = 8 + Math.round(Math.abs(Math.sin(x * 0.09)) * 9);
        const top = 183 - h;
        G.Pixel.px(ctx, x, top, 7, h, P.green2);
        G.Pixel.px(ctx, x + 1, top, 5, 3, P.green3);
        if (x > 210 && x < 410) {
          G.Pixel.px(ctx, x + 2, top, 3, 1, P.green4);
        }
      }
    }

    /** 绘制两条横贯晨空的断电弧垂架空电线与边缘细支架 */
    _drawPowerLines(ctx, W) {
      const P = G.CONFIG.PAL;

      // 右侧边缘细电线杆剪影
      G.Pixel.px(ctx, 471, 64, 3, 126, P.teal2);
      G.Pixel.vLine(ctx, 471, 64, 126, P.tan0);
      G.Pixel.px(ctx, 464, 71, 14, 2, P.teal2);
      G.Pixel.px(ctx, 466, 83, 10, 2, P.teal2);

      // 两条弧垂电线（1px 清晰像素曲线，落点在 y=70..103）
      for (let x = 0; x < W; x++) {
        const y1 = Math.round(wireY(x, 70, 74, 15));
        const y2 = Math.round(wireY(x, 82, 86, 17));
        ctx.fillStyle = P.night2;
        ctx.fillRect(x, y1, 1, 1);
        ctx.fillStyle = P.teal3;
        ctx.fillRect(x, y2, 1, 1);
      }
    }

    /** 绘制阳光充沛的庭院草坪、青石小径与低矮花丛 */
    _drawCourtyardGround(ctx, W, H) {
      const P = G.CONFIG.PAL;

      // 阳光绿地底色与暖光过渡
      G.Pixel.bayerRect(ctx, 0, 182, W, 30, P.green3, P.green4, "v");
      G.Pixel.bayerRect(ctx, 0, 212, W, 34, P.green4, P.green3, "v");
      G.Pixel.bayerRect(ctx, 0, 246, W, H - 246, P.green2, P.green1, "v");

      // 朝阳洒在草坪右侧的温暖高光带
      G.Pixel.bayerRect(ctx, 186, 186, 224, 34, null, P.cream0, 0.22);

      // 低矮庭院灌木丛（沿后缘 y=178..194 柔和衔接远景）
      const bushes = [
        [94, 178, 34, 12],
        [136, 180, 28, 10],
        [204, 177, 42, 13],
        [264, 180, 32, 10],
        [334, 178, 38, 12],
      ];
      for (let i = 0; i < bushes.length; i++) {
        const b = bushes[i];
        G.Pixel.px(ctx, b[0], b[1] + 2, b[2], b[3], P.green1);
        G.Pixel.px(ctx, b[0] + 2, b[1], b[2] - 4, b[3] - 2, P.green2);
        G.Pixel.px(ctx, b[0] + 4, b[1], b[2] - 8, 4, P.green3);
        G.Pixel.px(ctx, b[0] + 8, b[1] + 1, Math.max(4, b[2] - 18), 2, P.green4);
      }

      // 暖石庭院步道（从左侧单元石阶平缓延展到右侧树荫长椅前）
      for (let x = 76; x < W; x++) {
        const wave = Math.round(Math.sin((x - 76) * 0.015) * 4);
        const topY = 224 + wave;
        const botY = 250 + Math.round(wave * 0.6);
        ctx.fillStyle = P.tan1;
        ctx.fillRect(x, topY, 1, botY - topY);
        ctx.fillStyle = P.cream0;
        ctx.fillRect(x, topY, 1, 3);
        ctx.fillStyle = P.wood1;
        ctx.fillRect(x, botY - 2, 1, 2);
      }

      // 步道青石/暖石板接缝（自然错落）
      for (let sx = 88; sx < W - 12; sx += 24) {
        const wave = Math.round(Math.sin((sx - 76) * 0.015) * 4);
        const ty = 225 + wave;
        G.Pixel.vLine(ctx, sx, ty + 1, 11, P.wood0);
        G.Pixel.hLine(ctx, sx, ty + 12, 22, P.wood0);
        G.Pixel.vLine(ctx, sx + 12, ty + 13, 10, P.wood0);
      }

      // 细小草叶与零星晨间小白花/黄花
      const flowers = [
        [114, 206, P.cream1],
        [154, 214, P.amber0],
        [192, 202, P.cream1],
        [244, 212, P.cream1],
        [278, 256, P.amber0],
        [362, 254, P.cream1],
        [118, 258, P.cream1],
        [216, 260, P.amber0],
      ];
      for (let i = 0; i < flowers.length; i++) {
        const f = flowers[i];
        G.Pixel.px(ctx, f[0] - 1, f[1] + 1, 3, 2, P.green2);
        G.Pixel.px(ctx, f[0], f[1], 2, 1, f[2]);
      }
    }

    /** 绘制左侧暖石公寓出口拱门、敞开铁门与温热石阶 (x=16..88) */
    _drawLeftStoneArchway(ctx) {
      const P = G.CONFIG.PAL;

      // 公寓暖石外墙侧角（x=0..84, y=118..236）
      G.Pixel.bevelRect(ctx, 0, 118, 84, 118, P.brown3, P.tan0, P.brown1, P.ink);
      // 面向朝阳的右侧石墙受光暖边
      G.Pixel.px(ctx, 76, 120, 7, 114, P.tan1);
      G.Pixel.vLine(ctx, 82, 120, 114, P.cream1);

      // 温润砖石横缝肌理
      for (let by = 132; by < 230; by += 14) {
        G.Pixel.hLine(ctx, 2, by, 74, P.brown2);
        G.Pixel.hLine(ctx, 2, by + 1, 74, P.wood0);
      }

      // 暖红陶瓦门廊小檐顶 (y=110..122)
      G.Pixel.bevelRect(ctx, 0, 110, 90, 10, P.rust0, P.orange0, P.brown0, P.ink);
      G.Pixel.hLine(ctx, 2, 112, 86, P.amber0);

      // 拱形门洞石框 (x=30..76, y=156..226)
      G.Pixel.bevelRect(ctx, 28, 156, 48, 72, P.tan0, P.cream0, P.wood0, P.ink);
      // 门洞顶部圆弧石拱
      G.Pixel.px(ctx, 34, 162, 36, 66, P.shadow);
      G.Pixel.px(ctx, 38, 158, 28, 6, P.shadow);
      G.Pixel.px(ctx, 36, 164, 32, 62, P.void);
      // 门洞深处隐约透出楼梯间暗蓝微色
      G.Pixel.bayerRect(ctx, 38, 174, 28, 48, null, P.night0, 0.36);

      // 向外敞开靠墙的深青单元铁门扇
      G.Pixel.bevelRect(ctx, 18, 166, 14, 58, P.teal2, P.teal4, P.ink, P.ink);
      G.Pixel.px(ctx, 21, 174, 8, 16, P.teal5);
      G.Pixel.px(ctx, 21, 196, 8, 18, P.teal3);

      // 两级被朝阳晒暖的宽石阶 (x=34..92, y=224..242)
      G.Pixel.bevelRect(ctx, 32, 224, 54, 8, P.tan1, P.cream1, P.wood0, P.ink);
      G.Pixel.bevelRect(ctx, 36, 232, 56, 9, P.tan0, P.cream0, P.brown2, P.ink);
      // 石阶脚底轻阴影
      G.Pixel.px(ctx, 38, 241, 52, 2, "rgba(22, 38, 42, 0.22)");
    }

    /** 绘制画面左缘大树（柔化建筑左角） */
    _drawLeftEdgeTree(ctx) {
      const P = G.CONFIG.PAL;
      // 树冠主体团块
      const clusters = [
        [14, 102, 28],
        [36, 96, 22],
        [4, 126, 22],
      ];
      for (let i = 0; i < clusters.length; i++) {
        const c = clusters[i];
        this._drawLeafCluster(ctx, c[0], c[1], c[2], true);
      }
    }

    /** 绘制右侧庭院大树（树干 + 宽阔树冠覆盖木长椅） */
    _drawRightCourtyardTree(ctx) {
      const P = G.CONFIG.PAL;

      // 稳重暖褐树干与分枝 (x=378..410, y=134..228)
      G.Pixel.bevelRect(ctx, 386, 146, 20, 82, P.brown2, P.wood1, P.brown0, P.ink);
      // 朝阳侧（左侧略受天光、右侧微受高光）树皮纹理
      G.Pixel.px(ctx, 388, 152, 4, 72, P.wood0);
      G.Pixel.px(ctx, 396, 162, 3, 56, P.brown1);
      // 延伸向长椅上方的粗树枝
      G.Pixel.px(ctx, 352, 146, 38, 8, P.brown1);
      G.Pixel.hLine(ctx, 352, 146, 38, P.wood1);
      G.Pixel.px(ctx, 404, 142, 34, 8, P.brown1);
      G.Pixel.hLine(ctx, 404, 142, 34, P.wood0);
      // 树根与草丛交接阴影
      G.Pixel.px(ctx, 376, 224, 42, 6, P.green1);
      G.Pixel.px(ctx, 382, 222, 28, 5, P.brown1);

      // 层次丰富的像素树冠团块（宽敞垂荫至 x=300..476）
      const clusters = [
        [398, 106, 36],
        [358, 120, 32],
        [436, 118, 34],
        [328, 134, 24],
        [462, 136, 26],
        [396, 132, 30],
      ];
      for (let i = 0; i < clusters.length; i++) {
        const c = clusters[i];
        this._drawLeafCluster(ctx, c[0], c[1], c[2], false);
      }
    }

    /** 绘制单个分层像素树冠圆簇 */
    _drawLeafCluster(ctx, cx, cy, r, sunRight) {
      const P = G.CONFIG.PAL;
      const drawBlob = (ox, oy, rad, color) => {
        ctx.fillStyle = color;
        for (let dy = -rad; dy <= rad; dy++) {
          const w = Math.floor(Math.sqrt(rad * rad - dy * dy));
          ctx.fillRect(Math.round(ox - w), Math.round(oy + dy), w * 2, 1);
        }
      };

      // 深影底 -> 中绿 -> 阳面亮绿 -> 边缘暖金透光点
      drawBlob(cx, cy + 2, r, P.green1);
      drawBlob(cx, cy, r - 2, P.green2);
      const hiShift = sunRight ? 4 : -3;
      drawBlob(cx + hiShift, cy - 4, Math.max(4, r - 6), P.green3);
      drawBlob(cx + hiShift * 1.5, cy - 7, Math.max(3, Math.floor(r * 0.52)), P.green4);

      // 零星晨光透叶亮像素
      ctx.fillStyle = P.cream0;
      ctx.fillRect(Math.round(cx + hiShift * 2 - 4), Math.round(cy - r + 5), 3, 1);
      ctx.fillRect(Math.round(cx + hiShift * 2 + 2), Math.round(cy - r + 8), 2, 1);
    }

    /** 绘制树荫下的温润木长椅 (bx=298, by=214, 宽 48) */
    _drawWoodenBench(ctx, bx, by) {
      const P = G.CONFIG.PAL;

      // 长椅底面柔和阴影
      ctx.fillStyle = "rgba(22, 38, 42, 0.28)";
      ctx.fillRect(bx - 6, by + 18, 56, 4);

      // 铸铁椅腿
      G.Pixel.px(ctx, bx + 4, by + 12, 3, 8, P.ink);
      G.Pixel.px(ctx, bx + 41, by + 12, 3, 8, P.ink);
      G.Pixel.px(ctx, bx + 5, by + 2, 2, 12, P.teal1);
      G.Pixel.px(ctx, bx + 41, by + 2, 2, 12, P.teal1);

      // 两根木靠背横条
      G.Pixel.bevelRect(ctx, bx + 2, by + 1, 44, 4, P.wood0, P.tan1, P.brown1, P.ink);
      G.Pixel.bevelRect(ctx, bx + 2, by + 6, 44, 4, P.wood0, P.tan0, P.brown1, P.ink);

      // 座板（受晨光微暖）
      G.Pixel.bevelRect(ctx, bx, by + 11, 48, 5, P.wood1, P.cream0, P.brown2, P.ink);
    }

    // ==================== 每帧更新：主角步出、飘云、晨鸟起飞滑翔、暖风花瓣 ====================

    update(dt) {
      this._elapsed += dt;

      // 1. 主角走出左侧石拱门 -> 下石阶 -> 停步在阳光石板路上 (x=138, y=238)
      if (this._elapsed < 1.15) {
        const t = this._elapsed / 1.15;
        this._playerX = 56 + t * 24; // 56 -> 80
        this._playerY = 222 + t * 14; // 222 -> 236
        this._playerDir = 0;
        this._playerFrame = Math.floor(this._elapsed * 5.2) % 4;
      } else if (this._elapsed < 2.75) {
        const t = (this._elapsed - 1.15) / 1.6;
        this._playerX = 80 + t * 58; // 80 -> 138
        this._playerY = 236 + t * 2; // 236 -> 238
        this._playerDir = 3; // 朝右沐浴朝阳
        this._playerFrame = Math.floor(this._elapsed * 4.8) % 4;
      } else {
        this._playerX = 138;
        this._playerY = 238;
        this._playerDir = 3;
        this._playerFrame = Math.sin(this._elapsed * 1.4) > 0.7 ? 2 : 0;
        this._playerDone = true;
      }

      // 2. 缓慢飘浮的晨云
      for (let i = 0; i < this._clouds.length; i++) {
        const c = this._clouds[i];
        c.x += c.speed * dt;
        if (c.x > G.CONFIG.WORLD_W + 24) {
          c.x = -c.w - 16;
        }
      }

      // 3. 电线上的晨鸟周期性起飞滑翔
      this._birdFlyCooldown -= dt;
      if (this._birdFlyCooldown <= 0) {
        const perched = this._birds.filter((b) => b.state === "perched");
        if (perched.length >= 2) {
          const chosen = perched[Math.floor(Math.random() * perched.length)];
          chosen.state = "flying";
          chosen.timer = 0;
          chosen.facing = Math.random() < 0.65 ? 1 : -1;
          chosen.vx = chosen.facing * (36 + Math.random() * 14);
          chosen.vy = -12 - Math.random() * 8;
        }
        this._birdFlyCooldown = 4.6 + Math.random() * 2.8;
      }

      for (let i = 0; i < this._birds.length; i++) {
        const b = this._birds[i];
        if (b.state === "flying") {
          b.timer += dt;
          b.x += b.vx * dt;
          b.y += (b.vy + Math.sin(b.timer * 4.2) * 8) * dt;
          b.vy = Math.min(4, b.vy + 5.5 * dt);
          if (b.x < -28 || b.x > G.CONFIG.WORLD_W + 28 || b.y < -20) {
            // 稍后从天际轻轻落回电线
            b.state = "returning";
            b.timer = 0;
            b.x = b.facing > 0 ? -18 : G.CONFIG.WORLD_W + 18;
            b.y = Math.max(18, b.perchY - 38);
          }
        } else if (b.state === "returning") {
          b.timer += dt;
          if (b.timer > 2.2) {
            const dx = b.perchX - b.x;
            const dy = b.perchY - b.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 2.2) {
              b.x = b.perchX;
              b.y = b.perchY;
              b.state = "perched";
            } else {
              const spd = Math.min(52, 22 + dist * 0.55);
              b.facing = dx >= 0 ? 1 : -1;
              b.x += (dx / dist) * spd * dt;
              b.y += (dy / dist) * spd * dt;
            }
          }
        }
      }

      // 4. 随晨风轻飘的花瓣/小叶
      for (let i = 0; i < this._petals.length; i++) {
        const p = this._petals[i];
        p.x += (p.vx + Math.sin(this._elapsed * 1.7 + p.phase) * 4) * dt;
        p.y += (p.vy + Math.cos(this._elapsed * 2.1 + p.phase) * 2.2) * dt;
        if (p.x < -8 || p.y > G.CONFIG.WORLD_H + 6) {
          p.x = 300 + Math.random() * 190;
          p.y = 96 + Math.random() * 78;
        }
      }

      // 5. 金色清晨微尘粒子
      this._dustTimer += dt;
      if (this._dustTimer >= 0.3 && this.engine && this.engine.particles) {
        this._dustTimer = 0;
        const P = G.CONFIG.PAL;
        this.engine.particles.emit("dustMote", {
          x: 70 + Math.random() * 390,
          y: 100 + Math.random() * 155,
          color: Math.random() < 0.55 ? P.cream1 : P.amber0,
          alpha: 0.52,
        });
      }
    }

    // ==================== Pass 1 / Pass 2 渲染 ====================

    renderStaticBg(wctx) {
      if (this.staticBgCanvas) {
        wctx.drawImage(this.staticBgCanvas, 0, 0);
      }
    }

    renderDynamic(wctx, _camera, time) {
      const P = G.CONFIG.PAL;
      const sprites = this.engine ? this.engine.sprites : null;

      // 1. 轻柔飘动的清晨淡云
      for (let i = 0; i < this._clouds.length; i++) {
        const c = this._clouds[i];
        const cx = Math.round(c.x);
        const cy = Math.round(c.y);
        wctx.save();
        wctx.globalAlpha = 0.72;
        wctx.fillStyle = P.cream1;
        wctx.fillRect(cx + 8, cy, c.w - 16, 3);
        wctx.fillRect(cx, cy + 3, c.w, 3);
        wctx.fillStyle = P.cream0;
        wctx.fillRect(cx + 4, cy + 6, c.w - 8, 2);
        wctx.restore();
      }

      // 2. 远处树丛后缓缓升起的晨间炊烟（象征邻里在门外自然生火煮水）
      this._drawDistantSmoke(wctx, 242, 174, time);

      // 3. 4 只电线晨鸟（歇息轻摇 / 振翅滑翔）
      this._drawBirds(wctx, time);

      // 4. 左右大树随晨风轻晃的边缘树叶 + 落在地面的斑驳树影
      this._drawSwayingLeavesAndShadows(wctx, time);

      // 5. 人物投向左侧的修长暖金清晨阴影（低垂朝阳在右侧）
      this._drawLongShadow(wctx, Math.round(this._playerX), Math.round(this._playerY), 34, 5);
      if (this._neighborFed) {
        this._drawLongShadow(wctx, 318, 232, 30, 5);
      }

      // 6. 分支演出：
      //    - neighborFed: 树荫木长椅上的隔壁老人（带橘子帆布袋，待主角停步后温和招手）
      //    - !neighborFed: 温热石阶旁轻巧蹦跳的两只小麻雀
      if (this._neighborFed) {
        this._drawSeatedNeighbor(wctx, 310, 204, time);
      } else {
        this._drawGroundSparrow(wctx, 182, 238, time, 0);
        this._drawGroundSparrow(wctx, 206, 243, time, 1.85);
      }

      // 7. 主角精灵（脚底中心对齐 _playerX, _playerY）
      const sheet = sprites ? sprites.get("player_sheet") : null;
      const CW = 20;
      const CH = 32;
      const px = Math.round(this._playerX - CW / 2);
      const py = Math.round(this._playerY - CH + 1);
      if (sheet) {
        wctx.drawImage(
          sheet,
          this._playerFrame * CW,
          this._playerDir * CH,
          CW,
          CH,
          px,
          py,
          CW,
          CH
        );
      }

      // 8. 飘浮在晨风中的暖色花瓣/细叶
      for (let i = 0; i < this._petals.length; i++) {
        const p = this._petals[i];
        wctx.fillStyle = p.warm ? P.cream1 : P.green4;
        wctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 1);
      }
    }

    /** 绘制远处庭院树梢间袅袅升起的晨间炊烟 */
    _drawDistantSmoke(ctx, baseX, baseY, time) {
      const P = G.CONFIG.PAL;
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const cycle = (time * 0.24 + i / 6) % 1;
        const sy = Math.round(baseY - cycle * 38);
        const sx = Math.round(
          baseX + Math.sin(cycle * 5.2 + time * 0.9) * (2.5 + cycle * 4) + cycle * 6
        );
        const sz = cycle < 0.35 ? 2 : cycle < 0.72 ? 3 : 2;
        const alpha = (1 - cycle) * 0.42;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = i % 2 === 0 ? P.cream1 : P.cream0;
        ctx.fillRect(sx, sy, sz + 1, sz);
      }
      ctx.restore();
    }

    /** 绘制歇息或滑翔的 4 只像素晨鸟 */
    _drawBirds(ctx, time) {
      const P = G.CONFIG.PAL;
      for (let i = 0; i < this._birds.length; i++) {
        const b = this._birds[i];
        const bx = Math.round(b.x);
        const by = Math.round(b.y);

        if (b.state === "perched") {
          const bob = Math.sin(time * 2.1 + b.hopPhase) > 0.85 ? -1 : 0;
          // 小巧停歇剪影（朝左/朝右）
          ctx.fillStyle = P.night0;
          ctx.fillRect(bx - 1, by - 3 + bob, 3, 2); // 身体
          ctx.fillRect(bx + (b.facing > 0 ? 1 : -2), by - 4 + bob, 2, 2); // 头
          ctx.fillStyle = P.teal2;
          ctx.fillRect(bx + (b.facing > 0 ? -3 : 2), by - 2 + bob, 2, 1); // 尾羽
          ctx.fillStyle = P.amber0;
          ctx.fillRect(bx + (b.facing > 0 ? 3 : -3), by - 3 + bob, 1, 1); // 小喙
        } else if (b.state === "flying" || (b.state === "returning" && b.timer > 2.2)) {
          const flap = Math.floor(time * 9 + i) % 2 === 0;
          ctx.fillStyle = P.night1;
          ctx.fillRect(bx - 1, by, 3, 1); // 机身
          if (flap) {
            ctx.fillRect(bx - 3, by - 2, 2, 1);
            ctx.fillRect(bx - 2, by - 1, 1, 1);
            ctx.fillRect(bx + 2, by - 2, 2, 1);
            ctx.fillRect(bx + 1, by - 1, 1, 1);
          } else {
            ctx.fillRect(bx - 3, by + 1, 2, 1);
            ctx.fillRect(bx + 2, by + 1, 2, 1);
          }
        }
      }
    }

    /** 绘制微风轻摆的树梢叶簇与地面斑驳树影 */
    _drawSwayingLeavesAndShadows(ctx, time) {
      const P = G.CONFIG.PAL;
      const swayA = Math.round(Math.sin(time * 1.45) * 1.5);
      const swayB = Math.round(Math.sin(time * 1.85 + 1.1) * 1.5);

      // 左侧树梢动叶
      ctx.fillStyle = P.green4;
      ctx.fillRect(46 + swayA, 92, 6, 3);
      ctx.fillRect(36 + swayB, 114, 5, 3);

      // 右侧大树垂枝动叶
      ctx.fillStyle = P.green3;
      ctx.fillRect(306 + swayA, 134, 8, 4);
      ctx.fillRect(324 + swayB, 150, 7, 3);
      ctx.fillStyle = P.green4;
      ctx.fillRect(310 + swayA, 132, 5, 2);
      ctx.fillRect(352 + swayB, 102, 7, 3);
      ctx.fillStyle = P.cream0;
      ctx.fillRect(354 + swayB, 102, 3, 1);

      // 洒在石板路与草坪上的斑驳微动树影
      ctx.save();
      ctx.fillStyle = "rgba(22, 38, 42, 0.16)";
      ctx.fillRect(284 + swayA, 224, 24, 5);
      ctx.fillRect(318 + swayB, 232, 36, 7);
      ctx.fillRect(346 + swayA, 242, 42, 6);
      ctx.fillRect(392 + swayB, 228, 38, 8);
      ctx.fillRect(302 + swayB, 248, 28, 5);
      // 树影间透出的暖阳亮斑
      ctx.fillStyle = "rgba(255, 240, 207, 0.22)";
      ctx.fillRect(312 - swayA, 236, 7, 3);
      ctx.fillRect(356 - swayB, 234, 9, 3);
      ctx.fillRect(334 - swayA, 246, 8, 2);
      ctx.restore();
    }

    /** 绘制投向左侧的修长清晨暖影 */
    _drawLongShadow(ctx, footX, footY, length, height) {
      ctx.save();
      ctx.fillStyle = "rgba(22, 38, 42, 0.24)";
      ctx.fillRect(footX - length, footY - 1, length + 4, height);
      ctx.fillStyle = "rgba(22, 38, 42, 0.14)";
      ctx.fillRect(footX - length - 8, footY, 8, Math.max(2, height - 2));
      ctx.restore();
    }

    /** 绘制坐在右侧树荫木长椅上的隔壁老人 + 装着橘子的帆布小袋（neighborFed 分支） */
    _drawSeatedNeighbor(ctx, ox, oy, time) {
      const P = G.CONFIG.PAL;
      const shouldWave = this._playerDone;
      const waveOffset = shouldWave ? Math.round(Math.sin(time * 2.8) * 1.4) : 0;

      // 坐姿双腿与旧布鞋（垂在长椅前）
      ctx.fillStyle = P.brown0;
      ctx.fillRect(ox + 4, oy + 19, 3, 7);
      ctx.fillRect(ox + 9, oy + 19, 3, 7);
      ctx.fillStyle = P.ink;
      ctx.fillRect(ox + 3, oy + 25, 4, 2);
      ctx.fillRect(ox + 8, oy + 25, 4, 2);

      // 暖锈褐旧外套躯干
      ctx.fillStyle = P.ink;
      ctx.fillRect(ox + 2, oy + 9, 12, 11);
      ctx.fillStyle = P.rust0;
      ctx.fillRect(ox + 3, oy + 10, 10, 9);
      ctx.fillStyle = P.tan0;
      ctx.fillRect(ox + 5, oy + 10, 4, 8);
      // 朝阳侧（右侧）暖金边缘光
      ctx.fillStyle = P.amber0;
      ctx.fillRect(ox + 12, oy + 10, 1, 8);

      // 左臂：主角停步后柔和抬手朝主角招手
      if (shouldWave) {
        ctx.fillStyle = P.ink;
        ctx.fillRect(ox - 1, oy + 6 + waveOffset, 4, 6);
        ctx.fillStyle = P.rust1;
        ctx.fillRect(ox, oy + 7 + waveOffset, 2, 4);
        ctx.fillStyle = P.tan1;
        ctx.fillRect(ox - 1, oy + 5 + waveOffset, 3, 2);
      } else {
        ctx.fillStyle = P.ink;
        ctx.fillRect(ox + 1, oy + 12, 3, 6);
        ctx.fillStyle = P.rust1;
        ctx.fillRect(ox + 2, oy + 13, 2, 4);
      }

      // 头部、银白花发与慈和面容（朝左望向主角）
      ctx.fillStyle = P.ink;
      ctx.fillRect(ox + 4, oy + 1, 8, 8);
      ctx.fillStyle = P.tan1;
      ctx.fillRect(ox + 5, oy + 3, 6, 5);
      ctx.fillStyle = P.cream0;
      ctx.fillRect(ox + 4, oy + 1, 8, 3);
      ctx.fillRect(ox + 10, oy + 3, 2, 3);
      ctx.fillStyle = P.cream1;
      ctx.fillRect(ox + 10, oy + 1, 2, 2);
      ctx.fillStyle = P.ink;
      ctx.fillRect(ox + 6, oy + 5, 1, 1);

      // 老人身旁长椅上的布袋 + 两颗鲜亮橙色像素橘子
      const bx = ox + 17;
      const by = oy + 13;
      ctx.fillStyle = P.ink;
      ctx.fillRect(bx, by, 10, 8);
      ctx.fillStyle = P.tan1;
      ctx.fillRect(bx + 1, by + 2, 8, 5);
      ctx.fillStyle = P.cream0;
      ctx.fillRect(bx + 1, by + 2, 8, 1);
      // 袋口露出的鲜橙橘子
      ctx.fillStyle = P.orange1;
      ctx.fillRect(bx + 2, by - 1, 3, 3);
      ctx.fillRect(bx + 5, by, 3, 3);
      ctx.fillStyle = P.amber0;
      ctx.fillRect(bx + 3, by - 1, 1, 1);
      ctx.fillRect(bx + 6, by, 1, 1);
    }

    /** 绘制石阶旁轻巧蹦跳的像素小麻雀（!neighborFed 分支） */
    _drawGroundSparrow(ctx, baseX, baseY, time, phase) {
      const P = G.CONFIG.PAL;
      const cycle = (time * 0.9 + phase) % 3.2;
      const hopping = cycle < 0.35;
      const hopArc = hopping ? Math.round(Math.sin((cycle / 0.35) * Math.PI) * 4) : 0;
      const stepShift = Math.round(Math.sin(time * 0.35 + phase) * 5);
      const sx = baseX + stepShift;
      const sy = baseY - hopArc;

      // 细小接地影
      ctx.fillStyle = "rgba(22, 38, 42, 0.25)";
      ctx.fillRect(sx - 1, baseY + 1, 5, 1);

      // 小麻雀身体（暖褐背 + 浅米腹 + 小黑眼 + 小尖喙）
      ctx.fillStyle = P.brown2;
      ctx.fillRect(sx, sy - 3, 4, 3);
      ctx.fillStyle = P.cream0;
      ctx.fillRect(sx + 1, sy - 1, 2, 1);
      ctx.fillStyle = P.brown1;
      ctx.fillRect(sx - 2, sy - 2, 2, 1); // 翘起的小尾羽
      ctx.fillStyle = P.amber0;
      ctx.fillRect(sx + 4, sy - 2, 1, 1); // 尖喙
      ctx.fillStyle = P.ink;
      ctx.fillRect(sx + 3, sy - 3, 1, 1); // 眼睛
    }

    // ==================== Pass 4：明朗清晨暖光与低垂朝阳 Bloom ====================

    getAmbientColor() {
      return "rgba(28, 22, 16, 0.08)";
    }

    getLights(_state, time) {
      const pulse = 0.95 + 0.05 * Math.sin(time * 1.4);
      const lights = [
        // 右侧地平线柔光朝阳主晕与选择性 Bloom
        {
          type: "point",
          x: 370,
          y: 142,
          radius: 174 * pulse,
          intensity: 0.92,
          tint: "warm",
          glowAlpha: 0.24,
          bloom: true,
          bloomAlpha: 0.46,
        },
        // 洒满阳光草坪与青石步道的柔和暖金散射光
        {
          type: "point",
          x: 224,
          y: 226,
          radius: 152,
          intensity: 0.54,
          tint: "warm",
          glowAlpha: 0.14,
          bloom: true,
          bloomAlpha: 0.2,
        },
      ];

      if (this._neighborFed) {
        // 树荫木长椅旁一缕温和的晨光
        lights.push({
          type: "point",
          x: 320,
          y: 218,
          radius: 56,
          intensity: 0.5,
          tint: "warm",
          glowAlpha: 0.14,
          bloom: true,
          bloomAlpha: 0.22,
        });
      }

      return lights;
    }

    // ==================== Pass 6：1440x810 诗意结语与交互按钮 ====================

    renderScreenUI(ctx, _time) {
      const C = G.CONFIG.UI_C;
      const tFn = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const t = this._elapsed;

      const fade = (start, dur) => G.Math.clamp((t - start) / dur, 0, 1);

      const line1Alpha = fade(1.1, 1.3);
      const line2Alpha = fade(2.9, 1.4);
      const line3Alpha = fade(4.9, 1.4);
      const titleAlpha = fade(6.0, 1.2);
      const btnAlpha = fade(4.5, 1.1);

      const line1 = tFn("推开铁门，风先扑在脸上。没有提示音，只有青草、潮土和树叶沙沙响。");
      const line2 = tFn(
        this._neighborFed
          ? "树荫下的木长椅温热着。隔壁老人拢了拢布袋里的橘子，眯着眼朝你抬了抬手。"
          : "木长椅空着半边，两只麻雀蹦上晒暖的石阶。远处树冠后头，有人烧起一缕淡白的炊烟。"
      );
      const line3 = tFn("日子重新落回手里，慢了一点，却真切地热着。");

      // 1. 顶部清朗晨空区的轻盈诗意结语卡（不遮挡石拱门、朝阳、晨鸟、大树与长椅）
      if (line1Alpha > 0) {
        const panelX = 78;
        const panelY = 36;
        const panelW = 790;
        const textMaxW = panelW - 68;

        const font1 = (isEn ? "400 20px " : "400 22px ") + G.UI.FONT_SERIF;
        const font2 = (isEn ? "400 18.5px " : "400 20px ") + G.UI.FONT_SERIF;
        const font3 = (isEn ? "600 21px " : "600 23px ") + G.UI.FONT_SERIF;

        ctx.save();
        ctx.font = font1;
        const lines1 = G.UI.wrapText(ctx, line1, textMaxW);
        ctx.font = font2;
        const lines2 = G.UI.wrapText(ctx, line2, textMaxW);
        ctx.font = font3;
        const lines3 = G.UI.wrapText(ctx, line3, textMaxW);
        ctx.restore();

        const step1 = isEn ? 28 : 30;
        const step2 = isEn ? 27 : 30;
        const step3 = isEn ? 29 : 32;
        const y1 = panelY + 54;
        const y2 = y1 + lines1.length * step1 + (isEn ? 10 : 14);
        const y3 = y2 + lines2.length * step2 + (isEn ? 14 : 20);
        const panelH = Math.max(236, y3 - panelY + lines3.length * step3 + 22);

        ctx.save();
        ctx.globalAlpha = line1Alpha * 0.9;
        G.UI.drawPanel(ctx, panelX, panelY, panelW, panelH, {
          bg: "rgba(22, 16, 14, 0.56)",
          border: "rgba(240, 211, 160, 0.42)",
          accent: true,
          shadow: true,
          radius: 4,
        });
        ctx.restore();

        ctx.save();
        ctx.textAlign = "left";
        ctx.textBaseline = "top";

        // 眉标
        ctx.globalAlpha = line1Alpha;
        ctx.font = "500 13px " + G.UI.FONT_SANS;
        ctx.fillStyle = C.amber;
        ctx.fillText(tFn("ACT III · 门外 / EPILOGUE"), panelX + 34, panelY + 24);

        // 第一句（自动折行）
        ctx.font = font1;
        ctx.fillStyle = C.textBright;
        for (let i = 0; i < lines1.length; i++) {
          ctx.fillText(lines1[i], panelX + 34, y1 + i * step1);
        }

        // 第二句（自动按宽度折行）
        if (line2Alpha > 0) {
          ctx.globalAlpha = line2Alpha;
          ctx.font = font2;
          ctx.fillStyle = C.text;
          for (let i = 0; i < lines2.length; i++) {
            ctx.fillText(lines2[i], panelX + 34, y2 + i * step2);
          }
        }

        // 第三句（核心点题，自动折行）
        if (line3Alpha > 0) {
          ctx.globalAlpha = line3Alpha;
          ctx.font = font3;
          ctx.fillStyle = C.amber;
          for (let i = 0; i < lines3.length; i++) {
            ctx.fillText(lines3[i], panelX + 34, y3 + i * step3);
          }
        }

        ctx.restore();
      }

      // 2. 底部片尾落款：《房间》 · 终（加轻柔阴影确保草地上清晰易读）
      if (titleAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = titleAlpha;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "rgba(11, 10, 12, 0.72)";
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;

        ctx.font = "600 28px " + G.UI.FONT_SERIF;
        ctx.fillStyle = C.textBright;
        ctx.fillText(tFn("《房间》 · 终"), 56, 728);

        ctx.font = "400 13px " + G.UI.FONT_SANS;
        ctx.fillStyle = C.text;
        ctx.fillText("THE ROOM  ·  THANK YOU FOR PLAYING", 58, 762);
        ctx.restore();
      }

      // 3. 交互按钮：【 返回封面 】
      if (btnAlpha > 0) {
        const btns = this._getButtons();
        ctx.save();
        ctx.globalAlpha = btnAlpha;
        G.UI.drawButton(ctx, btns.returnBtn, tFn("【  返回封面  】"), {
          hover: this._hoverReturn,
          fontSize: 18,
          accent: true,
        });
        ctx.restore();
      }
    }

    // ==================== 指针交互 ====================

    _isButtonsClickable() {
      return !this._returning && this._elapsed >= 4.5;
    }

    onPointerMove(sx, sy) {
      if (!this._isButtonsClickable()) {
        this._hoverReturn = false;
        return;
      }
      const btns = this._getButtons();
      this._hoverReturn = G.UI.hitRect(btns.returnBtn, sx, sy);
    }

    onPointerDown(sx, sy) {
      if (!this.engine || !this._isButtonsClickable()) return;
      const btns = this._getButtons();

      if (G.UI.hitRect(btns.returnBtn, sx, sy)) {
        this._returning = true;
        this._hoverReturn = false;
        this.engine.events.emit("audio:sfx", { id: "ui" });
        // 重置全局状态（本场景已快照 _neighborFed，淡出期间不会跳变）
        if (this.engine.state) {
          this.engine.state.reset();
        }
        this.engine.switchScene("cover", {
          fadeOutDuration: 0.6,
          fadeInDuration: 0.6,
        });
      }
    }
  }

  G.SceneEnding = SceneEnding;
})(window.G = window.G || {});
