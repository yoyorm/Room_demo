/* ============================================================
   07_ui/ui_primitives.js
   1440x810 原生高清 UI 通用绘制原语（暖木底 + 细金边 + 四角东方式装饰）
   ============================================================ */
(function (G) {
  "use strict";

  const FONT_SERIF = '"Noto Serif SC", "Songti SC", "STSong", serif';
  const FONT_SANS = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';

  const UI = {
    FONT_SERIF: FONT_SERIF,
    FONT_SANS: FONT_SANS,

    /** 矩形命中检测 */
    hitRect(rect, x, y) {
      if (!rect) return false;
      return (
        x >= rect.x &&
        x <= rect.x + rect.w &&
        y >= rect.y &&
        y <= rect.y + rect.h
      );
    },

    /** 绘制圆角矩形路径 */
    roundRect(ctx, x, y, w, h, r) {
      const rad = Math.min(r || 0, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    },

    /**
     * 绘制风来之国风格暖木深底面板（含细金边框与四角装饰 L 角标）
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {Object} [opts]
     */
    drawPanel(ctx, x, y, w, h, opts) {
      const o = opts || {};
      const C = G.CONFIG.UI_C;
      const radius = typeof o.radius === "number" ? o.radius : 4;
      const bg = o.bg || C.panel;
      const border = o.border || C.line;
      const accent = o.accent !== false;

      ctx.save();

      // 投影
      if (o.shadow !== false) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
        this.roundRect(ctx, x + 3, y + 4, w, h, radius);
        ctx.fill();
      }

      // 主体底色
      ctx.fillStyle = bg;
      this.roundRect(ctx, x, y, w, h, radius);
      ctx.fill();

      // 外细金边
      ctx.strokeStyle = border;
      ctx.lineWidth = o.lineWidth || 1.25;
      this.roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, radius);
      ctx.stroke();

      // 内层极细暗金线
      if (w > 24 && h > 24) {
        ctx.strokeStyle = C.lineDim;
        ctx.lineWidth = 1;
        this.roundRect(ctx, x + 4.5, y + 4.5, w - 9, h - 9, Math.max(0, radius - 2));
        ctx.stroke();
      }

      // 四角风来之国式暖金 L 装饰角
      if (accent && w >= 48 && h >= 36) {
        const cLen = Math.min(10, Math.floor(Math.min(w, h) * 0.2));
        ctx.strokeStyle = C.lineBright;
        ctx.lineWidth = 2;
        ctx.beginPath();
        // 左上
        ctx.moveTo(x + 2, y + 2 + cLen);
        ctx.lineTo(x + 2, y + 2);
        ctx.lineTo(x + 2 + cLen, y + 2);
        // 右上
        ctx.moveTo(x + w - 2 - cLen, y + 2);
        ctx.lineTo(x + w - 2, y + 2);
        ctx.lineTo(x + w - 2, y + 2 + cLen);
        // 左下
        ctx.moveTo(x + 2, y + h - 2 - cLen);
        ctx.lineTo(x + 2, y + h - 2);
        ctx.lineTo(x + 2 + cLen, y + h - 2);
        // 右下
        ctx.moveTo(x + w - 2 - cLen, y + h - 2);
        ctx.lineTo(x + w - 2, y + h - 2);
        ctx.lineTo(x + w - 2, y + h - 2 - cLen);
        ctx.stroke();
      }

      ctx.restore();
    },

    /**
     * 绘制横向进度/饥饿条
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} ratio 0..1
     * @param {Object} [opts]
     */
    drawBar(ctx, x, y, w, h, ratio, opts) {
      const o = opts || {};
      const C = G.CONFIG.UI_C;
      const r = G.Math.clamp(ratio, 0, 1);

      ctx.save();
      // 槽底
      ctx.fillStyle = o.trackColor || "rgba(11, 10, 12, 0.72)";
      this.roundRect(ctx, x, y, w, h, 2);
      ctx.fill();

      // 填充条
      const fw = Math.round((w - 2) * r);
      if (fw > 0) {
        ctx.fillStyle = o.fillColor || C.amber;
        this.roundRect(ctx, x + 1, y + 1, fw, h - 2, 1.5);
        ctx.fill();

        // 顶部细高光带
        ctx.fillStyle = "rgba(255, 240, 207, 0.35)";
        ctx.fillRect(x + 2, y + 2, Math.max(0, fw - 2), Math.max(2, Math.floor(h * 0.25)));
      }

      // 边框
      ctx.strokeStyle = o.borderColor || C.lineDim;
      ctx.lineWidth = 1;
      this.roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 2);
      ctx.stroke();
      ctx.restore();
    },

    /**
     * 绘制暖木风格交互按钮（带悬停高亮与禁用态）
     * @param {CanvasRenderingContext2D} ctx
     * @param {{ x:number, y:number, w:number, h:number }} rect
     * @param {string} label
     * @param {Object} [opts] { hover, active, disabled, fontSize, fontFamily, sublabel }
     */
    drawButton(ctx, rect, label, opts) {
      const o = opts || {};
      const C = G.CONFIG.UI_C;
      const hover = Boolean(o.hover) && !o.disabled;
      const active = Boolean(o.active);
      const disabled = Boolean(o.disabled);

      ctx.save();
      if (disabled) ctx.globalAlpha = 0.5;

      const bg = active
        ? "rgba(95, 57, 35, 0.85)"
        : hover
        ? "rgba(74, 44, 30, 0.92)"
        : "rgba(22, 16, 14, 0.88)";
      const border = active || hover ? C.lineBright : C.line;

      this.drawPanel(ctx, rect.x, rect.y, rect.w, rect.h, {
        bg: bg,
        border: border,
        radius: o.radius !== undefined ? o.radius : 3,
        accent: Boolean(o.accent),
        shadow: o.shadow !== false,
      });

      const fontSize = o.fontSize || 18;
      const family = o.fontFamily || FONT_SERIF;
      ctx.font = (hover || active ? "600 " : "500 ") + fontSize + "px " + family;
      ctx.fillStyle = active || hover ? C.textBright : C.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const cy = o.sublabel ? rect.y + rect.h * 0.42 : rect.y + rect.h * 0.5 + 1;
      ctx.fillText(label, rect.x + rect.w / 2, cy);

      if (o.sublabel) {
        ctx.font = "400 12px " + FONT_SANS;
        ctx.fillStyle = C.muted;
        ctx.fillText(o.sublabel, rect.x + rect.w / 2, rect.y + rect.h * 0.74);
      }

      ctx.restore();
    },

    /**
     * 中英混排自动换行工具：
     * - 支持显式 \n 换行
     * - CJK/全角字符按字折行，并避免行首孤立标点
     * - 英文/ASCII 单词按空白边界完整折行，仅在单个超长词超出 maxWidth 时回退按字符折行
     * @param {CanvasRenderingContext2D} ctx 需提前设置好 ctx.font
     * @param {string} text
     * @param {number} maxWidth
     * @returns {Array<string>}
     */
    wrapText(ctx, text, maxWidth) {
      if (!text) return [];
      const paragraphs = String(text).split("\n");
      const lines = [];
      const noStartPunct = "，。！？；：、》」』）】.,!?;:";
      const cjkCharRe = /[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef“”‘’—…·]/;

      function tokenize(para) {
        const tokens = [];
        let i = 0;
        const n = para.length;
        while (i < n) {
          const ch = para[i];
          if (/\s/.test(ch)) {
            let j = i + 1;
            while (j < n && /\s/.test(para[j])) j++;
            tokens.push(para.slice(i, j));
            i = j;
          } else if (cjkCharRe.test(ch)) {
            tokens.push(ch);
            i++;
          } else {
            let j = i + 1;
            while (j < n && !/\s/.test(para[j]) && !cjkCharRe.test(para[j])) {
              j++;
            }
            tokens.push(para.slice(i, j));
            i = j;
          }
        }
        return tokens;
      }

      for (let p = 0; p < paragraphs.length; p++) {
        const para = paragraphs[p];
        if (!para) {
          lines.push("");
          continue;
        }
        const tokens = tokenize(para);
        let line = "";

        for (let t = 0; t < tokens.length; t++) {
          const tok = tokens[t];
          const isSpace = /^\s+$/.test(tok);

          // 行首跳过纯空白，避免英文换行后首行缩进错位
          if (isSpace && line.length === 0) {
            continue;
          }

          const test = line + tok;
          if (ctx.measureText(test).width <= maxWidth) {
            line = test;
            continue;
          }

          // 当前行非空时的正常换行决策
          if (line.length > 0) {
            // 纯空白直接丢弃并换行
            if (isSpace) {
              lines.push(line.replace(/\s+$/, ""));
              line = "";
              continue;
            }
            // CJK 行首禁则标点尽量附在当前行尾
            if (tok.length === 1 && noStartPunct.indexOf(tok) !== -1 && line.length > 1) {
              lines.push(test);
              line = "";
              continue;
            }
            lines.push(line.replace(/\s+$/, ""));
            line = "";
          }

          // 如果单个词本身依然超过 maxWidth，则对该词回退为逐字符折行
          if (ctx.measureText(tok).width > maxWidth) {
            for (let c = 0; c < tok.length; c++) {
              const ch = tok[c];
              const subTest = line + ch;
              if (ctx.measureText(subTest).width > maxWidth && line.length > 0) {
                lines.push(line);
                line = ch;
              } else {
                line = subTest;
              }
            }
          } else {
            line = tok;
          }
        }

        if (line.length > 0) {
          lines.push(line.replace(/\s+$/, ""));
        }
      }
      return lines;
    },
  };

  G.UI = UI;
})(window.G = window.G || {});
