/* ============================================================
   main.js
   《房间 · THE ROOM》游戏装配入口
   - 实例化 G.Engine 与各层子系统（Hunger / Thought / Monologue / HUD / Overlays）
   - 注册所有场景并解析 URL 调试参数（如 ?room=bedroom&act=2&flashlight=1）
   - 启动主循环
   ============================================================ */
(function (G) {
  "use strict";

  function getRequestedRoom() {
    if (typeof window === "undefined" || !window.location) return null;
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get("room");
    } catch (_err) {
      return null;
    }
  }

  function bootstrap() {
    const canvas = document.getElementById("game");
    if (!canvas) {
      throw new Error("main.js: 找不到主画布 #game");
    }

    // 1. 创建并初始化核心引擎（含 SpriteCache 预烘焙、ParticleSystem、RenderPipeline、InputManager）
    const engine = new G.Engine(canvas);
    engine.init();

    // 2. 装配音频、上层玩法与高清 UI 子系统
    engine.audio = new G.AudioEngine(engine);
    engine.hunger = new G.HungerSystem(engine);
    engine.thought = new G.ThoughtSystem(engine.events);
    engine.monologue = new G.MonologueSystem(engine);
    engine.hud = new G.HudUI(engine);
    engine.overlays = new G.OverlaysUI(engine);

    // 3. 注册场景
    engine.registerScene("cover", new G.SceneCover(engine));
    engine.registerScene("bedroom", new G.SceneBedroom(engine));
    engine.registerScene("living_kitchen", new G.SceneLivingKitchen(engine));
    engine.registerScene("balcony", new G.SceneBalcony(engine));
    engine.registerScene("entryway", new G.SceneEntryway(engine));
    engine.registerScene("stairwell", new G.SceneStairwell(engine));
    engine.registerScene("ending", new G.SceneEnding(engine));
    engine.registerScene("devlab", new G.SceneDevLab(engine));

    // 4. 应用 URL 调试覆盖参数（支持 ?room=bedroom&act=2&flashlight=1&curtain=1 等）
    engine.state.applyUrlOverrides();

    // 5. 切入起始场景：若有合法 ?room=... 则直达目标房间，否则进入封面
    const requestedRoom = getRequestedRoom();
    if (requestedRoom && engine.getScene(requestedRoom)) {
      engine.switchScene(requestedRoom, { immediate: true });
    } else {
      engine.switchScene("cover", { immediate: true });
    }

    // 暴露全局引用方便调试
    G.engine = engine;

    // 6. 启动 60fps 主循环
    engine.start();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
})(window.G = window.G || {});
