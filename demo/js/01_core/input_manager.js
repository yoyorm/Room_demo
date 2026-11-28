/* ============================================================
   01_core/input_manager.js
   统一键鼠输入管理、三坐标空间换算、Tab 观察高亮与拖拽判定
   ============================================================ */
(function (G) {
  "use strict";

  const DRAG_THRESHOLD_SQ = 36; // 6px 屏幕位移即判定为拖拽

  class InputManager {
    /**
     * @param {G.Camera} [camera]
     */
    constructor(camera) {
      this.camera = camera || null;
      this.canvas = null;

      // 键盘状态集合（存放 e.code，如 KeyW, ArrowUp, Tab）
      this.keys = new Set();
      this.tabHighlight = false;

      // 指针状态（Screen: 1440x810, World: 房间世界坐标）
      this.mouseScreen = { x: G.CONFIG.SCREEN_W / 2, y: G.CONFIG.SCREEN_H / 2 };
      this.mouseWorld = { x: G.CONFIG.WORLD_W / 2, y: G.CONFIG.WORLD_H / 2 };
      this.isDown = false;
      this.downScreen = { x: 0, y: 0 };
      this.isDragging = false;

      // 外部事件回调钩子（由 Engine 注册）
      this.onPointerDown = null;
      this.onPointerMove = null;
      this.onPointerUp = null;
      this.onKeyDown = null;
      this.onKeyUp = null;

      // 绑定后的事件监听引用，便于 detach
      this._bound = null;
    }

    /** 关联镜头用于自动换算 mouseWorld */
    setCamera(camera) {
      this.camera = camera;
    }

    /** 挂载到主 Canvas */
    attach(canvas) {
      if (this.canvas === canvas) return;
      this.detach();
      this.canvas = canvas;

      const onKeyDown = (e) => {
        if (e.code === "Tab") {
          e.preventDefault();
          this.tabHighlight = true;
        }
        if (
          e.code === "Space" ||
          e.code === "ArrowUp" ||
          e.code === "ArrowDown" ||
          e.code === "ArrowLeft" ||
          e.code === "ArrowRight"
        ) {
          e.preventDefault();
        }

        const isRepeat = this.keys.has(e.code);
        this.keys.add(e.code);

        if (typeof this.onKeyDown === "function") {
          this.onKeyDown(e.code, e, isRepeat);
        }
      };

      const onKeyUp = (e) => {
        this.keys.delete(e.code);
        if (e.code === "Tab") {
          this.tabHighlight = false;
        }
        if (typeof this.onKeyUp === "function") {
          this.onKeyUp(e.code, e);
        }
      };

      const onBlur = () => {
        this.keys.clear();
        this.tabHighlight = false;
        if (this.isDown) {
          this.isDown = false;
          this.isDragging = false;
          if (typeof this.onPointerUp === "function") {
            this.onPointerUp(this.mouseScreen.x, this.mouseScreen.y, null);
          }
        }
      };

      const onPointerDown = (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (this.canvas && typeof this.canvas.focus === "function") {
          this.canvas.focus();
        }
        const pt = this.windowToScreen(e.clientX, e.clientY);
        this._updateMouseCoords(pt.x, pt.y);
        this.isDown = true;
        this.isDragging = false;
        this.downScreen.x = pt.x;
        this.downScreen.y = pt.y;

        if (typeof this.onPointerDown === "function") {
          this.onPointerDown(pt.x, pt.y, e);
        }
      };

      const onPointerMove = (e) => {
        const pt = this.windowToScreen(e.clientX, e.clientY);
        this._updateMouseCoords(pt.x, pt.y);

        if (this.isDown && !this.isDragging) {
          const dx = pt.x - this.downScreen.x;
          const dy = pt.y - this.downScreen.y;
          if (dx * dx + dy * dy >= DRAG_THRESHOLD_SQ) {
            this.isDragging = true;
          }
        }

        if (typeof this.onPointerMove === "function") {
          this.onPointerMove(pt.x, pt.y, e);
        }
      };

      const onPointerUp = (e) => {
        if (!this.isDown) return;
        const pt = this.windowToScreen(e.clientX, e.clientY);
        this._updateMouseCoords(pt.x, pt.y);
        const wasDragging = this.isDragging;
        this.isDown = false;
        this.isDragging = false;

        if (typeof this.onPointerUp === "function") {
          this.onPointerUp(pt.x, pt.y, e, wasDragging);
        }
      };

      this._bound = {
        onKeyDown,
        onKeyUp,
        onBlur,
        onPointerDown,
        onPointerMove,
        onPointerUp,
      };

      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("blur", onBlur);
      canvas.addEventListener("pointerdown", onPointerDown);
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    }

    /** 卸载事件监听 */
    detach() {
      if (!this._bound || !this.canvas) return;
      window.removeEventListener("keydown", this._bound.onKeyDown);
      window.removeEventListener("keyup", this._bound.onKeyUp);
      window.removeEventListener("blur", this._bound.onBlur);
      this.canvas.removeEventListener("pointerdown", this._bound.onPointerDown);
      window.removeEventListener("pointermove", this._bound.onPointerMove);
      window.removeEventListener("pointerup", this._bound.onPointerUp);
      this._bound = null;
      this.canvas = null;
    }

    /** 更新鼠标 Screen 与 World 坐标 */
    _updateMouseCoords(sx, sy) {
      this.mouseScreen.x = sx;
      this.mouseScreen.y = sy;
      const w = this.screenToWorld(sx, sy, this.camera);
      this.mouseWorld.x = w.x;
      this.mouseWorld.y = w.y;
    }

    /** 每帧镜头移动后同步一次 mouseWorld */
    syncWorldMouse() {
      const w = this.screenToWorld(this.mouseScreen.x, this.mouseScreen.y, this.camera);
      this.mouseWorld.x = w.x;
      this.mouseWorld.y = w.y;
    }

    /** 浏览器窗口坐标 -> 1440x810 屏幕画布坐标（精确扣除边框、内边距与 object-fit 黑边） */
    windowToScreen(clientX, clientY) {
      if (!this.canvas) return { x: 0, y: 0 };
      const rect = this.canvas.getBoundingClientRect();
      let left = rect.left;
      let top = rect.top;
      let width = rect.width || 1;
      let height = rect.height || 1;

      if (
        typeof window !== "undefined" &&
        typeof window.getComputedStyle === "function"
      ) {
        const cs = window.getComputedStyle(this.canvas);
        const padL =
          (parseFloat(cs.borderLeftWidth) || 0) +
          (parseFloat(cs.paddingLeft) || 0);
        const padR =
          (parseFloat(cs.borderRightWidth) || 0) +
          (parseFloat(cs.paddingRight) || 0);
        const padT =
          (parseFloat(cs.borderTopWidth) || 0) +
          (parseFloat(cs.paddingTop) || 0);
        const padB =
          (parseFloat(cs.borderBottomWidth) || 0) +
          (parseFloat(cs.paddingBottom) || 0);
        left += padL;
        top += padT;
        width = Math.max(1, width - padL - padR);
        height = Math.max(1, height - padT - padB);

        if (cs.objectFit === "contain") {
          const canvasAspect = G.CONFIG.SCREEN_W / G.CONFIG.SCREEN_H;
          const boxAspect = width / height;
          if (Math.abs(boxAspect - canvasAspect) > 0.001) {
            if (boxAspect > canvasAspect) {
              const drawnW = height * canvasAspect;
              left += (width - drawnW) * 0.5;
              width = drawnW;
            } else {
              const drawnH = width / canvasAspect;
              top += (height - drawnH) * 0.5;
              height = drawnH;
            }
          }
        }
      }

      const scaleX = G.CONFIG.SCREEN_W / width;
      const scaleY = G.CONFIG.SCREEN_H / height;
      return {
        x: (clientX - left) * scaleX,
        y: (clientY - top) * scaleY,
      };
    }

    /** 1440x810 屏幕坐标 -> 房间世界坐标（含 Camera 偏移） */
    screenToWorld(sx, sy, camera) {
      const cam = camera || this.camera;
      const vx = sx / G.CONFIG.SCALE;
      const vy = sy / G.CONFIG.SCALE;
      return {
        x: vx + (cam ? cam.ix : 0),
        y: vy + (cam ? cam.iy : 0),
      };
    }

    /** 房间世界坐标 -> 1440x810 屏幕坐标 */
    worldToScreen(wx, wy, camera) {
      const cam = camera || this.camera;
      const vx = wx - (cam ? cam.ix : 0);
      const vy = wy - (cam ? cam.iy : 0);
      return {
        x: vx * G.CONFIG.SCALE,
        y: vy * G.CONFIG.SCALE,
      };
    }

    /** 判断某按键是否处于按下状态 */
    isKeyDown(code) {
      return this.keys.has(code);
    }

    /** 读取 WASD / 方向键归一化移动向量 */
    getMoveVector() {
      let dx = 0;
      let dy = 0;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) dy -= 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) dy += 1;
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) dx -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) dx += 1;

      if (dx !== 0 && dy !== 0) {
        const inv = 1 / Math.SQRT2;
        dx *= inv;
        dy *= inv;
      }
      return { x: dx, y: dy };
    }
  }

  G.InputManager = InputManager;
})(window.G = window.G || {});
