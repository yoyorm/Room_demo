/* ============================================================
   06_scenes/scene_devlab.js
   彩蛋互动展厅：幕后工坊（G.SceneDevLab extends G.RoomScene）
   - 世界尺寸：760 x 250（四展区横向博物馆画廊，由 G.Camera 平滑横向跟随）
   - 展区 01（x: 24..204）：渲染与光照管线（Pass 1 底图 / Y-Sort 排序线 / 粒子 / 光照 / 透视光罩 / Glitch）
   - 展区 02（x: 204..388）：精灵与色板画廊（38 色板 + Bayer 抖动板 + 实时切片高亮主角表 + 预烘焙道具 + 3x/线性切换）
   - 展区 03（x: 388..572）：面包屑跟随与叙事（邻居老人延迟尾随 + 地面轨迹可视化 + 通道 A 动态气泡）
   - 展区 04（x: 572..736）：WebAudio 程序化合成（像素合成台 + 实时跳动频谱墙 + 5 种零素材拟音试听）
   ============================================================ */
(function (G) {
  "use strict";

  // 紧凑 5x7 像素字形（用于地面展区大号标号 01 / 02 / 03 / 04）
  const ZONE_GLYPHS = {
    0: [
      "01110",
      "10001",
      "10011",
      "10101",
      "11001",
      "10001",
      "01110",
    ],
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
    3: [
      "11110",
      "00001",
      "00001",
      "01110",
      "00001",
      "00001",
      "11110",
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
  };

  // 四个展区元数据（供顶部状态栏、进度指示与快速定位使用）
  const ZONES = [
    {
      index: 0,
      code: "01",
      title: "渲染与光照管线",
      desc: "开关 6-Pass 分层渲染、Y-Sort 排序线、离屏挖洞光罩与 Glitch。",
      xMin: 24,
      xMax: 204,
      warpPos: { x: 112, y: 168, dir: 0 },
      loreId: "devlab_render",
    },
    {
      index: 1,
      code: "02",
      title: "精灵与色板画廊",
      desc: "展示 38 色板、Bayer 抖动与实时切片红框，对比 3×最近邻与线性模糊。",
      xMin: 204,
      xMax: 388,
      warpPos: { x: 296, y: 176, dir: 0 },
      loreId: "devlab_sprites",
    },
    {
      index: 2,
      code: "03",
      title: "面包屑跟随与叙事",
      desc: "绕柱漫步测试轴分离滑墙与老人 9 步延迟跟随，试看通道 A 气泡。",
      xMin: 388,
      xMax: 572,
      warpPos: { x: 472, y: 186, dir: 1 },
      loreId: "devlab_follow",
    },
    {
      index: 3,
      code: "04",
      title: "WebAudio 程序化合成",
      desc: "全作零外部音频文件：点击下方试听拟音，观看墙面像素频谱跃动。",
      xMin: 572,
      xMax: 736,
      warpPos: { x: 652, y: 178, dir: 1 },
      loreId: "devlab_audio",
    },
  ];

  // 展区 3 通道 A 动态气泡轮播演示台词
  const DEMO_BUBBLES = [
    "老人：你看，这条气泡直接绑定了我的 headPos 对象引用，走动时也会稳稳跟着头顶！",
    "老人：前面那两个展柱你尽管绕圈走，我的面包屑队列会滞后 9 步平滑拐弯，绝不穿模。",
    "老人：通道 A 轻量气泡不锁操作，通道 B 右侧独白栏承载深度叙事——轻重分层很顺手。",
  ];

  // 不同拟音触发时的 24 柱频谱轮廓（展区 4 示波器视觉反馈）
  const WAVE_PROFILES = {
    blackout: [0.95, 0.92, 0.88, 0.80, 0.72, 0.64, 0.56, 0.48, 0.42, 0.36, 0.30, 0.25, 0.22, 0.18, 0.16, 0.14, 0.12, 0.10, 0.08, 0.08, 0.06, 0.06, 0.05, 0.05],
    step_echo: [0.22, 0.45, 0.85, 0.55, 0.20, 0.14, 0.18, 0.38, 0.62, 0.40, 0.16, 0.12, 0.15, 0.28, 0.42, 0.26, 0.12, 0.10, 0.12, 0.20, 0.26, 0.16, 0.10, 0.08],
    knock: [0.14, 0.20, 0.32, 0.58, 0.88, 0.96, 0.72, 0.42, 0.25, 0.18, 0.24, 0.46, 0.78, 0.86, 0.60, 0.34, 0.22, 0.16, 0.14, 0.12, 0.10, 0.08, 0.08, 0.06],
    bird: [0.06, 0.08, 0.10, 0.12, 0.14, 0.16, 0.18, 0.22, 0.28, 0.35, 0.46, 0.58, 0.72, 0.88, 0.96, 0.84, 0.76, 0.92, 0.82, 0.65, 0.52, 0.38, 0.26, 0.16],
    lock_turn: [0.18, 0.30, 0.48, 0.76, 0.52, 0.34, 0.64, 0.92, 0.68, 0.40, 0.56, 0.84, 0.70, 0.44, 0.32, 0.62, 0.78, 0.50, 0.30, 0.22, 0.18, 0.14, 0.12, 0.10],
    bgm_indoor: [0.46, 0.62, 0.54, 0.44, 0.58, 0.70, 0.56, 0.42, 0.36, 0.48, 0.54, 0.40, 0.30, 0.26, 0.22, 0.18, 0.16, 0.14, 0.12, 0.10, 0.09, 0.08, 0.07, 0.06],
    bgm_dawn: [0.34, 0.48, 0.58, 0.64, 0.54, 0.62, 0.72, 0.66, 0.58, 0.64, 0.70, 0.56, 0.48, 0.52, 0.58, 0.46, 0.38, 0.34, 0.28, 0.24, 0.20, 0.16, 0.12, 0.10],
  };

  class SceneDevLab extends G.RoomScene {
    constructor(engine) {
      super(engine, "devlab", "幕后工坊", "DEVLAB", 760, 250);

      // 使用展厅专属高清展览 HUD，隐藏正篇饱腹度/背包栏
      this.showHud = false;

      // 实时渲染与调试开关
      this.showPass1 = true;
      this.showYSortDebug = false;
      this.enableParticles = true;
      this.enableLighting = true;
      this.debugLightMask = false;
      this.debugLinearScale = false;
      this.showTrailDebug = true;

      // 当前所处展区索引 (0..3)
      this._activeZone = 0;

      // 正篇状态保护快照（避免进入展厅污染手电筒或剧情进度）
      this._savedEquipped = null;
      this._hasSavedState = false;

      // 展区 1 漂浮微尘计时器 & Y-Sort 屏幕标签队列
      this._dustTimer = 0;
      this._ysortDebugEntries = [];

      // 展区 3 邻居老人与面包屑跟随队列
      this._neighbor = null;
      this._trail = [];
      this._neighborEngaged = false;
      this._demoBubbleIdx = 0;

      // 展区 4 像素示波器频谱状态
      this._waveBars = new Array(24).fill(0.08);
      this._waveTargets = new Array(24).fill(0.08);
      this._audioFlash = 0;
      this._lastSfxLabel = "待机监听 · READY";
      this._sfxUnsub = null;

      // 屏幕空间 UI 按钮缓存与悬停状态
      this._hoverBtnId = null;
      this._lastButtons = [];
    }

    // ==================== 房间几何与布局声明 ====================

    getDefaultSpawn() {
      return { x: 112, y: 158, dir: 0 };
    }

    getBounds() {
      // 四展区统一宽敞走廊：x=24..736 (712px), y=116..234 (118px)
      return { x: 24, y: 116, w: 712, h: 118 };
    }

    getColliders() {
      return [
        // 展区 1：微缩卧室家具展组（床、床头柜、中庭盆栽）+ 展台 1
        { x: 36, y: 120, w: 64, h: 20 },
        { x: 108, y: 124, w: 20, h: 12 },
        { x: 150, y: 170, w: 12, h: 8 },
        { x: 177, y: 134, w: 14, h: 10 },

        // 展区 2：独立展示冰箱 + 展台 2
        { x: 218, y: 152, w: 30, h: 14 },
        { x: 357, y: 134, w: 14, h: 10 },

        // 展区 3：两座可供绕行的测试展柱（纸箱堆、小边桌）+ 展台 3
        { x: 426, y: 158, w: 24, h: 12 },
        { x: 502, y: 180, w: 16, h: 10 },
        { x: 541, y: 134, w: 14, h: 10 },

        // 展区 4：像素合成台 + 展台 4
        { x: 618, y: 132, w: 68, h: 14 },
        { x: 707, y: 134, w: 14, h: 10 },
      ];
    }

    getDoors() {
      return [];
    }

    getHotspots() {
      return [
        {
          id: "podium_render",
          label: "01 展台：6-Pass 渲染与光照代码逻辑",
          rect: { x: 172, y: 116, w: 24, h: 32 },
          anchor: { x: 184, y: 144 },
          loreId: "devlab_render",
          important: true,
        },
        {
          id: "podium_sprites",
          label: "02 展台：享元精灵缓存与切片逻辑",
          rect: { x: 352, y: 116, w: 24, h: 32 },
          anchor: { x: 364, y: 144 },
          loreId: "devlab_sprites",
          important: true,
        },
        {
          id: "podium_follow",
          label: "03 展台：面包屑跟随与双通道叙事逻辑",
          rect: { x: 536, y: 116, w: 24, h: 32 },
          anchor: { x: 548, y: 144 },
          loreId: "devlab_follow",
          important: true,
        },
        {
          id: "podium_audio",
          label: "04 展台：WebAudio 零素材合成管线",
          rect: { x: 702, y: 116, w: 24, h: 32 },
          anchor: { x: 714, y: 144 },
          loreId: "devlab_audio",
          important: true,
        },
        {
          id: "synth_console",
          label: "像素音频合成台（点击随机试听）",
          rect: { x: 616, y: 116, w: 72, h: 32 },
          anchor: { x: 652, y: 146 },
          onInteract: () => {
            const list = [
              { id: "blackout", label: "断电下坠 · blackout" },
              { id: "step_echo", label: "回声脚步 · step_echo" },
              { id: "knock", label: "敲玻璃 · knock" },
              { id: "bird", label: "清晨鸟鸣 · bird" },
              { id: "lock_turn", label: "机械开锁 · lock_turn" },
            ];
            const pick = list[Math.floor(Math.random() * list.length)];
            this._triggerAudioDemo(pick.id, pick.label);
          },
        },
      ];
    }

    // ==================== 场景生命周期 ====================

    onEnter(spawnPos, engine) {
      super.onEnter(spawnPos, engine);

      const eng = this.engine;
      const state = eng ? eng.state : null;

      // 重置所有展厅开关为干净初始态
      this.showPass1 = true;
      this.showYSortDebug = false;
      this.enableParticles = true;
      this.enableLighting = true;
      this.debugLightMask = false;
      this.debugLinearScale = false;
      this.showTrailDebug = true;
      this._hoverBtnId = null;
      this._dustTimer = 0;
      this._demoBubbleIdx = 0;

      // 在不修改背包与剧情旗标的前提下，临时开启手电瞄准体验（退出时原样恢复）
      if (state) {
        this._savedEquipped = state.equipped;
        this._hasSavedState = true;
        state.equipped = "flashlight";
      }

      // 初始化展区 3 邻居老人
      this._trail = [];
      this._neighborEngaged = false;
      this._neighbor = {
        x: 472,
        y: 142,
        dir: 2,
        walkPhase: 0,
        moving: false,
        headPos: { x: 472, y: 110 },
      };

      // 重置展区 4 示波器并监听音效事件
      for (let i = 0; i < this._waveBars.length; i++) {
        this._waveBars[i] = 0.08;
        this._waveTargets[i] = 0.08;
      }
      this._audioFlash = 0;
      this._lastSfxLabel = "待机监听 · READY";

      if (this._sfxUnsub) {
        this._sfxUnsub();
        this._sfxUnsub = null;
      }
      if (eng && eng.events) {
        this._sfxUnsub = eng.events.on("audio:sfx", (payload) => {
          if (!this.engine || this.engine.currentScene !== this) return;
          const id = typeof payload === "string" ? payload : payload && payload.id;
          if (id) {
            this._spikeWaveform(id);
          }
        });
      }

      // 预撒展区 1 漂浮微尘粒子
      if (eng && eng.particles) {
        const P = G.CONFIG.PAL;
        for (let i = 0; i < 14; i++) {
          eng.particles.emit("dustMote", {
            x: 36 + Math.random() * 158,
            y: 102 + Math.random() * 116,
            color: i % 3 === 0 ? P.amber0 : P.cream1,
            alpha: 0.62,
          });
        }
      }

      this._syncActiveZone();
    }

    onExit() {
      super.onExit();

      // 确保所有全局渲染调试开关彻底复位，不污染正篇与封面
      this.debugLinearScale = false;
      this.debugLightMask = false;
      this.showPass1 = true;
      this.showYSortDebug = false;
      this.enableParticles = true;
      this.enableLighting = true;
      this._hoverBtnId = null;

      if (this._sfxUnsub) {
        this._sfxUnsub();
        this._sfxUnsub = null;
      }

      // 离开幕后工坊时停止 Zone 4 BGM 试听，交还控制权给正常场景路由
      if (this.engine && this.engine.audio && typeof this.engine.audio.previewBgm === "function") {
        this.engine.audio.previewBgm(null);
      }

      // 还原进入前的手持状态
      if (this._hasSavedState && this.engine && this.engine.state) {
        this.engine.state.equipped = this._savedEquipped;
        this._hasSavedState = false;
      }

      if (this.engine && this.engine.thought) {
        this.engine.thought.clear();
      }
      if (this.engine && this.engine.monologue && this.engine.monologue.isOpen()) {
        this.engine.monologue.close();
      }
    }

    /** 退出幕后工坊并安全返回封面 */
    _exitToCover() {
      if (!this.engine) return;
      this.debugLinearScale = false;
      this.debugLightMask = false;
      this.engine.events.emit("audio:sfx", { id: "ui" });
      if (this.engine.monologue && this.engine.monologue.isOpen()) {
        this.engine.monologue.close();
      }
      if (this.engine.thought) {
        this.engine.thought.clear();
      }
      this.engine.switchScene("cover", {
        fadeOutDuration: 0.4,
        fadeInDuration: 0.5,
      });
    }

    /** 根据主角 X 坐标判定当前展区 */
    _syncActiveZone() {
      const px = this.player ? this.player.x : 112;
      if (px < 204) {
        this._activeZone = 0;
      } else if (px < 388) {
        this._activeZone = 1;
      } else if (px < 572) {
        this._activeZone = 2;
      } else {
        this._activeZone = 3;
      }
    }

    // ==================== Pass 1：760x250 像素展厅静态底图烘焙 ====================

    buildStaticBg(ctx) {
      const P = G.CONFIG.PAL;
      const W = this.worldW; // 760
      const H = this.worldH; // 250
      const sprites = this.engine ? this.engine.sprites : null;

      // 1. 整体深墨基色
      G.Pixel.px(ctx, 0, 0, W, H, P.void);

      // 2. 四展区背墙（y=8..112，温和暗青/深暖灰展馆墙面 + 顶部画廊射灯槽）
      G.Pixel.bayerRect(ctx, 16, 8, W - 32, 104, P.teal1, P.night0, "v");
      // 展区 1 墙面偏暖木暗调，呼应客厅/卧室光影
      G.Pixel.bayerRect(ctx, 16, 8, 188, 104, P.brown0, P.shadow, "v");
      // 展区 4 墙面偏深蓝声学吸音板质感
      G.Pixel.bayerRect(ctx, 572, 8, 172, 104, P.night0, P.teal0, "v");

      // 顶部射灯轨道横杆与 4 组展区射灯头
      G.Pixel.px(ctx, 16, 8, W - 32, 4, P.ink);
      G.Pixel.hLine(ctx, 16, 11, W - 32, P.teal3);
      const lampXs = [78, 152, 240, 303, 362, 446, 514, 620, 688];
      for (let i = 0; i < lampXs.length; i++) {
        const lx = lampXs[i];
        G.Pixel.px(ctx, lx - 3, 10, 6, 3, P.brown2);
        G.Pixel.px(ctx, lx - 1, 13, 2, 1, P.amber0);
      }

      // 墙面踢脚线 (y=108..114)
      G.Pixel.px(ctx, 16, 108, W - 32, 6, P.brown1);
      G.Pixel.hLine(ctx, 16, 108, W - 32, P.wood0);
      G.Pixel.hLine(ctx, 16, 113, W - 32, P.ink);

      // 3. 展厅宽敞地板 (x=16..744, y=114..236)
      this._drawGalleryFloor(ctx, P);

      // 4. 展区 1 背墙装饰画框（展示微缩房间窗影概念稿）
      this._drawZone1WallArt(ctx, P);

      // 5. 展区 2 背墙核心画廊：38 色色板 + 4x4 Bayer 抖动板 + 主角精灵表外框 + 预烘焙家具展板
      this._drawZone2GalleryWall(ctx, P, sprites);

      // 6. 展区 3 背墙原理板：面包屑队列与双通道叙事示意
      this._drawZone3DiagramWall(ctx, P);

      // 7. 展区 4 背墙示波器外框（内部动态波形在 Pass 2 实时绘制）
      this._drawZone4MonitorFrame(ctx, P);

      // 8. 四个展区清晰地板边界线与 2x 像素展区标号 (01 / 02 / 03 / 04)
      const dividers = [204, 388, 572];
      for (let i = 0; i < dividers.length; i++) {
        const dx = dividers[i];
        // 背墙分隔立柱
        G.Pixel.bevelRect(ctx, dx - 2, 8, 4, 106, P.brown1, P.wood0, P.ink, P.ink);
        // 地板镶嵌金铜分界带
        G.Pixel.vLine(ctx, dx - 1, 115, 120, P.ink);
        G.Pixel.vLine(ctx, dx, 115, 120, P.wood1);
        G.Pixel.vLine(ctx, dx + 1, 115, 120, P.brown1);
      }

      // 展区地板大号编号
      this._drawZoneFloorNumber(ctx, "01", 34, 212);
      this._drawZoneFloorNumber(ctx, "02", 214, 212);
      this._drawZoneFloorNumber(ctx, "03", 398, 212);
      this._drawZoneFloorNumber(ctx, "04", 582, 212);

      // 9. 展厅外框建筑切面（四边厚实暗木/钢框，微缩博物馆切面美感）
      G.Pixel.bevelRect(ctx, 0, 0, W, 8, P.brown0, P.brown2, P.void, P.ink);
      G.Pixel.bevelRect(ctx, 0, 0, 16, H, P.brown0, P.brown2, P.void, P.ink);
      G.Pixel.bevelRect(ctx, W - 16, 0, 16, H, P.brown0, P.brown2, P.void, P.ink);
      G.Pixel.bevelRect(ctx, 0, 236, W, 14, P.brown0, P.brown2, P.void, P.ink);
    }

    /** 绘制展厅地板（四个展区各自带微妙质感与统一暖金导向线） */
    _drawGalleryFloor(ctx, P) {
      // 展区 1：深暖木拼花地板
      G.Pixel.px(ctx, 16, 114, 188, 122, P.brown0);
      for (let y = 122; y < 236; y += 10) {
        G.Pixel.hLine(ctx, 16, y, 188, P.shadow);
      }
      for (let x = 40; x < 204; x += 28) {
        G.Pixel.vLine(ctx, x, 114, 122, "rgba(11, 10, 12, 0.25)");
      }

      // 展区 2：暖石板画廊地面
      G.Pixel.px(ctx, 204, 114, 184, 122, P.teal1);
      G.Pixel.bayerRect(ctx, 204, 114, 184, 16, null, P.teal0, 0.35);
      for (let y = 130; y < 236; y += 22) {
        G.Pixel.hLine(ctx, 204, y, 184, P.teal0);
      }
      for (let x = 228; x < 388; x += 32) {
        G.Pixel.vLine(ctx, x, 114, 122, P.teal0);
      }

      // 展区 3：浅灰青算法实验地格（方便直观观察面包屑坐标点与向量线）
      G.Pixel.px(ctx, 388, 114, 184, 122, P.night1);
      for (let y = 128; y < 236; y += 16) {
        G.Pixel.hLine(ctx, 388, y, 184, P.night0);
      }
      for (let x = 404; x < 572; x += 16) {
        G.Pixel.vLine(ctx, x, 114, 122, P.night0);
      }

      // 展区 4：声学录音棚暗板岩地砖
      G.Pixel.px(ctx, 572, 114, 172, 122, P.teal0);
      G.Pixel.bayerRect(ctx, 572, 114, 172, 122, null, P.night0, 0.35);
      for (let y = 132; y < 236; y += 20) {
        G.Pixel.hLine(ctx, 572, y, 172, P.ink);
      }
      for (let x = 596; x < 744; x += 28) {
        G.Pixel.vLine(ctx, x, 114, 122, P.ink);
      }

      // 贯穿四个展区的低饱和暖金参观引导中线（y=198）
      G.Pixel.hLine(ctx, 26, 198, 708, "rgba(204, 149, 96, 0.24)");
      G.Pixel.hLine(ctx, 26, 201, 708, "rgba(11, 10, 12, 0.28)");

      // 墙角顶部柔和 AO 阴影
      G.Pixel.px(ctx, 16, 114, 728, 4, "rgba(11, 10, 12, 0.34)");
    }

    /** 展区 1 背墙：6-Pass 渲染分层像素挂图 */
    _drawZone1WallArt(ctx, P) {
      // 挂画外框 (x=34..186, y=20..82)
      G.Pixel.bevelRect(ctx, 34, 20, 152, 62, P.ink, P.brown2, P.void, P.ink);
      G.Pixel.px(ctx, 37, 23, 146, 56, P.shadow);

      // 6 张叠加透视卡，象征 Pass 1 -> Pass 6 渲染管线
      const layerColors = [P.brown2, P.teal3, P.amber0, P.night3, P.rust1, P.cream0];
      for (let i = 0; i < 6; i++) {
        const lx = 44 + i * 22;
        const ly = 31 + (i % 2) * 3;
        G.Pixel.bevelRect(ctx, lx, ly, 24, 34, P.night0, layerColors[i], P.ink, P.ink);
        G.Pixel.px(ctx, lx + 3, ly + 4, 18, 5, layerColors[i]);
        // 内部迷你示意内容
        if (i === 0) {
          G.Pixel.px(ctx, lx + 4, ly + 12, 16, 16, P.brown1);
        } else if (i === 1) {
          G.Pixel.px(ctx, lx + 9, ly + 13, 6, 14, P.teal4);
        } else if (i === 2) {
          G.Pixel.px(ctx, lx + 6, ly + 14, 2, 2, P.cream1);
          G.Pixel.px(ctx, lx + 14, ly + 19, 2, 2, P.amber0);
          G.Pixel.px(ctx, lx + 9, ly + 24, 2, 2, P.cream0);
        } else if (i === 3) {
          G.Pixel.bayerRect(ctx, lx + 4, ly + 12, 16, 16, P.void, P.amber0, "h");
        } else if (i === 4) {
          G.Pixel.px(ctx, lx + 4, ly + 15, 14, 2, P.rust1);
          G.Pixel.px(ctx, lx + 6, ly + 20, 14, 2, P.teal5);
          G.Pixel.px(ctx, lx + 3, ly + 25, 16, 2, P.amber0);
        } else {
          G.Pixel.bevelRect(ctx, lx + 4, ly + 13, 16, 14, P.brown0, P.cream0, P.ink, P.ink);
        }
      }
    }

    /** 展区 2 背墙：38 色色板 + 4x4 Bayer 抖动板 + 主角表框 + 预烘焙家具展板 */
    _drawZone2GalleryWall(ctx, P, sprites) {
      // A. 左画框 (x=210, y=16, w=54, h=88)：38 色源头控色板 + 4x4 Bayer 抖动演示
      G.Pixel.bevelRect(ctx, 210, 16, 54, 88, P.ink, P.wood0, P.void, P.ink);
      G.Pixel.px(ctx, 212, 18, 50, 84, P.shadow);

      // 38 色色块阵列（8 列 × 5 行，每块 5x5 + 1px 缝隙）
      const palette = G.CONFIG.PALETTE;
      for (let i = 0; i < palette.length; i++) {
        const col = i % 8;
        const row = Math.floor(i / 8);
        const sx = 214 + col * 6;
        const sy = 21 + row * 6;
        G.Pixel.px(ctx, sx, sy, 5, 5, palette[i]);
      }

      // 分割横线
      G.Pixel.hLine(ctx, 214, 54, 46, P.brown2);

      // 三条有序 4x4 Bayer 渐变演示带
      G.Pixel.bayerRect(ctx, 214, 58, 46, 11, P.brown0, P.amber0, "h");
      G.Pixel.bayerRect(ctx, 214, 72, 46, 11, P.teal0, P.teal7, "h");
      G.Pixel.bayerRect(ctx, 214, 86, 46, 11, P.night0, P.cream0, "h");

      // B. 中画框 (x=270, y=12, w=66, h=100)：供 Pass 2 实时渲染 4x4 player_sheet 与动态红框
      G.Pixel.bevelRect(ctx, 270, 12, 66, 100, P.ink, P.amber0, P.void, P.ink);
      G.Pixel.px(ctx, 273, 14, 60, 96, P.teal0);

      // C. 右画框 (x=342, y=16, w=42, h=88)：享元预烘焙道具展架（收音机 / 扫地机 / 石英挂钟）
      G.Pixel.bevelRect(ctx, 342, 16, 42, 88, P.ink, P.wood0, P.void, P.ink);
      G.Pixel.px(ctx, 344, 18, 38, 84, P.shadow);

      // 小展板底托 + 实时从 SpriteCache 取图
      if (sprites) {
        const radioSpr = sprites.get("furn_radio_on");
        if (radioSpr) {
          G.Pixel.px(ctx, 347, 36, 32, 2, P.brown2);
          ctx.drawImage(radioSpr, 352, 20);
        }
        const vacSpr = sprites.get("furn_vac_robot_closed");
        if (vacSpr) {
          G.Pixel.px(ctx, 347, 62, 32, 2, P.brown2);
          ctx.drawImage(vacSpr, 353, 42);
        }
        const clockSpr = sprites.get("furn_clock");
        if (clockSpr) {
          G.Pixel.px(ctx, 347, 92, 32, 2, P.brown2);
          ctx.drawImage(clockSpr, 355, 72);
        }
      }
    }

    /** 展区 3 背墙：面包屑队列与双通道叙事结构图 */
    _drawZone3DiagramWall(ctx, P) {
      G.Pixel.bevelRect(ctx, 398, 18, 164, 78, P.ink, P.teal4, P.void, P.ink);
      G.Pixel.px(ctx, 401, 21, 158, 72, P.night0);

      // 网格底纹
      for (let gx = 413; gx < 556; gx += 14) {
        G.Pixel.vLine(ctx, gx, 22, 70, "rgba(82, 113, 140, 0.22)");
      }
      for (let gy = 33; gy < 90; gy += 14) {
        G.Pixel.hLine(ctx, 402, gy, 156, "rgba(82, 113, 140, 0.22)");
      }

      // 左半：面包屑队列弧线示意（P 领先 -> k=9 滞后点 -> N 跟随）
      const pts = [
        [416, 74], [426, 66], [438, 58], [450, 56],
        [462, 60], [472, 52], [480, 42], [490, 36],
      ];
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const col = i === 2 ? P.amber0 : i === pts.length - 1 ? P.teal6 : P.teal4;
        G.Pixel.px(ctx, pt[0], pt[1], 3, 3, col);
      }
      // 目标节点滞后环
      G.Pixel.bevelRect(ctx, 435, 55, 9, 9, "rgba(240,173,90,0.18)", P.amber0, P.orange0, P.amber0);

      // 右半：通道 A 气泡 + 通道 B 侧栏示意
      G.Pixel.bevelRect(ctx, 506, 29, 44, 18, P.brown0, P.cream0, P.brown2, P.ink);
      G.Pixel.hLine(ctx, 511, 35, 30, P.cream0);
      G.Pixel.hLine(ctx, 511, 39, 22, P.tan0);

      G.Pixel.bevelRect(ctx, 518, 54, 32, 32, P.shadow, P.amber0, P.brown1, P.ink);
      G.Pixel.px(ctx, 522, 59, 10, 4, P.teal5);
      G.Pixel.hLine(ctx, 522, 67, 22, P.cream0);
      G.Pixel.hLine(ctx, 522, 72, 20, P.tan0);
      G.Pixel.hLine(ctx, 522, 77, 16, P.tan0);
    }

    /** 展区 4 背墙：WebAudio 示波器显示框 */
    _drawZone4MonitorFrame(ctx, P) {
      G.Pixel.bevelRect(ctx, 584, 16, 140, 78, P.ink, P.teal5, P.void, P.ink);
      G.Pixel.px(ctx, 588, 20, 132, 70, P.void);
      // 声学指示小灯
      G.Pixel.px(ctx, 592, 24, 3, 3, P.green4);
      G.Pixel.px(ctx, 598, 24, 3, 3, P.amber0);
    }

    /** 在展厅地板上绘制 2x 像素展区大编号（01 / 02 / 03 / 04） */
    _drawZoneFloorNumber(ctx, text, ox, oy) {
      const P = G.CONFIG.PAL;
      const chars = String(text).split("");
      let cx = ox;
      for (let i = 0; i < chars.length; i++) {
        const glyph = ZONE_GLYPHS[chars[i]];
        if (!glyph) {
          cx += 12;
          continue;
        }
        for (let r = 0; r < glyph.length; r++) {
          const row = glyph[r];
          for (let c = 0; c < row.length; c++) {
            if (row[c] !== "1") continue;
            ctx.fillStyle = "rgba(240, 211, 160, 0.24)";
            ctx.fillRect(cx + c * 2, oy + r * 2, 2, 2);
          }
        }
        cx += 12;
      }
      // 编号下方微金装饰细线
      G.Pixel.hLine(ctx, ox, oy + 16, 22, P.wood0);
    }

    // ==================== Pass 1 覆写：支持实时开关静态底图 ====================

    renderStaticBg(wctx, camera) {
      if (!this.showPass1) {
        // 隐藏 Pass 1 底图时，仅绘制极淡暗色蓝图参考格，凸显 Pass 2/3/4 分层效果
        const ox = camera ? camera.ix : 0;
        const oy = camera ? camera.iy : 0;
        wctx.save();
        wctx.fillStyle = "rgba(31, 58, 62, 0.24)";
        for (let gx = 0; gx < this.worldW; gx += 32) {
          wctx.fillRect(gx - ox, 0 - oy, 1, this.worldH);
        }
        for (let gy = 0; gy < this.worldH; gy += 32) {
          wctx.fillRect(0 - ox, gy - oy, this.worldW, 1);
        }
        wctx.restore();
        return;
      }
      super.renderStaticBg(wctx, camera);
    }

    // ==================== Pass 2：动态展品、实时精灵切片、面包屑可视化与 Y-Sort ====================

    renderDynamic(wctx, camera, time) {
      const camX = camera ? camera.ix : 0;
      const camY = camera ? camera.iy : 0;

      // 0. 墙面与地面底层实时可视化（始终在 Y-Sort 角色脚下）
      this._renderZone2LiveSheet(wctx, camX, camY, time);
      this._renderZone4Waveform(wctx, camX, camY, time);
      if (this.showTrailDebug) {
        this._renderBreadcrumbDebug(wctx, camX, camY, time);
      }

      // 1. 收集动态物件与角色并按脚底 Y 升序排序
      const yList = [];
      this.drawDynamicProps(wctx, time, yList);

      yList.push({
        y: this.player.y,
        debugX: this.player.x,
        debugW: 22,
        debugLabel: "PLAYER",
        draw: (ctx) => {
          this.player.render(
            ctx,
            this.engine ? this.engine.sprites : null,
            camX,
            camY
          );
        },
      });

      yList.sort((a, b) => a.y - b.y);

      this._ysortDebugEntries = [];
      for (let i = 0; i < yList.length; i++) {
        const item = yList[i];
        item.draw(wctx, camera);
        if (this.showYSortDebug && typeof item.debugX === "number") {
          const lineW = item.debugW || 24;
          const lx = Math.round(item.debugX - lineW / 2 - camX);
          const ly = Math.round(item.y - camY);
          // 清晰金色脚底排序基准线 + 中点菱形锚点
          wctx.fillStyle = G.CONFIG.PAL.amber0;
          wctx.fillRect(lx, ly, lineW, 1);
          wctx.fillStyle = G.CONFIG.PAL.cream1;
          wctx.fillRect(Math.round(item.debugX - camX) - 1, ly - 1, 3, 3);
          this._ysortDebugEntries.push({
            x: item.debugX,
            y: item.y,
            label: "y=" + Math.round(item.y),
          });
        }
      }

      // 2. 绘制悬停微高光与 Tab 脉冲高亮
      this._renderHotspotHighlights(wctx, camX, camY, time);
    }

    drawDynamicProps(_ctx, time, yList) {
      const sprites = this.engine ? this.engine.sprites : null;
      const pushSprite = (key, x, y, footY, debugLabel) => {
        const spr = sprites ? sprites.get(key) : null;
        if (!spr) return;
        yList.push({
          y: footY,
          debugX: x + spr.width * 0.5,
          debugW: Math.max(18, spr.width - 4),
          debugLabel: debugLabel || key,
          draw: (wctx, camera) => {
            const ox = camera ? camera.ix : 0;
            const oy = camera ? camera.iy : 0;
            wctx.drawImage(spr, Math.round(x - ox), Math.round(y - oy));
          },
        });
      };

      // ---- 展区 1：微缩卧室家具集群 ----
      pushSprite("furn_bed", 34, 88, 142, "BED");
      pushSprite("furn_nightstand_on", 106, 110, 138, "LAMP");
      pushSprite("furn_plant", 146, 148, 180, "PLANT");

      // ---- 展区 2：地面展示实体精灵 ----
      pushSprite("furn_fridge_off", 216, 114, 166, "FRIDGE");

      // ---- 展区 3：两座可供绕行测试跟随的展柱 ----
      pushSprite("furn_box_stack", 424, 146, 170, "BOXES");
      pushSprite("furn_side_table", 500, 170, 192, "TABLE");

      // ---- 展区 3：同行邻居老人（Y-Sort 融入展厅深度） ----
      if (this._neighbor) {
        yList.push({
          y: Math.round(this._neighbor.y),
          debugX: this._neighbor.x,
          debugW: 20,
          debugLabel: "NPC",
          draw: (wctx, camera) => {
            this._drawNeighbor(wctx, camera, time);
          },
        });
      }

      // ---- 展区 4：像素音频合成台 ----
      yList.push({
        y: 146,
        debugX: 652,
        debugW: 72,
        debugLabel: "SYNTH",
        draw: (wctx, camera) => {
          this._drawSynthConsole(wctx, camera, time);
        },
      });

      // ---- 四座博物馆代码解说展台 ----
      const podiums = [
        { x: 176, y: 122, footY: 144, accent: G.CONFIG.PAL.amber0 },
        { x: 356, y: 122, footY: 144, accent: G.CONFIG.PAL.teal6 },
        { x: 540, y: 122, footY: 144, accent: G.CONFIG.PAL.cream0 },
        { x: 706, y: 122, footY: 144, accent: G.CONFIG.PAL.night4 },
      ];
      for (let i = 0; i < podiums.length; i++) {
        const pd = podiums[i];
        yList.push({
          y: pd.footY,
          debugX: pd.x + 8,
          debugW: 18,
          debugLabel: "PODIUM",
          draw: (wctx, camera) => {
            this._drawMuseumPodium(wctx, camera, pd.x, pd.y, pd.accent, time + i * 0.8);
          },
        });
      }
    }

    /** 展区 2 背墙动态层：实时绘制 0.75x (60x96) player_sheet 与跟随玩家步态跳动的琥珀/朱红切片框 */
    _renderZone2LiveSheet(wctx, camX, camY, time) {
      const sprites = this.engine ? this.engine.sprites : null;
      const sheet = sprites ? sprites.get("player_sheet") : null;
      if (!sheet) return;

      const P = G.CONFIG.PAL;
      const sx = 273 - camX;
      const sy = 14 - camY;
      const cellW = 15; // 20 * 0.75 = 15（严格整数）
      const cellH = 24; // 32 * 0.75 = 24（严格整数）

      // 离屏精灵表完整上墙
      wctx.save();
      wctx.imageSmoothingEnabled = false;
      wctx.drawImage(sheet, 0, 0, 80, 128, sx, sy, cellW * 4, cellH * 4);

      // 4x4 极细切片网格辅助线
      wctx.fillStyle = "rgba(134, 179, 162, 0.24)";
      for (let c = 1; c < 4; c++) {
        wctx.fillRect(sx + c * cellW, sy, 1, cellH * 4);
      }
      for (let r = 1; r < 4; r++) {
        wctx.fillRect(sx, sy + r * cellH, cellW * 4, 1);
      }

      // 根据玩家当前实时朝向 (dir) 与步态帧 (frame) 高亮切片红/琥珀框
      const frame = this.player.moving ? Math.floor(this.player.walkPhase) % 4 : 0;
      const dir = this.player.dir || 0;
      const bx = sx + frame * cellW;
      const by = sy + dir * cellH;
      const pulse = 0.75 + 0.25 * Math.sin(time * 8.0);

      // 单元格内微暖高亮底
      wctx.fillStyle = "rgba(240, 173, 90, 0.16)";
      wctx.fillRect(bx + 1, by + 1, cellW - 2, cellH - 2);

      // 外圈朱红 + 内圈亮琥珀双线切片框
      wctx.globalAlpha = pulse;
      wctx.fillStyle = P.rust1;
      wctx.fillRect(bx - 1, by - 1, cellW + 2, 1);
      wctx.fillRect(bx - 1, by + cellH, cellW + 2, 1);
      wctx.fillRect(bx - 1, by - 1, 1, cellH + 2);
      wctx.fillRect(bx + cellW, by - 1, 1, cellH + 2);

      wctx.fillStyle = P.amber0;
      wctx.fillRect(bx, by, cellW, 1);
      wctx.fillRect(bx, by + cellH - 1, cellW, 1);
      wctx.fillRect(bx, by, 1, cellH);
      wctx.fillRect(bx + cellW - 1, by, 1, cellH);
      wctx.restore();
    }

    /** 展区 3 地面实时可视化：面包屑节点、轨迹连线、滞后 k 步目标环与金色虚线跟随向量 */
    _renderBreadcrumbDebug(wctx, camX, camY, time) {
      const P = G.CONFIG.PAL;
      const trail = this._trail;
      const n = this._neighbor;
      if (!n) return;

      wctx.save();

      // 1. 轨迹折线
      if (trail.length >= 2) {
        wctx.strokeStyle = "rgba(134, 179, 162, 0.55)";
        wctx.lineWidth = 1;
        wctx.beginPath();
        wctx.moveTo(Math.round(trail[0].x - camX) + 0.5, Math.round(trail[0].y - camY) + 0.5);
        for (let i = 1; i < trail.length; i++) {
          wctx.lineTo(Math.round(trail[i].x - camX) + 0.5, Math.round(trail[i].y - camY) + 0.5);
        }
        wctx.stroke();
      }

      // 2. 每枚面包屑发光采样点
      const lagSteps = 9;
      const targetIdx = trail.length > 0 ? Math.max(0, trail.length - 1 - lagSteps) : -1;

      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const px = Math.round(pt.x - camX);
        const py = Math.round(pt.y - camY);
        const ratio = (i + 1) / Math.max(1, trail.length);
        wctx.globalAlpha = 0.32 + 0.62 * ratio;
        wctx.fillStyle = i === targetIdx ? P.cream1 : P.teal6;
        wctx.fillRect(px - 1, py - 1, 2, 2);
      }

      // 3. 锁定目标环 + 老人脚底 -> 目标点金色虚线向量
      if (targetIdx >= 0) {
        const target = trail[targetIdx];
        const tx = Math.round(target.x - camX);
        const ty = Math.round(target.y - camY);
        const nx = Math.round(n.x - camX);
        const ny = Math.round(n.y - camY);
        const pulse = 0.65 + 0.35 * Math.sin(time * 6.5);

        // 金色虚线跟随向量
        wctx.globalAlpha = 0.9;
        wctx.strokeStyle = P.amber0;
        wctx.lineWidth = 1;
        wctx.setLineDash([3, 2]);
        wctx.beginPath();
        wctx.moveTo(nx + 0.5, ny + 0.5);
        wctx.lineTo(tx + 0.5, ty + 0.5);
        wctx.stroke();
        wctx.setLineDash([]);

        // 目标点脉冲方环
        wctx.globalAlpha = pulse;
        wctx.fillStyle = P.amber0;
        wctx.fillRect(tx - 4, ty - 4, 9, 1);
        wctx.fillRect(tx - 4, ty + 4, 9, 1);
        wctx.fillRect(tx - 4, ty - 4, 1, 9);
        wctx.fillRect(tx + 4, ty - 4, 1, 9);
        wctx.fillStyle = P.cream1;
        wctx.fillRect(tx - 1, ty - 1, 3, 3);
      } else {
        // 尚未激活前，在老人周围画一圈柔和提示脉冲环
        const nx = Math.round(n.x - camX);
        const ny = Math.round(n.y - camY);
        const pulse = 0.35 + 0.3 * Math.sin(time * 3.5);
        wctx.globalAlpha = pulse;
        wctx.fillStyle = P.teal6;
        wctx.fillRect(nx - 8, ny - 4, 17, 1);
        wctx.fillRect(nx - 8, ny + 4, 17, 1);
      }

      wctx.restore();
    }

    /** 展区 4 背墙实时像素频谱可视化 */
    _renderZone4Waveform(wctx, camX, camY, time) {
      const P = G.CONFIG.PAL;
      const ox = 588 - camX;
      const oy = 20 - camY;
      const sw = 132;
      const sh = 70;

      wctx.save();
      // 示波器内部暗格线
      wctx.fillStyle = "rgba(31, 58, 62, 0.42)";
      wctx.fillRect(ox, oy + 35, sw, 1);
      for (let gx = 16; gx < sw; gx += 16) {
        wctx.fillRect(ox + gx, oy + 8, 1, sh - 12);
      }

      // 24 根动态彩色像素频谱柱
      const barCount = this._waveBars.length;
      const barW = 4;
      const gap = 1;
      const startX = ox + 6;
      const baseY = oy + sh - 7;
      const maxH = 48;

      for (let i = 0; i < barCount; i++) {
        const idle = 0.07 + 0.04 * Math.sin(time * 3.2 + i * 0.45);
        const amp = G.Math.clamp(Math.max(idle, this._waveBars[i]), 0.05, 1.0);
        const h = Math.max(2, Math.round(amp * maxH));
        const bx = startX + i * (barW + gap);
        const by = baseY - h;

        // 按振幅分层着色（青绿 -> 琥珀 -> 橙红 -> 暖白峰顶）
        let col = P.teal5;
        if (amp > 0.72) col = P.orange1;
        else if (amp > 0.42) col = P.amber0;
        else if (amp > 0.22) col = P.teal6;

        wctx.fillStyle = col;
        wctx.fillRect(bx, by, barW, h);

        // 顶部 2px 峰值发光帽
        wctx.fillStyle = amp > 0.35 ? P.cream1 : P.teal7;
        wctx.fillRect(bx, by, barW, 2);

        // 底部柔和镜像微弱倒影
        wctx.fillStyle = "rgba(95, 143, 134, 0.26)";
        wctx.fillRect(bx, baseY + 1, barW, Math.max(1, Math.floor(h * 0.14)));
      }

      // 触发瞬间的扫描高光横线
      if (this._audioFlash > 0.05) {
        wctx.globalAlpha = this._audioFlash * 0.45;
        wctx.fillStyle = P.cream1;
        wctx.fillRect(ox + 2, oy + 10, sw - 4, 2);
      }

      wctx.restore();
    }

    /** 绘制博物馆代码解说展台 (16x22) */
    _drawMuseumPodium(wctx, camera, wx, wy, accentCol, time) {
      const P = G.CONFIG.PAL;
      const ox = camera ? camera.ix : 0;
      const oy = camera ? camera.iy : 0;
      const x = Math.round(wx - ox);
      const y = Math.round(wy - oy);

      // 落地投影
      wctx.fillStyle = "rgba(11, 10, 12, 0.38)";
      wctx.fillRect(x - 1, y + 20, 18, 4);

      // 深木底座与立柱
      G.Pixel.bevelRect(wctx, x + 1, y + 18, 14, 4, P.brown1, P.wood0, P.ink, P.ink);
      G.Pixel.bevelRect(wctx, x + 3, y + 7, 10, 12, P.brown0, P.brown2, P.ink, P.ink);
      // 倾斜铜框展示顶板
      G.Pixel.bevelRect(wctx, x, y + 2, 16, 7, P.teal1, accentCol, P.ink, P.ink);

      // 顶板上微亮代码铭牌图标
      const glow = 0.65 + 0.35 * Math.sin(time * 3.0);
      wctx.save();
      wctx.globalAlpha = glow;
      wctx.fillStyle = P.cream1;
      wctx.fillRect(x + 3, y + 4, 6, 1);
      wctx.fillStyle = accentCol;
      wctx.fillRect(x + 3, y + 6, 10, 1);
      wctx.restore();
    }

    /** 绘制展区 4 像素音频合成台 (72x28) */
    _drawSynthConsole(wctx, camera, time) {
      const P = G.CONFIG.PAL;
      const ox = camera ? camera.ix : 0;
      const oy = camera ? camera.iy : 0;
      const x = Math.round(616 - ox);
      const y = Math.round(118 - oy);

      // 落地阴影
      wctx.fillStyle = "rgba(11, 10, 12, 0.40)";
      wctx.fillRect(x + 2, y + 25, 68, 5);

      // 两侧金属桌腿与主工作台
      G.Pixel.bevelRect(wctx, x + 4, y + 18, 5, 10, P.teal2, P.teal4, P.ink, P.ink);
      G.Pixel.bevelRect(wctx, x + 63, y + 18, 5, 10, P.teal2, P.teal4, P.ink, P.ink);
      G.Pixel.bevelRect(wctx, x, y + 4, 72, 16, P.teal1, P.teal3, P.ink, P.ink);
      G.Pixel.bevelRect(wctx, x + 3, y + 2, 66, 12, P.night0, P.wood0, P.ink, P.ink);

      // 左侧迷你像素键盘 (white/dark keys)
      for (let k = 0; k < 7; k++) {
        G.Pixel.px(wctx, x + 7 + k * 4, y + 8, 3, 5, P.cream0);
        if (k !== 2 && k !== 6) {
          G.Pixel.px(wctx, x + 9 + k * 4, y + 8, 2, 3, P.ink);
        }
      }

      // 右侧 4 个推子与跳动电平指示灯
      for (let f = 0; f < 4; f++) {
        const fx = x + 41 + f * 6;
        G.Pixel.px(wctx, fx, y + 5, 2, 8, P.void);
        const knobY = y + 6 + Math.round((0.5 + 0.5 * Math.sin(time * 2.2 + f * 1.4)) * 4);
        G.Pixel.px(wctx, fx - 1, knobY, 4, 2, P.amber0);
      }

      // 顶部状态 LED 灯排
      const blink = Math.sin(time * 4.5) > 0;
      G.Pixel.px(wctx, x + 8, y + 4, 2, 2, blink ? P.green4 : P.green2);
      G.Pixel.px(wctx, x + 13, y + 4, 2, 2, this._audioFlash > 0.15 ? P.cream1 : P.amber0);
      G.Pixel.px(wctx, x + 18, y + 4, 2, 2, P.teal6);
    }

    /** 绘制 20x30 像素邻居老人（复用自楼梯间的干净像素造型 + 暖琥珀提灯） */
    _drawNeighbor(wctx, camera, time) {
      const n = this._neighbor;
      if (!n) return;
      const P = G.CONFIG.PAL;
      const ox = camera ? camera.ix : 0;
      const oy = camera ? camera.iy : 0;

      const frame = n.moving ? Math.floor(n.walkPhase) % 4 : 0;
      const bob = n.moving && (frame === 1 || frame === 3) ? -1 : 0;
      const stride = n.moving ? (frame === 1 ? 1 : frame === 3 ? -1 : 0) : 0;

      const x = Math.round(n.x - 10 - ox);
      const y = Math.round(n.y - 29 - oy);

      // 地面脚影
      wctx.fillStyle = "rgba(11, 10, 12, 0.34)";
      wctx.fillRect(Math.round(n.x - 6 - ox), Math.round(n.y - 2 - oy), 12, 3);

      // 双腿与布鞋
      wctx.fillStyle = P.ink;
      wctx.fillRect(x + 6, y + 23, 3, 6 + (stride > 0 ? 1 : 0));
      wctx.fillRect(x + 11, y + 23, 3, 6 + (stride < 0 ? 1 : 0));
      wctx.fillStyle = P.brown0;
      wctx.fillRect(x + 6, y + 23, 2, 4);
      wctx.fillRect(x + 11, y + 23, 2, 4);
      wctx.fillStyle = P.shadow;
      wctx.fillRect(x + 5, y + 27 + (stride > 0 ? 1 : 0), 4, 2);
      wctx.fillRect(x + 11, y + 27 + (stride < 0 ? 1 : 0), 4, 2);

      // 暖锈褐棉袄躯干
      const by = y + bob;
      wctx.fillStyle = P.ink;
      wctx.fillRect(x + 4, by + 11, 12, 14);
      wctx.fillStyle = P.rust0;
      wctx.fillRect(x + 5, by + 12, 10, 12);
      wctx.fillStyle = P.rust1;
      wctx.fillRect(x + 5, by + 12, 10, 4);
      wctx.fillRect(x + 6, by + 16, 4, 7);
      wctx.fillStyle = P.tan0;
      wctx.fillRect(x + 6, by + 11, 8, 2);
      wctx.fillStyle = P.cream0;
      wctx.fillRect(x + 8, by + 11, 4, 1);
      if (n.dir !== 1) {
        wctx.fillStyle = P.brown0;
        wctx.fillRect(x + 9, by + 15, 1, 8);
        wctx.fillStyle = P.tan1;
        wctx.fillRect(x + 10, by + 16, 1, 1);
        wctx.fillRect(x + 10, by + 19, 1, 1);
      }

      // 头部与银发
      wctx.fillStyle = P.ink;
      wctx.fillRect(x + 5, by + 2, 10, 10);
      wctx.fillStyle = P.teal7;
      wctx.fillRect(x + 6, by + 3, 8, 4);
      wctx.fillStyle = P.cream1;
      wctx.fillRect(x + 7, by + 3, 6, 2);
      wctx.fillStyle = P.night4;
      wctx.fillRect(x + 6, by + 6, 8, 1);

      if (n.dir === 1) {
        wctx.fillStyle = P.teal7;
        wctx.fillRect(x + 6, by + 6, 8, 4);
        wctx.fillStyle = P.night4;
        wctx.fillRect(x + 6, by + 9, 8, 2);
      } else {
        wctx.fillStyle = P.tan1;
        wctx.fillRect(x + 6, by + 6, 8, 5);
        wctx.fillStyle = P.cream0;
        wctx.fillRect(x + 7, by + 6, 6, 3);
        wctx.fillStyle = P.teal7;
        wctx.fillRect(x + 6, by + 6, 1, 3);
        wctx.fillRect(x + 13, by + 6, 1, 3);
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

      // 手提暖琥珀小灯
      const sway = n.moving ? (frame === 1 ? 1 : frame === 3 ? -1 : 0) : 0;
      const lx = x + 14 + sway;
      const ly = by + 14;
      wctx.fillStyle = P.rust1;
      wctx.fillRect(x + 13, by + 14, 3, 3);
      wctx.fillStyle = P.tan1;
      wctx.fillRect(lx, ly, 2, 2);
      wctx.fillStyle = P.brown3;
      wctx.fillRect(lx + 1, ly + 1, 2, 1);
      wctx.fillStyle = P.ink;
      wctx.fillRect(lx, ly + 2, 4, 5);
      const glowBright = Math.sin(time * 5.2) > -0.25;
      wctx.fillStyle = P.amber0;
      wctx.fillRect(lx + 1, ly + 3, 2, 3);
      wctx.fillStyle = glowBright ? P.cream1 : P.orange1;
      wctx.fillRect(lx + 1, ly + 4, 1, 1);
    }

    // ==================== Pass 4：展厅画廊射灯 + 玩家手电 + 老人提灯 ====================

    getAmbientColor() {
      return "rgba(10, 15, 22, 0.54)";
    }

    getLights(_state, time) {
      const lights = [];
      const center = this.player.getCenter();

      // 1. 玩家实时鼠标瞄准手电锥形光
      lights.push({
        type: "cone",
        x: center.x,
        y: center.y,
        angle: this.player.aimAngle,
        length: 164,
        spread: 108,
        intensity: 0.92,
        glowAlpha: 0.14,
        bloom: true,
        bloomAlpha: 0.36,
      });

      // 2. 展区 1 床头暖灯（温和呼吸）
      const lampBreath = 0.94 + 0.06 * Math.sin(time * 2.4);
      lights.push({
        type: "point",
        x: 118,
        y: 118,
        radius: 68 * lampBreath,
        intensity: 0.88,
        tint: "warm",
        glowAlpha: 0.22,
        bloom: true,
        bloomAlpha: 0.44,
      });

      // 3. 四座展区博物馆顶置射灯（照亮展品墙与展台）
      const spots = [
        { x: 110, y: 74, r: 96, tint: "warm" },
        { x: 298, y: 72, r: 108, tint: "warm" },
        { x: 478, y: 74, r: 102, tint: "cool" },
        { x: 654, y: 74, r: 100, tint: "cool" },
      ];
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        lights.push({
          type: "point",
          x: sp.x,
          y: sp.y,
          radius: sp.r,
          intensity: 0.72,
          tint: sp.tint,
          glowAlpha: 0.11,
          bloom: false,
        });
      }

      // 4. 展区 3 同行老人的温暖手提灯
      if (this._neighbor) {
        const lantern = 0.94 + 0.06 * Math.sin(time * 3.4);
        lights.push({
          type: "point",
          x: this._neighbor.x + 6,
          y: this._neighbor.y - 12,
          radius: 44 * lantern,
          intensity: 0.68,
          tint: "warm",
          glowAlpha: 0.16,
          bloom: true,
          bloomAlpha: 0.32,
        });
      }

      // 5. 展区 4 示波器屏幕冷光（随音效触发增强）
      lights.push({
        type: "point",
        x: 654,
        y: 54,
        radius: 64 + this._audioFlash * 26,
        intensity: 0.62 + this._audioFlash * 0.25,
        tint: "cool",
        glowAlpha: 0.12 + this._audioFlash * 0.12,
        bloom: true,
        bloomAlpha: 0.28 + this._audioFlash * 0.24,
      });

      return lights;
    }

    // ==================== 每帧更新：展区同步、微尘、面包屑算法、频谱衰减 ====================

    onSceneUpdate(dt) {
      this._syncActiveZone();

      // 1. 展区 1 飘浮微尘粒子发射
      if (this.enableParticles && this.engine && this.engine.particles) {
        this._dustTimer += dt;
        if (this._dustTimer >= 0.34) {
          this._dustTimer = 0;
          const P = G.CONFIG.PAL;
          this.engine.particles.emit("dustMote", {
            x: 36 + Math.random() * 158,
            y: 102 + Math.random() * 116,
            color: Math.random() < 0.45 ? P.amber0 : P.cream1,
            alpha: 0.6,
          });
        }
      }

      // 2. 展区 3 邻居面包屑跟随更新
      if (this._neighbor) {
        this._updateNeighbor(dt);
      }

      // 3. 展区 4 示波器柱状衰减与平滑
      if (this._audioFlash > 0) {
        this._audioFlash = Math.max(0, this._audioFlash - dt * 1.9);
      }
      const riseT = 1 - Math.exp(-20 * dt);
      const decayRate = 1.45 * dt;
      const previewBgm =
        this.engine &&
        this.engine.audio &&
        typeof this.engine.audio.getCurrentBgmKey === "function"
          ? this.engine.audio.getCurrentBgmKey()
          : null;
      const tNow = this.engine ? this.engine.time || 0 : 0;
      for (let i = 0; i < this._waveBars.length; i++) {
        let floor = 0.06;
        if (previewBgm && i < 18) {
          const isDawn = previewBgm === "ending_dawn";
          const wave =
            0.5 + 0.5 * Math.sin(tNow * (isDawn ? 2.4 : 1.55) + i * 0.42);
          const taper = 1 - i / 20;
          floor = 0.08 + wave * taper * (isDawn ? 0.34 : 0.24);
        }
        this._waveTargets[i] = Math.max(floor, this._waveTargets[i] - decayRate);
        if (this._waveBars[i] < this._waveTargets[i]) {
          this._waveBars[i] = G.Math.lerp(this._waveBars[i], this._waveTargets[i], riseT);
        } else {
          this._waveBars[i] = Math.max(floor, this._waveBars[i] - decayRate * 0.95);
        }
      }
    }

    /** 检测邻居脚底候选位置是否与展厅障碍碰撞 */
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

    /** 邻居面包屑轨迹延迟跟随（步进 3.5px 采样，滞后 9 步平滑尾随） */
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

      // 玩家踏入展区 3 (x >= 384) 或靠近老人时立即激活结伴跟随
      if (!this._neighborEngaged) {
        if (Math.abs(pdx) > Math.abs(pdy)) {
          n.dir = pdx < 0 ? 2 : 3;
        } else {
          n.dir = pdy < 0 ? 1 : 0;
        }
        n.moving = false;
        n.walkPhase = 0;

        if (p.x >= 384 || distToPlayer <= 56) {
          this._neighborEngaged = true;
          this._trail = [{ x: p.x, y: p.y, dir: p.dir }];
        }

        n.headPos.x = n.x;
        n.headPos.y = n.y - 32;
        return;
      }

      // 每移动 >= 3.5px 追加一枚面包屑节点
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

      const targetIdx = Math.max(0, this._trail.length - 1 - lagSteps);
      const target = this._trail[targetIdx];
      const dx = target.x - n.x;
      const dy = target.y - n.y;
      const distToTarget = Math.hypot(dx, dy);

      const hasLag = this._trail.length > lagSteps;
      const shouldMove = (hasLag || distToPlayer > 30) && distToTarget > 1.5 && distToPlayer >= 22;

      if (shouldMove) {
        const bounds = this.getBounds();
        const colliders = this.getColliders();
        const lerpT = 1 - Math.exp(-8.5 * dt);
        const stepX = dx * lerpT;
        const stepY = dy * lerpT;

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

      n.headPos.x = n.x;
      n.headPos.y = n.y - 32;
    }

    /** 触发指定 SFX 并驱动展区 4 示波器波形跃动 */
    _triggerAudioDemo(sfxId, displayLabel) {
      if (!this.engine) return;
      if (this.engine.audio && typeof this.engine.audio.unlock === "function") {
        this.engine.audio.unlock();
      }
      this._lastSfxLabel = displayLabel || ("播放 · " + sfxId);
      this.engine.events.emit("audio:sfx", { id: sfxId });
      this._spikeWaveform(sfxId);
    }

    /** 切换展区 4 毛毡钢琴 BGM 试听（再次点击同按钮平滑停止） */
    _toggleBgmPreview(bgmKey, displayLabel, waveKey) {
      if (!this.engine || !this.engine.audio) return;
      const audio = this.engine.audio;
      if (typeof audio.unlock === "function") {
        audio.unlock();
      }
      const cur =
        typeof audio.getCurrentBgmKey === "function"
          ? audio.getCurrentBgmKey()
          : null;
      if (cur === bgmKey) {
        if (typeof audio.previewBgm === "function") {
          audio.previewBgm(null);
        }
        this._lastSfxLabel = "已停止 BGM 试听 · SILENT";
      } else {
        if (typeof audio.previewBgm === "function") {
          audio.previewBgm(bgmKey);
        }
        this._lastSfxLabel = displayLabel || ("BGM · " + bgmKey);
        this._spikeWaveform(waveKey || "bgm_indoor");
      }
    }

    /** 按音效特征向 24 根示波器频谱柱注入能量 */
    _spikeWaveform(sfxId) {
      const key = String(sfxId || "").toLowerCase();
      const profile = WAVE_PROFILES[key] || null;
      this._audioFlash = profile ? 1.0 : 0.45;
      for (let i = 0; i < this._waveTargets.length; i++) {
        const base = profile
          ? profile[i] * (0.86 + Math.random() * 0.24)
          : 0.16 + Math.random() * 0.28;
        this._waveTargets[i] = Math.max(this._waveTargets[i], G.Math.clamp(base, 0.1, 1.0));
      }
    }

    // ==================== Pass 6：1440x810 幕后工坊专属简洁展览 HUD ====================

    /** 计算全部当前屏幕空间交互按钮布局（传入 ctx 时按当前语言动态测宽，绝不裁切） */
    _computeScreenButtons(ctx) {
      const W = G.CONFIG.SCREEN_W;
      const H = G.CONFIG.SCREEN_H;
      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const buttons = [];

      const measureBtnW = (text, minW, fontSize, padX) => {
        if (!ctx) return minW;
        ctx.save();
        ctx.font = "600 " + fontSize + "px " + G.UI.FONT_SANS;
        const measured = Math.ceil(ctx.measureText(text).width + (padX || 32));
        ctx.restore();
        return Math.max(minW, measured);
      };

      // 1. 顶部居中 4 展区进度指示节点（支持直接点击快速跳转，也支持 WASD 漫步）
      const navW = 360;
      const navX = Math.round((W - navW) / 2);
      const navY = 18;
      for (let i = 0; i < ZONES.length; i++) {
        buttons.push({
          id: "nav_zone_" + i,
          kind: "nav",
          zoneIdx: i,
          label: ZONES[i].code,
          rect: { x: navX + 20 + i * 86, y: navY + 8, w: 62, h: 32 },
          active: this._activeZone === i,
        });
      }

      // 2. 右上角全局按钮：[ 静音 M ] + [ ← 返回封面 ]
      const isMuted = Boolean(this.engine && this.engine.audio && this.engine.audio.isMuted);
      const backLabel = t("← 返回封面");
      const muteLabel = t(isMuted ? "已静音 M" : "静音 M");
      const backW = measureBtnW(backLabel, isEn ? 132 : 144, 15, 32);
      const muteW = measureBtnW(muteLabel, isEn ? 116 : 114, 15, 32);
      const backX = W - 24 - backW;
      const muteX = backX - 12 - muteW;

      buttons.push({
        id: "btn_mute",
        kind: "top",
        label: muteLabel,
        rect: { x: muteX, y: 18, w: muteW, h: 44 },
        active: isMuted,
      });
      buttons.push({
        id: "btn_back_cover",
        kind: "top",
        label: backLabel,
        rect: { x: backX, y: 18, w: backW, h: 44 },
        active: false,
        accent: true,
      });

      // 3. 底部居中：仅显示当前展区对应的实时控制按钮（按实测文本宽度排布，零杂乱零裁切）
      const specs = this._getZoneControlSpecs(this._activeZone);
      const gap = 10;
      const btnH = 44;
      const measuredSpecs = specs.map((sp) => {
        const displayLabel = t(sp.label);
        const prefix = sp.toggle ? (sp.active ? "● " : "○ ") : "";
        const baseMin = isEn ? sp.enW || sp.w : sp.w;
        const w = measureBtnW(prefix + displayLabel, baseMin, 14, 30);
        return {
          spec: sp,
          displayLabel: displayLabel,
          w: w,
        };
      });

      let totalW = 0;
      for (let i = 0; i < measuredSpecs.length; i++) {
        totalW += measuredSpecs[i].w;
      }
      totalW += Math.max(0, measuredSpecs.length - 1) * gap;

      let cx = Math.round((W - totalW) / 2);
      const by = H - 64;
      for (let i = 0; i < measuredSpecs.length; i++) {
        const item = measuredSpecs[i];
        const sp = item.spec;
        buttons.push({
          id: sp.id,
          kind: "zone",
          label: item.displayLabel,
          toggle: Boolean(sp.toggle),
          active: Boolean(sp.active),
          accent: Boolean(sp.accent),
          rect: { x: cx, y: by, w: item.w, h: btnH },
        });
        cx += item.w + gap;
      }

      return buttons;
    }

    /** 返回指定展区的底部按钮配置 */
    _getZoneControlSpecs(zoneIdx) {
      if (zoneIdx === 0) {
        return [
          { id: "z1_pass1", label: "Pass1 底图", w: 132, enW: 120, toggle: true, active: this.showPass1 },
          { id: "z1_ysort", label: "Y-Sort 排序线", w: 148, enW: 146, toggle: true, active: this.showYSortDebug },
          { id: "z1_particles", label: "像素粒子", w: 122, enW: 120, toggle: true, active: this.enableParticles },
          { id: "z1_lighting", label: "离屏光照", w: 122, enW: 116, toggle: true, active: this.enableLighting },
          { id: "z1_mask", label: "透视光罩", w: 122, enW: 132, toggle: true, active: this.debugLightMask },
          { id: "z1_glitch", label: "⚡ 触发 Glitch", w: 144, enW: 132, toggle: false, accent: true },
          { id: "z_lore", label: "📖 代码逻辑", w: 128, enW: 136, toggle: false },
        ];
      }
      if (zoneIdx === 1) {
        return [
          {
            id: "z2_scale",
            label: this.debugLinearScale
              ? "缩放模式: 线性模糊"
              : "缩放模式: 3×最近邻",
            w: 224,
            enW: 204,
            toggle: true,
            active: this.debugLinearScale,
          },
          { id: "z_lore", label: "📖 代码逻辑", w: 140, enW: 138, toggle: false, accent: true },
        ];
      }
      if (zoneIdx === 2) {
        return [
          { id: "z3_trail", label: "轨迹可视化", w: 148, enW: 132, toggle: true, active: this.showTrailDebug },
          { id: "z3_bubble", label: "演示气泡(通道A)", w: 184, enW: 186, toggle: false, accent: true },
          { id: "z_lore", label: "📖 代码逻辑", w: 140, enW: 138, toggle: false },
        ];
      }
      const activeBgm =
        this.engine &&
        this.engine.audio &&
        typeof this.engine.audio.getCurrentBgmKey === "function"
          ? this.engine.audio.getCurrentBgmKey()
          : null;
      return [
        { id: "z4_blackout", label: "断电下坠", w: 112, enW: 106, toggle: false },
        { id: "z4_step_echo", label: "回声脚步", w: 112, enW: 116, toggle: false },
        { id: "z4_knock", label: "敲玻璃", w: 98, enW: 92, toggle: false },
        { id: "z4_bird", label: "清晨鸟鸣", w: 112, enW: 116, toggle: false },
        { id: "z4_lock_turn", label: "机械开锁", w: 112, enW: 114, toggle: false },
        {
          id: "z4_bgm_indoor",
          label: "BGM·室内",
          w: 126,
          enW: 138,
          toggle: true,
          active: activeBgm === "act2_indoor",
        },
        {
          id: "z4_bgm_dawn",
          label: "BGM·晨光",
          w: 126,
          enW: 132,
          toggle: true,
          active: activeBgm === "ending_dawn",
        },
        { id: "z_lore", label: "📖 代码逻辑", w: 128, enW: 136, toggle: false, accent: true },
      ];
    }

    renderScreenUI(ctx, _time) {
      const C = G.CONFIG.UI_C;
      const W = G.CONFIG.SCREEN_W;
      const H = G.CONFIG.SCREEN_H;
      const t = (s) => (G.I18N ? G.I18N.t(s) : s);
      const isEn = Boolean(G.I18N && G.I18N.isEn());
      const zone = ZONES[this._activeZone] || ZONES[0];

      // 0. 若开启 Y-Sort 排序线，在屏幕高清层标注精确 y=NNN 坐标微签
      if (this.showYSortDebug && this.engine && this.engine.input) {
        ctx.save();
        ctx.font = "600 12px " + G.UI.FONT_SANS;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        for (let i = 0; i < this._ysortDebugEntries.length; i++) {
          const ent = this._ysortDebugEntries[i];
          const sp = this.engine.input.worldToScreen(ent.x, ent.y, this.engine.camera);
          const tagX = Math.round(sp.x + 14);
          const tagY = Math.round(sp.y - 10);
          ctx.fillStyle = "rgba(18, 12, 10, 0.86)";
          G.UI.roundRect(ctx, tagX, tagY, 54, 18, 3);
          ctx.fill();
          ctx.strokeStyle = C.amber;
          ctx.lineWidth = 1;
          G.UI.roundRect(ctx, tagX + 0.5, tagY + 0.5, 53, 17, 3);
          ctx.stroke();
          ctx.fillStyle = C.textBright;
          ctx.fillText(ent.label, tagX + 6, tagY + 9);
        }
        ctx.restore();
      }

      const buttons = this._computeScreenButtons(ctx);
      this._lastButtons = buttons;

      // 1. 左上角展区信息徽章（英文模式自适应字号，确保不与顶部居中导航重叠）
      const badgeW = isEn ? 504 : 484;
      G.UI.drawPanel(ctx, 24, 16, badgeW, 68, {
        bg: "rgba(18, 12, 10, 0.90)",
        border: C.line,
        radius: 4,
        accent: true,
      });

      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const brandLabel = t("✦ 幕后工坊");
      const zoneLabel = t("· 当前展区：" + zone.code + " " + zone.title);
      const maxHeaderW = badgeW - 36;
      let headerSize = isEn ? 15.5 : 17;
      ctx.font = "600 " + headerSize + "px " + G.UI.FONT_SERIF;
      while (
        headerSize > 12.5 &&
        ctx.measureText(brandLabel).width + 10 + ctx.measureText(zoneLabel).width > maxHeaderW
      ) {
        headerSize -= 0.5;
        ctx.font = "600 " + headerSize + "px " + G.UI.FONT_SERIF;
      }
      ctx.fillStyle = C.amber;
      ctx.fillText(brandLabel, 42, 37);

      const brandW = ctx.measureText(brandLabel).width;
      ctx.fillStyle = C.textBright;
      ctx.fillText(zoneLabel, 42 + brandW + 10, 37);

      const descText = t(zone.desc);
      let descSize = isEn ? 12 : 12.5;
      ctx.font = "400 " + descSize + "px " + G.UI.FONT_SANS;
      while (descSize > 10.5 && ctx.measureText(descText).width > maxHeaderW) {
        descSize -= 0.5;
        ctx.font = "400 " + descSize + "px " + G.UI.FONT_SANS;
      }
      ctx.fillStyle = C.muted;
      ctx.fillText(descText, 42, 64);
      ctx.restore();

      // 2. 顶部居中 4 展区进度条 (01 ─ 02 ─ 03 ─ 04)
      const navW = 360;
      const navX = Math.round((W - navW) / 2);
      const navY = 18;
      G.UI.drawPanel(ctx, navX, navY, navW, 48, {
        bg: "rgba(18, 12, 10, 0.86)",
        border: C.lineDim,
        radius: 4,
        accent: false,
      });

      // 连接横线
      ctx.save();
      ctx.strokeStyle = C.lineDim;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(navX + 52, navY + 24);
      ctx.lineTo(navX + navW - 52, navY + 24);
      ctx.stroke();
      ctx.restore();

      // 3. 绘制所有屏幕空间按钮
      for (let i = 0; i < buttons.length; i++) {
        const btn = buttons[i];
        const hover = this._hoverBtnId === btn.id;

        if (btn.kind === "nav") {
          ctx.save();
          const bg = btn.active
            ? "rgba(95, 57, 35, 0.96)"
            : hover
            ? "rgba(56, 36, 26, 0.90)"
            : "rgba(22, 16, 14, 0.94)";
          const border = btn.active ? C.amber : hover ? C.line : C.lineDim;
          ctx.fillStyle = bg;
          G.UI.roundRect(ctx, btn.rect.x, btn.rect.y, btn.rect.w, btn.rect.h, 16);
          ctx.fill();
          ctx.strokeStyle = border;
          ctx.lineWidth = btn.active ? 1.6 : 1;
          G.UI.roundRect(
            ctx,
            btn.rect.x + 0.5,
            btn.rect.y + 0.5,
            btn.rect.w - 1,
            btn.rect.h - 1,
            16
          );
          ctx.stroke();

          ctx.font = (btn.active ? "600 " : "500 ") + "14px " + G.UI.FONT_SANS;
          ctx.fillStyle = btn.active ? C.textBright : hover ? C.text : C.muted;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(
            btn.label,
            btn.rect.x + btn.rect.w / 2,
            btn.rect.y + btn.rect.h / 2 + 1
          );
          ctx.restore();
          continue;
        }

        // 展区开关与右上角按钮
        const prefix = btn.toggle ? (btn.active ? "● " : "○ ") : "";
        G.UI.drawButton(ctx, btn.rect, prefix + btn.label, {
          hover: hover,
          active: btn.active,
          accent: btn.accent,
          fontSize: btn.kind === "top" ? 15 : 14,
          fontFamily: G.UI.FONT_SANS,
          radius: 4,
        });
      }

      // 4. 展区 4 额外显示当前示波器试听状态微签；展区 2 显示实时切片坐标微签
      ctx.save();
      ctx.font = "400 12.5px " + G.UI.FONT_SANS;
      ctx.textBaseline = "middle";
      if (this._activeZone === 1) {
        const frame = this.player.moving ? Math.floor(this.player.walkPhase) % 4 : 0;
        const dirNames = ["下(0)", "上(1)", "左(2)", "右(3)"];
        const info =
          "实时切片：dir=" +
          dirNames[this.player.dir || 0] +
          " · frame=" +
          frame +
          " · drawImage(sheet, " +
          frame * 20 +
          ", " +
          (this.player.dir || 0) * 32 +
          ", 20, 32)";
        ctx.fillStyle = C.tealBright;
        ctx.textAlign = "center";
        ctx.fillText(t(info), W / 2, H - 80);
      } else if (this._activeZone === 3) {
        ctx.fillStyle = C.tealBright;
        ctx.textAlign = "center";
        ctx.fillText(t("示波器状态：" + this._lastSfxLabel), W / 2, H - 80);
      } else if (this._activeZone === 2) {
        const info = this._neighborEngaged
          ? "面包屑队列：" + this._trail.length + " / 48 节点 · 滞后步数 k=9 · 实时尾随中"
          : "向右走近老人即可激活面包屑延迟跟随";
        ctx.fillStyle = C.tealBright;
        ctx.textAlign = "center";
        ctx.fillText(t(info), W / 2, H - 80);
      }

      // 5. 左下角极简漫步提示
      ctx.font = "400 12px " + G.UI.FONT_SANS;
      ctx.fillStyle = C.dim;
      ctx.textAlign = "left";
      ctx.fillText(t("WASD 漫步四展区 · 点击展台查看代码逻辑 · ESC 返回或关闭侧栏"), 26, H - 14);
      ctx.restore();
    }

    // ==================== 屏幕空间按钮输入与世界输入协调 ====================

    onPointerMove(sx, sy, e) {
      const buttons = this._lastButtons.length > 0 ? this._lastButtons : this._computeScreenButtons();
      let hitId = null;
      for (let i = 0; i < buttons.length; i++) {
        if (G.UI.hitRect(buttons[i].rect, sx, sy)) {
          hitId = buttons[i].id;
          break;
        }
      }
      this._hoverBtnId = hitId;

      if (hitId) {
        // 光标位于展厅 HUD 按钮上时抑制世界热点悬停框，避免重叠
        this.hoveredHotspot = null;
        this.hoveredDoor = null;
        return;
      }

      super.onPointerMove(sx, sy, e);
    }

    /** 优先拦截屏幕空间展厅按钮点击（返回 true 表示已消费，不穿透至世界场景） */
    onPointerDownScreen(sx, sy) {
      const buttons = this._lastButtons.length > 0 ? this._lastButtons : this._computeScreenButtons();
      for (let i = 0; i < buttons.length; i++) {
        const btn = buttons[i];
        if (!G.UI.hitRect(btn.rect, sx, sy)) continue;
        this._handleButtonClick(btn);
        return true;
      }
      return false;
    }

    /** 响应展厅控制栏按钮 */
    _handleButtonClick(btn) {
      if (!btn || !this.engine) return;
      const events = this.engine.events;

      // 顶部 4 展区快切
      if (btn.kind === "nav") {
        const z = ZONES[btn.zoneIdx];
        if (z) {
          events.emit("audio:sfx", { id: "ui" });
          this.player.setPosition(z.warpPos.x, z.warpPos.y, z.warpPos.dir);
          this._syncActiveZone();
        }
        return;
      }

      switch (btn.id) {
        case "btn_mute":
          if (this.engine.audio && typeof this.engine.audio.toggleMute === "function") {
            this.engine.audio.toggleMute();
          }
          break;

        case "btn_back_cover":
          this._exitToCover();
          break;

        // 展区 1 渲染与光照开关
        case "z1_pass1":
          this.showPass1 = !this.showPass1;
          events.emit("audio:sfx", { id: "ui" });
          break;

        case "z1_ysort":
          this.showYSortDebug = !this.showYSortDebug;
          events.emit("audio:sfx", { id: "ui" });
          break;

        case "z1_particles":
          this.enableParticles = !this.enableParticles;
          events.emit("audio:sfx", { id: "ui" });
          break;

        case "z1_lighting":
          this.enableLighting = !this.enableLighting;
          if (!this.enableLighting) {
            this.debugLightMask = false;
          }
          events.emit("audio:sfx", { id: "ui" });
          break;

        case "z1_mask":
          this.debugLightMask = !this.debugLightMask;
          if (this.debugLightMask) {
            this.enableLighting = true;
          }
          events.emit("audio:sfx", { id: "ui" });
          break;

        case "z1_glitch":
          events.emit("fx:glitch", { intensity: 1.0, duration: 0.85 });
          events.emit("audio:sfx", { id: "blackout" });
          break;

        // 展区 2 精灵缩放对比
        case "z2_scale":
          this.debugLinearScale = !this.debugLinearScale;
          events.emit("audio:sfx", { id: "ui" });
          break;

        // 展区 3 面包屑与气泡
        case "z3_trail":
          this.showTrailDebug = !this.showTrailDebug;
          events.emit("audio:sfx", { id: "ui" });
          break;

        case "z3_bubble":
          events.emit("audio:sfx", { id: "ui" });
          if (this._neighbor) {
            const text = DEMO_BUBBLES[this._demoBubbleIdx % DEMO_BUBBLES.length];
            this._demoBubbleIdx += 1;
            events.emit("thought:show", {
              text: text,
              worldPos: this._neighbor.headPos,
              duration: 4.5,
            });
          }
          break;

        // 展区 4 拟音试听
        case "z4_blackout":
          this._triggerAudioDemo("blackout", "断电下坠 · blackout (Sawtooth 锯齿滑降 + 低通)");
          break;
        case "z4_step_echo":
          this._triggerAudioDemo("step_echo", "回声脚步 · step_echo (混凝土敲击 + 两级衰减回声)");
          break;
        case "z4_knock":
          this._triggerAudioDemo("knock", "敲玻璃 · knock (高 Q 带通双连击)");
          break;
        case "z4_bird":
          this._triggerAudioDemo("bird", "清晨鸟鸣 · bird (2200~3400Hz 正弦指数弯音)");
          break;
        case "z4_lock_turn":
          this._triggerAudioDemo("lock_turn", "机械开锁 · lock_turn (金属棘轮脉冲组合)");
          break;
        case "z4_bgm_indoor":
          this._toggleBgmPreview(
            "act2_indoor",
            "BGM·室内 · act2_indoor (Am/Fmaj7/Dm9/Em7 极简毛毡钢琴 + 0.38s 房混)",
            "bgm_indoor"
          );
          break;
        case "z4_bgm_dawn":
          this._toggleBgmPreview(
            "ending_dawn",
            "BGM·晨光 · ending_dawn (Cmaj9/Fmaj7/Am7/G6 暖调毛毡钢琴 + 晨曦泛音)",
            "bgm_dawn"
          );
          break;

        // 通用打开当前展区代码逻辑侧栏
        case "z_lore": {
          const z = ZONES[this._activeZone] || ZONES[0];
          events.emit("audio:sfx", { id: "ui" });
          events.emit("monologue:open", { loreId: z.loreId });
          break;
        }

        default:
          break;
      }
    }

    onKeyDown(code) {
      if (code === "Escape") {
        this._exitToCover();
      }
    }
  }

  G.SceneDevLab = SceneDevLab;
})(window.G = window.G || {});
