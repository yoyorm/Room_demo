/* ============================================================
   01_core/config.js
   全局配置、分辨率规范、38 色风来之国色板、UI 配色与独白声部色
   ============================================================ */
(function (G) {
  "use strict";

  // 38 色语义色板（源头控色，严禁每帧全屏 LUT）
  const PAL = {
    // 暗部与暖木阶梯 (13)
    void: "#0b0a0c",
    ink: "#171114",
    shadow: "#241714",
    brown0: "#34201a",
    brown1: "#4a2c1e",
    brown2: "#5f3923",
    brown3: "#7a4b2b",
    wood0: "#966039",
    wood1: "#b27a4a",
    tan0: "#cc9560",
    tan1: "#dfb27a",
    cream0: "#f0d3a0",
    cream1: "#fff0cf",

    // 锈红与琥珀高光 (7)
    red0: "#2a1618",
    red1: "#4a231e",
    rust0: "#7a3526",
    rust1: "#a94a2f",
    orange0: "#c96a3a",
    orange1: "#e08b45",
    amber0: "#f0ad5a",

    // 青绿阴影与服饰 (8)
    teal0: "#0e1517",
    teal1: "#16262a",
    teal2: "#1f3a3e",
    teal3: "#2d5254",
    teal4: "#43706e",
    teal5: "#5f8f86",
    teal6: "#86b3a2",
    teal7: "#b8d6c4",

    // 绿植橄榄阶梯 (5)
    green0: "#1a2114",
    green1: "#2a3820",
    green2: "#40552b",
    green3: "#5f7636",
    green4: "#82994a",

    // 夜色与月光冷蓝 (5)
    night0: "#16202e",
    night1: "#223447",
    night2: "#334d66",
    night3: "#52718c",
    night4: "#7d9bb5",
  };

  // 38 色扁平数组（便于调色板校验与工具调用）
  const PALETTE = Object.values(PAL);

  // 1440x810 高清 UI 专用配色（不参与像素后处理）
  const UI_C = {
    panel: "rgba(18, 12, 10, 0.90)",
    panelSoft: "rgba(18, 12, 10, 0.68)",
    panelPaper: "rgba(22, 16, 14, 0.94)",
    line: "#c9a36a",
    lineDim: "rgba(201, 163, 106, 0.30)",
    lineBright: "#f0d3a0",
    text: "#f0d3a0",
    textBright: "#fff0cf",
    muted: "#a88b6b",
    dim: "#6f5a46",
    amber: "#f0ad5a",
    teal: "#5f8f86",
    tealBright: "#86b3a2",
    red: "#a94a2f",
    redBright: "#c96a3a",
    shadow: "rgba(0, 0, 0, 0.65)",
  };

  // 极乐迪斯科式右侧独白栏 4 个克制内心声部色标
  const VOICES = {
    寂静: {
      id: "寂静",
      label: "寂静",
      color: "#86b3a2",
      bg: "rgba(31, 58, 62, 0.45)",
      border: "#5f8f86",
    },
    习惯: {
      id: "习惯",
      label: "习惯",
      color: "#f0ad5a",
      bg: "rgba(95, 57, 35, 0.45)",
      border: "#e08b45",
    },
    记忆: {
      id: "记忆",
      label: "记忆",
      color: "#f0d3a0",
      bg: "rgba(122, 75, 43, 0.40)",
      border: "#cc9560",
    },
    躯体: {
      id: "躯体",
      label: "躯体",
      color: "#c96a3a",
      bg: "rgba(74, 35, 30, 0.48)",
      border: "#a94a2f",
    },
    // 幕后工坊彩蛋展区专属技术解说声部
    渲染: {
      id: "渲染",
      label: "渲染",
      color: "#f0ad5a",
      bg: "rgba(95, 57, 35, 0.48)",
      border: "#e08b45",
    },
    精灵: {
      id: "精灵",
      label: "精灵",
      color: "#86b3a2",
      bg: "rgba(31, 58, 62, 0.48)",
      border: "#5f8f86",
    },
    算法: {
      id: "算法",
      label: "算法",
      color: "#f0d3a0",
      bg: "rgba(122, 75, 43, 0.42)",
      border: "#cc9560",
    },
    音频: {
      id: "音频",
      label: "音频",
      color: "#7d9bb5",
      bg: "rgba(34, 52, 71, 0.50)",
      border: "#52718c",
    },
  };

  G.CONFIG = {
    // 严格 3x 整数映射：480x270 -> 1440x810
    WORLD_W: 480,
    WORLD_H: 270,
    SCREEN_W: 1440,
    SCREEN_H: 810,
    SCALE: 3,

    // 基础物理与交互常量（世界像素单位）
    TILE: 16,
    PLAYER_W: 20,
    PLAYER_H: 32,
    PLAYER_SPEED: 68,
    INTERACT_DIST: 34,

    // 帧率时间步上限（防切标签页导致巨额 dt 穿墙）
    MAX_DT: 0.05,

    PAL: PAL,
    PALETTE: PALETTE,
    UI_C: UI_C,
    VOICES: VOICES,
  };
})(window.G = window.G || {});
