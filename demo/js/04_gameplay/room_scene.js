/* ============================================================
   04_gameplay/room_scene.js
   房间场景模板基类（Template Method Pattern）
   负责：静态底图懒烘焙、Y-Sort 排序绘制、玩家更新、门切换、
   热点悬停检测、近距离判定、Tab 脉冲高亮
   ============================================================ */
(function (G) {
  "use strict";

  /** 计算点到矩形的最近欧氏距离（点在矩形内返回 0） */
  function distPointToRect(px, py, rect) {
    const cx = G.Math.clamp(px, rect.x, rect.x + rect.w);
    const cy = G.Math.clamp(py, rect.y, rect.y + rect.h);
    return G.Math.dist(px, py, cx, cy);
  }

  class RoomScene {
    /**
     * @param {G.Engine} engine
     * @param {string} id 场景唯一 ID（如 "bedroom"）
     * @param {string} titleCn 中文房间名
     * @param {string} titleEn 英文房间名
     * @param {number} [worldW=400] 房间世界宽
     * @param {number} [worldH=220] 房间世界高
     */
    constructor(engine, id, titleCn, titleEn, worldW, worldH) {
      this.engine = engine || null;
      this.id = id || "room";
      this.titleCn = titleCn || "";
      this.titleEn = titleEn || "";
      this.worldW = worldW || 400;
      this.worldH = worldH || 220;

      // 角色实例（脚底世界坐标）
      this.player = new G.Player(this.worldW * 0.5, this.worldH * 0.65);

      // Pass 1 静态底图离屏缓存（按需懒烘焙）
      this.staticBgCanvas = null;
      this._staticBgCtx = null;
      this._bgDirty = true;

      // 悬停与门切换防抖
      this.hoveredHotspot = null;
      this.hoveredDoor = null;
      this._doorCooldown = 0;

      // RenderPipeline 渲染开关
      this.showHud = true;
      this.enableParticles = true;
      this.enableLighting = true;
      this.enableVignette = true;
    }

    // ==================== 子类可覆写虚函数 / 声明式配置 ====================

    /** 返回默认出生点 */
    getDefaultSpawn() {
      return { x: Math.round(this.worldW * 0.5), y: Math.round(this.worldH * 0.68), dir: 0 };
    }

    /** 返回房间地板可行走矩形 { x, y, w, h } */
    getBounds() {
      return {
        x: 16,
        y: 64,
        w: this.worldW - 32,
        h: this.worldH - 80,
      };
    }

    /** 返回家具碰撞体数组 [{ x, y, w, h }] */
    getColliders() {
      return [];
    }

    /**
     * 返回门切换区域数组
     * 每项：{ id, label, rect:{x,y,w,h}, targetRoom, spawnPos?, transitionText?, lockedCheck?, walkTrigger? }
     */
    getDoors() {
      return [];
    }

    /**
     * 返回可交互热点数组
     * 每项：{ id, label, rect:{x,y,w,h}, anchor?, loreId?, interactDist?, ignoreRange?, important?, onInteract? }
     */
    getHotspots() {
      return [];
    }

    /** 返回当前房间环境暗罩色 */
    getAmbientColor(state) {
      if (!state || state.power) {
        return "rgba(24, 14, 8, 0.08)";
      }
      if (state.day >= 2) {
        return "rgba(20, 32, 48, 0.52)";
      }
      return "rgba(10, 18, 28, 0.84)";
    }

    /**
     * 返回当前房间光源列表（默认自动附带角色手电锥形光与黑暗中微弱护眼轮廓光）
     * 子类覆写时建议先调用 `const lights = super.getLights(state, time);`
     */
    getLights(state) {
      const lights = [];
      if (!state) return lights;

      const center = this.player.getCenter();
      if (state.equipped === "flashlight") {
        lights.push({
          type: "cone",
          x: center.x,
          y: center.y,
          angle: this.player.aimAngle,
          length: 168,
          spread: 112,
          intensity: 0.96,
          glowAlpha: 0.16,
          bloom: true,
          bloomAlpha: 0.45,
        });
      } else if (!state.power) {
        // 无手电时的微弱眼部暗适应光圈，保证主角轮廓始终可见
        lights.push({
          type: "point",
          x: center.x,
          y: center.y,
          radius: state.day >= 2 ? 54 : 38,
          intensity: state.day >= 2 ? 0.45 : 0.36,
          tint: "cool",
          glowAlpha: 0.05,
        });
      }
      return lights;
    }

    /** 子类覆写：一次性绘制静态房间底图到 staticBgCanvas */
    buildStaticBg(_ctx) {}

    /** 子类覆写：向 Y-Sort 队列 yList 推送 { y, draw(ctx, camera) } */
    drawDynamicProps(_ctx, _time, _yList) {}

    /** 子类覆写：每帧房间专属逻辑（如环境粒子发射） */
    onSceneUpdate(_dt, _time) {}

    /** 子类覆写：世界坐标点击拦截（如场景内直接拖拽窗帘），返回 true 表示已消费 */
    onPointerDownWorld(_wx, _wy, _e) {
      return false;
    }

    /** 子类覆写：世界坐标指针移动 */
    onPointerMoveWorld(_wx, _wy, _e) {
      return false;
    }

    /** 子类覆写：世界坐标指针松开 */
    onPointerUpWorld(_wx, _wy, _wasDrag, _e) {
      return false;
    }

    // ==================== 静态底图懒烘焙 ====================

    /** 标记静态底图失效（例如通电切断电、窗帘状态改变时调用） */
    invalidateBg() {
      this._bgDirty = true;
    }

    /** 确保静态底图已烘焙 */
    _ensureStaticBg() {
      if (!this._bgDirty && this.staticBgCanvas) return;
      if (
        !this.staticBgCanvas ||
        this.staticBgCanvas.width !== this.worldW ||
        this.staticBgCanvas.height !== this.worldH
      ) {
        const buf = G.Pixel.makeCanvas(this.worldW, this.worldH);
        this.staticBgCanvas = buf.canvas;
        this._staticBgCtx = buf.ctx;
      } else {
        this._staticBgCtx.clearRect(0, 0, this.worldW, this.worldH);
      }
      this.buildStaticBg(this._staticBgCtx);
      this._bgDirty = false;
    }

    // ==================== 场景生命周期 ====================

    onEnter(spawnPos, engine) {
      if (engine) this.engine = engine;
      const spawn = spawnPos || this.getDefaultSpawn();
      this.player.setPosition(spawn.x, spawn.y, spawn.dir);

      if (this.engine && this.engine.camera) {
        this.engine.camera.setRoomSize(this.worldW, this.worldH);
        this.engine.camera.follow(this.player.x, this.player.y - 12, 0, true);
      }
      if (this.engine && this.engine.input) {
        this.engine.input.syncWorldMouse();
      }

      this.hoveredHotspot = null;
      this.hoveredDoor = null;
      this._doorCooldown = 0.35;
      this.invalidateBg();
      this._ensureStaticBg();
    }

    onExit() {
      this.hoveredHotspot = null;
      this.hoveredDoor = null;
    }

    update(dt, time) {
      if (!this.engine) return;

      if (this._doorCooldown > 0) {
        this._doorCooldown = Math.max(0, this._doorCooldown - dt);
      }

      // 1. 更新玩家移动与碰撞
      const moved = this.player.update(
        dt,
        this.engine.input,
        this.getBounds(),
        this.getColliders(),
        this.engine.state,
        this.engine.events
      );

      // 2. 联动饥饿系统（第二幕极温和消耗）
      if (moved > 0 && this.engine.hunger && typeof this.engine.hunger.onPlayerMove === "function") {
        this.engine.hunger.onPlayerMove(moved, dt, this.engine.state);
      }

      // 3. 更新镜头跟随，并立即同步世界鼠标坐标，确保本帧悬停判定与渲染镜头一致
      if (this.engine.camera) {
        this.engine.camera.follow(this.player.x, this.player.y - 12, dt, false);
      }
      if (this.engine.input) {
        this.engine.input.syncWorldMouse();
      }

      // 4. 走入式门切换检测
      if (this._doorCooldown <= 0 && moved > 0) {
        const doors = this.getDoors();
        for (let i = 0; i < doors.length; i++) {
          const door = doors[i];
          if (door.walkTrigger === false) continue;
          if (G.Math.rectContains(door.rect, this.player.x, this.player.y - 2)) {
            this._tryUseDoor(door);
            break;
          }
        }
      }

      // 5. 更新鼠标悬停热点/门检测
      this._updateHover();

      // 6. 子类每帧逻辑
      this.onSceneUpdate(dt, time);
    }

    // ==================== Pass 1 & Pass 2 渲染 ====================

    renderStaticBg(wctx, camera) {
      this._ensureStaticBg();
      if (!this.staticBgCanvas) return;
      const ox = camera ? -camera.ix : 0;
      const oy = camera ? -camera.iy : 0;
      wctx.drawImage(this.staticBgCanvas, ox, oy);
    }

    renderDynamic(wctx, camera, time) {
      const camX = camera ? camera.ix : 0;
      const camY = camera ? camera.iy : 0;

      // 1. 收集动态物体并按脚底 Y 升序排序
      const yList = [];
      this.drawDynamicProps(wctx, time, yList);

      yList.push({
        y: this.player.y,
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
      for (let i = 0; i < yList.length; i++) {
        yList[i].draw(wctx, camera);
      }

      // 2. 绘制悬停微高光与 Tab 脉冲高亮
      this._renderHotspotHighlights(wctx, camX, camY, time);
    }

    /** 绘制热点悬停框与 Tab 键全场景脉冲高亮 */
    _renderHotspotHighlights(wctx, camX, camY, time) {
      if (!this.engine) return;
      const tabActive = this.engine.input && this.engine.input.tabHighlight;
      const state = this.engine.state;
      const pulse = 0.55 + 0.45 * Math.sin(time * 5.2);

      const drawBox = (rect, color, alpha, cornerOnly) => {
        const x = Math.round(rect.x - camX);
        const y = Math.round(rect.y - camY);
        const w = Math.round(rect.w);
        const h = Math.round(rect.h);

        wctx.save();
        wctx.globalAlpha = alpha;
        wctx.fillStyle = color;
        if (cornerOnly) {
          const c = Math.min(4, Math.floor(Math.min(w, h) / 3));
          // 四角 1px 像素 L 标
          wctx.fillRect(x, y, c, 1);
          wctx.fillRect(x, y, 1, c);
          wctx.fillRect(x + w - c, y, c, 1);
          wctx.fillRect(x + w - 1, y, 1, c);
          wctx.fillRect(x, y + h - 1, c, 1);
          wctx.fillRect(x, y + h - c, 1, c);
          wctx.fillRect(x + w - c, y + h - 1, c, 1);
          wctx.fillRect(x + w - 1, y + h - c, 1, c);
        } else {
          wctx.fillRect(x, y, w, 1);
          wctx.fillRect(x, y + h - 1, w, 1);
          wctx.fillRect(x, y, 1, h);
          wctx.fillRect(x + w - 1, y, 1, h);
        }
        wctx.restore();
      };

      // Tab 键高亮：未读观察物件与核心解谜点呈暖金脉冲，已读物件呈低饱和青色提示
      if (tabActive) {
        const hotspots = this.getHotspots();
        for (let i = 0; i < hotspots.length; i++) {
          const hs = hotspots[i];
          if (!hs || !hs.rect) continue;
          const isRead = hs.loreId && state && state.isLoreRead(hs.loreId) && !hs.important;
          const color = isRead ? G.CONFIG.PAL.teal5 : G.CONFIG.PAL.amber0;
          const alpha = isRead ? 0.32 + 0.15 * pulse : 0.55 + 0.35 * pulse;
          drawBox(hs.rect, color, alpha, false);
        }

        const doors = this.getDoors();
        for (let i = 0; i < doors.length; i++) {
          const d = doors[i];
          if (!d || !d.rect) continue;
          drawBox(d.rect, G.CONFIG.PAL.cream0, 0.5 + 0.3 * pulse, true);
        }
      }

      // 鼠标悬停高亮
      if (this.hoveredHotspot && this.hoveredHotspot.rect) {
        const inRange = this.isInRange(this.hoveredHotspot);
        const col = inRange ? G.CONFIG.PAL.cream1 : G.CONFIG.PAL.tan0;
        drawBox(this.hoveredHotspot.rect, col, inRange ? 0.85 : 0.45, true);
      } else if (this.hoveredDoor && this.hoveredDoor.rect) {
        drawBox(this.hoveredDoor.rect, G.CONFIG.PAL.amber0, 0.8, true);
      }
    }

    // ==================== 交互与距离判定 ====================

    /** 判断玩家是否处于热点/门的交互范围内 */
    isInRange(target) {
      if (!target) return false;
      if (target.ignoreRange) return true;
      const limit =
        typeof target.interactDist === "number"
          ? target.interactDist
          : G.CONFIG.INTERACT_DIST;
      const px = this.player.x;
      const py = this.player.y - 8;

      if (target.anchor) {
        return G.Math.dist(px, py, target.anchor.x, target.anchor.y) <= limit;
      }
      if (target.rect) {
        return distPointToRect(px, py, target.rect) <= limit;
      }
      return true;
    }

    /** 刷新当前鼠标悬停的热点或门 */
    _updateHover() {
      if (!this.engine || !this.engine.input) return;
      const wx = this.engine.input.mouseWorld.x;
      const wy = this.engine.input.mouseWorld.y;

      this.hoveredHotspot = null;
      this.hoveredDoor = null;

      const hotspots = this.getHotspots();
      for (let i = hotspots.length - 1; i >= 0; i--) {
        const hs = hotspots[i];
        if (hs && hs.rect && G.Math.rectContains(hs.rect, wx, wy)) {
          this.hoveredHotspot = hs;
          return;
        }
      }

      const doors = this.getDoors();
      for (let i = doors.length - 1; i >= 0; i--) {
        const d = doors[i];
        if (d && d.rect && G.Math.rectContains(d.rect, wx, wy)) {
          this.hoveredDoor = d;
          return;
        }
      }
    }

    /** 尝试通过一扇门切换房间 */
    _tryUseDoor(door) {
      if (!door || !this.engine) return;
      if (typeof door.lockedCheck === "function") {
        const reason = door.lockedCheck(this.engine.state, this.engine);
        if (reason) {
          this._doorCooldown = 0.6;
          if (typeof reason === "string") {
            this.engine.events.emit("thought:show", { text: reason });
          }
          this.engine.events.emit("audio:sfx", { id: "click" });
          return;
        }
      }

      if (door.targetRoom && this.engine.getScene(door.targetRoom)) {
        this._doorCooldown = 0.8;
        this.engine.events.emit("audio:sfx", { id: "door" });
        const switchOpts = {
          spawnPos: door.spawnPos || null,
          transitionText: door.transitionText || null,
        };
        if (typeof door.fadeOutDuration === "number") {
          switchOpts.fadeOutDuration = door.fadeOutDuration;
        }
        if (typeof door.fadeInDuration === "number") {
          switchOpts.fadeInDuration = door.fadeInDuration;
        }
        this.engine.switchScene(door.targetRoom, switchOpts);
      } else {
        this._doorCooldown = 0.6;
        this.engine.events.emit("thought:show", {
          text: "门外的空间还在整理中，稍后再去看看。",
        });
      }
    }

    // ==================== 指针输入分发 ====================

    onPointerDown(sx, sy, e) {
      if (!this.engine || !this.engine.input) return;
      const world = this.engine.input.screenToWorld(sx, sy, this.engine.camera);
      const wx = world.x;
      const wy = world.y;

      // 优先交由场景内直接拖拽（如窗帘）
      if (this.onPointerDownWorld(wx, wy, e)) {
        return;
      }

      // 热点点击判定
      const hotspots = this.getHotspots();
      for (let i = hotspots.length - 1; i >= 0; i--) {
        const hs = hotspots[i];
        if (!hs || !hs.rect) continue;
        if (G.Math.rectContains(hs.rect, wx, wy)) {
          if (!this.isInRange(hs)) {
            this.engine.events.emit("thought:show", {
              text: "离得有点远，先走近一点。",
              duration: 1.8,
            });
            return;
          }
          if (typeof hs.onInteract === "function") {
            hs.onInteract(this, this.engine);
          } else if (hs.loreId) {
            this.engine.events.emit("monologue:open", { loreId: hs.loreId });
          }
          return;
        }
      }

      // 门点击判定
      const doors = this.getDoors();
      for (let i = doors.length - 1; i >= 0; i--) {
        const door = doors[i];
        if (!door || !door.rect) continue;
        if (G.Math.rectContains(door.rect, wx, wy)) {
          if (!this.isInRange(door)) {
            this.engine.events.emit("thought:show", {
              text: "先走到门边再试试。",
              duration: 1.8,
            });
            return;
          }
          this._tryUseDoor(door);
          return;
        }
      }
    }

    onPointerMove(sx, sy, e) {
      if (!this.engine || !this.engine.input) return;
      const world = this.engine.input.screenToWorld(sx, sy, this.engine.camera);
      this.onPointerMoveWorld(world.x, world.y, e);
      this._updateHover();
    }

    onPointerUp(sx, sy, e, wasDrag) {
      if (!this.engine || !this.engine.input) return;
      const world = this.engine.input.screenToWorld(sx, sy, this.engine.camera);
      this.onPointerUpWorld(world.x, world.y, wasDrag, e);
    }
  }

  G.RoomScene = RoomScene;
})(window.G = window.G || {});
