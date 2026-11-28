/* ============================================================
   03_audio/audio_engine.js
   纯 WebAudio API 程序化音频合成引擎（零外部音频文件、零报错降级）
   负责：
   1. 首次手势自动解锁 AudioContext 与总音量静音平滑切换
   2. 六种克制环境底噪平滑交叉淡入淡出（封面/第一幕/第二幕室内/阳台/楼梯间/结局）
   3. 原创程序化极简毛毡钢琴 BGM（第一幕冷清微律动 / 第二幕室内独思 / 结局晨光 + 房混延迟尾音）
   4. 收音机实时调频白噪与模拟载波广播渐显（激活时轻柔压低 BGM）
   5. 离散拟音 SFX（脚步/回声脚步/敲玻璃/点击/独白/窗帘/断电/开罐/火柴/门锁/开门/鸟鸣）
   ============================================================ */
(function (G) {
  "use strict";

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  class AudioEngine {
    /**
     * @param {G.Engine} [engine] 核心引擎实例
     */
    constructor(engine) {
      this.engine = engine || null;

      this.ctx = null;
      this.unlocked = false;
      this.isMuted = false;
      this.masterVolume = 1.0;

      // 音频总线节点
      this._masterGain = null;
      this._limiter = null;
      this._ambienceGain = null;
      this._bgmGain = null;
      this._bgmBus = null;
      this._bgmDelayNodes = null;
      this._radioGain = null;
      this._sfxGain = null;

      // 预烘焙 2 秒噪声缓冲区（白噪 + 粉红噪）
      this._whiteNoiseBuffer = null;
      this._pinkNoiseBuffer = null;

      // 环境音状态
      this._currentAmbienceKey = null;
      this._activeAmbienceLayer = null;
      this._pendingAmbience = null; // { sceneId, state }
      this._birdTimer = null; // 结局晨间鸟鸣调度定时器

      // 程序化毛毡钢琴 BGM 状态
      this._currentBgmKey = null;
      this._activeBgmTrack = null; // { key, gain }
      this._pendingBgm = null; // { sceneId, state }
      this._bgmPreviewKey = null; // 幕后工坊手动试听覆盖键
      this._bgmTimer = null; // 音符调度定时器句柄
      this._bgmSessionId = 0; // 单调会话编号，防止竞态回调
      this._bgmDucked = false; // 收音机激活压低状态标记

      // 收音机实时调频状态
      this._radioActive = false;
      this._radioClarity = 0;
      this._radioGraph = null;

      this._bindEvents();
    }

    /** 订阅事件总线 */
    _bindEvents() {
      if (!this.engine || !this.engine.events) return;
      const events = this.engine.events;

      events.on("audio:sfx", (payload) => {
        if (!payload) return;
        const id = typeof payload === "string" ? payload : payload.id;
        if (id) {
          this.playSfx(id, payload);
        }
      });

      events.on("radio:tune", (payload) => {
        this._onRadioTune(payload || {});
      });

      events.on("state:changed", (payload) => {
        const st =
          (payload && payload.state) || (this.engine && this.engine.state) || null;
        const sceneId =
          (this.engine && this.engine.currentSceneId) ||
          (st && st.currentRoom) ||
          "cover";
        this.syncAmbience(sceneId, st);
      });
    }

    /**
     * 在首次指针/键盘手势时惰性创建并解锁 AudioContext
     * 若浏览器不支持 WebAudio，静默返回 false 不抛异常
     */
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
          try {
            this.ctx.resume().catch(function () {});
          } catch (_err) {
            // 忽略旧浏览器同步异常
          }
        }
        this.unlocked = true;
        return true;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        return false;
      }

      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;

        // 构建四级总线：Ambience/Radio/Sfx -> Master -> 柔和限幅压缩器 -> destination
        this._masterGain = ctx.createGain();
        this._masterGain.gain.setValueAtTime(
          this.isMuted ? 0 : this.masterVolume,
          ctx.currentTime
        );

        if (typeof ctx.createDynamicsCompressor === "function") {
          const limiter = ctx.createDynamicsCompressor();
          limiter.threshold.setValueAtTime(-10, ctx.currentTime);
          limiter.knee.setValueAtTime(12, ctx.currentTime);
          limiter.ratio.setValueAtTime(4, ctx.currentTime);
          limiter.attack.setValueAtTime(0.004, ctx.currentTime);
          limiter.release.setValueAtTime(0.12, ctx.currentTime);
          this._limiter = limiter;
          this._masterGain.connect(this._limiter);
          this._limiter.connect(ctx.destination);
        } else {
          this._limiter = null;
          this._masterGain.connect(ctx.destination);
        }

        this._ambienceGain = ctx.createGain();
        this._ambienceGain.gain.setValueAtTime(1.65, ctx.currentTime);
        this._ambienceGain.connect(this._masterGain);

        // BGM 独立总线（含收音机激活压低与 0.38s 温暖房混延迟尾音）
        this._bgmGain = ctx.createGain();
        this._bgmGain.gain.setValueAtTime(1.0, ctx.currentTime);
        this._bgmGain.connect(this._masterGain);

        this._bgmBus = ctx.createGain();
        this._bgmBus.gain.setValueAtTime(1.0, ctx.currentTime);
        this._bgmBus.connect(this._bgmGain);

        if (typeof ctx.createDelay === "function") {
          const delay = ctx.createDelay(1.0);
          delay.delayTime.setValueAtTime(0.38, ctx.currentTime);

          const fbLp = ctx.createBiquadFilter();
          fbLp.type = "lowpass";
          fbLp.frequency.setValueAtTime(850, ctx.currentTime);
          fbLp.Q.setValueAtTime(0.6, ctx.currentTime);

          const fbGain = ctx.createGain();
          fbGain.gain.setValueAtTime(0.24, ctx.currentTime);

          const wetGain = ctx.createGain();
          wetGain.gain.setValueAtTime(0.26, ctx.currentTime);

          this._bgmBus.connect(delay);
          delay.connect(fbLp);
          fbLp.connect(fbGain);
          fbGain.connect(delay);
          fbLp.connect(wetGain);
          wetGain.connect(this._bgmGain);

          this._bgmDelayNodes = {
            delay: delay,
            fbLp: fbLp,
            fbGain: fbGain,
            wetGain: wetGain,
          };
        } else {
          this._bgmDelayNodes = null;
        }

        this._radioGain = ctx.createGain();
        this._radioGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        this._radioGain.connect(this._masterGain);

        this._sfxGain = ctx.createGain();
        this._sfxGain.gain.setValueAtTime(1.5, ctx.currentTime);
        this._sfxGain.connect(this._masterGain);

        // 生成可复用的 2 秒白噪声与粉红噪声缓冲区
        this._createNoiseBuffers();

        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
          ctx.resume().catch(function () {});
        }

        this.unlocked = true;

        // 应用解锁前挂起的环境音、BGM 与收音机状态
        if (this._pendingAmbience) {
          this.syncAmbience(
            this._pendingAmbience.sceneId,
            this._pendingAmbience.state
          );
        } else if (this._pendingBgm) {
          this.syncBgm(this._pendingBgm.sceneId, this._pendingBgm.state);
        }
        if (this._bgmPreviewKey) {
          this._switchBgmTrack(this._bgmPreviewKey);
        }
        if (this._radioActive) {
          this._onRadioTune({
            active: true,
            clarity: this._radioClarity,
          });
        }

        return true;
      } catch (_err) {
        this.ctx = null;
        this.unlocked = false;
        return false;
      }
    }

    /** 预生成 2 秒白噪声与粉红噪声 AudioBuffer */
    _createNoiseBuffers() {
      const ctx = this.ctx;
      if (!ctx) return;

      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.floor(sampleRate * 2.0);

      // 1. 白噪声缓冲区
      const whiteBuf = ctx.createBuffer(1, length, sampleRate);
      const whiteData = whiteBuf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        whiteData[i] = Math.random() * 2 - 1;
      }
      this._whiteNoiseBuffer = whiteBuf;

      // 2. 粉红噪声缓冲区（Paul Kellet 三阶近似，柔和自然无刺耳高频）
      const pinkBuf = ctx.createBuffer(1, length, sampleRate);
      const pinkData = pinkBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        pinkData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
      this._pinkNoiseBuffer = pinkBuf;
    }

    /** 切换静音状态 */
    toggleMute() {
      return this.setMuted(!this.isMuted);
    }

    /** 设置静音状态并平滑过渡 MasterGain */
    setMuted(flag) {
      this.isMuted = Boolean(flag);
      if (this.ctx && this._masterGain) {
        const now = this.ctx.currentTime;
        const target = this.isMuted ? 0 : this.masterVolume;
        const gain = this._masterGain.gain;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(gain.value, now);
        gain.linearRampToValueAtTime(target, now + 0.08);
      }
      return this.isMuted;
    }

    // ==================== 环境音景交叉淡入淡出 ====================

    /**
     * 根据场景与游戏状态平滑切换环境底噪
     * @param {string} sceneId 场景 ID
     * @param {Object} [state] GameState 实例
     */
    syncAmbience(sceneId, state) {
      const id = sceneId || "cover";
      const st = state || (this.engine && this.engine.state) || null;
      this._pendingAmbience = { sceneId: id, state: st };

      // 同步场景 BGM（包含解锁前的挂起缓存，不受环境底噪同键早退影响）
      this.syncBgm(id, st);

      if (!this.ctx || !this.unlocked || !this._ambienceGain) {
        return;
      }

      const key = this._resolveAmbienceKey(id, st);
      if (key === this._currentAmbienceKey && this._activeAmbienceLayer) {
        return;
      }

      this._currentAmbienceKey = key;
      if (key === "ending") {
        this._startBirdsong();
      } else {
        this._stopBirdsong();
      }
      const oldLayer = this._activeAmbienceLayer;
      const newLayer = this._buildAmbienceLayer(key);
      this._activeAmbienceLayer = newLayer;

      const now = this.ctx.currentTime;
      const fadeDur = 0.85;

      // 淡出旧环境层并安全销毁
      if (oldLayer) {
        try {
          const g = oldLayer.gain.gain;
          g.cancelScheduledValues(now);
          g.setValueAtTime(Math.max(0.0001, g.value), now);
          g.linearRampToValueAtTime(0.0001, now + fadeDur);
          const stopAt = now + fadeDur + 0.08;
          for (let i = 0; i < oldLayer.sources.length; i++) {
            try {
              oldLayer.sources[i].stop(stopAt);
            } catch (_e) {}
          }
          setTimeout(function () {
            try {
              oldLayer.gain.disconnect();
            } catch (_e) {}
          }, Math.ceil((fadeDur + 0.25) * 1000));
        } catch (_e) {}
      }

      // 淡入新环境层
      if (newLayer) {
        const g = newLayer.gain.gain;
        g.setValueAtTime(0.0001, now);
        g.linearRampToValueAtTime(newLayer.targetGain, now + fadeDur);
      }
    }

    /** 将场景与供电状态映射为 6 种环境音景键 */
    _resolveAmbienceKey(sceneId, state) {
      if (sceneId === "cover") return "cover";
      if (sceneId === "ending") return "ending";
      if (sceneId === "stairwell") return "stairwell";
      if (sceneId === "balcony") return "balcony";
      if (sceneId === "devlab") return "act2_room";
      if (state && state.power === true) return "act1_hum";
      return "act2_room";
    }

    /** 构建单个环境音景子图 */
    _buildAmbienceLayer(key) {
      const ctx = this.ctx;
      if (!ctx || !this._pinkNoiseBuffer) return null;

      const layerGain = ctx.createGain();
      layerGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      layerGain.connect(this._ambienceGain);

      const sources = [];
      let targetGain = 0.05;
      const now = ctx.currentTime;

      if (key === "cover") {
        // 封面：极轻柔的夜间微风
        targetGain = 0.14;
        const noise = ctx.createBufferSource();
        noise.buffer = this._pinkNoiseBuffer;
        noise.loop = true;

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(440, now);
        lp.Q.setValueAtTime(0.8, now);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = "sine";
        lfo.frequency.setValueAtTime(0.11, now);
        lfoGain.gain.setValueAtTime(85, now);
        lfo.connect(lfoGain);
        lfoGain.connect(lp.frequency);

        noise.connect(lp);
        lp.connect(layerGain);

        noise.start(now);
        lfo.start(now);
        sources.push(noise, lfo);
      } else if (key === "act1_hum") {
        // 第一幕通电：温暖克制的 60Hz + 120Hz 低通家电嗡鸣
        targetGain = 0.13;

        const osc60 = ctx.createOscillator();
        osc60.type = "sine";
        osc60.frequency.setValueAtTime(60, now);

        const osc120 = ctx.createOscillator();
        osc120.type = "triangle";
        osc120.frequency.setValueAtTime(120, now);

        const g120 = ctx.createGain();
        g120.gain.setValueAtTime(0.32, now);

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(290, now);
        lp.Q.setValueAtTime(0.7, now);

        // 极轻微的空调柔风底色
        const air = ctx.createBufferSource();
        air.buffer = this._pinkNoiseBuffer;
        air.loop = true;
        const airLp = ctx.createBiquadFilter();
        airLp.type = "lowpass";
        airLp.frequency.setValueAtTime(350, now);
        const airGain = ctx.createGain();
        airGain.gain.setValueAtTime(0.28, now);

        osc60.connect(lp);
        osc120.connect(g120);
        g120.connect(lp);
        lp.connect(layerGain);

        air.connect(airLp);
        airLp.connect(airGain);
        airGain.connect(layerGain);

        osc60.start(now);
        osc120.start(now);
        air.start(now);
        sources.push(osc60, osc120, air);
      } else if (key === "act2_room") {
        // 第二幕室内：极安静的断电房间底噪与远方低频空气流动
        targetGain = 0.12;
        const noise = ctx.createBufferSource();
        noise.buffer = this._pinkNoiseBuffer;
        noise.loop = true;

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(320, now);
        lp.Q.setValueAtTime(0.6, now);

        noise.connect(lp);
        lp.connect(layerGain);
        noise.start(now);
        sources.push(noise);
      } else if (key === "balcony") {
        // 阳台：略明亮的带通夜风/晨风，配合缓慢 LFO 呼吸摇曳
        targetGain = 0.16;
        const noise = ctx.createBufferSource();
        noise.buffer = this._pinkNoiseBuffer;
        noise.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(680, now);
        bp.Q.setValueAtTime(1.3, now);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = "sine";
        lfo.frequency.setValueAtTime(0.16, now);
        lfoGain.gain.setValueAtTime(175, now);
        lfo.connect(lfoGain);
        lfoGain.connect(bp.frequency);

        // 辅以一层轻柔低频风底
        const lowLp = ctx.createBiquadFilter();
        lowLp.type = "lowpass";
        lowLp.frequency.setValueAtTime(380, now);
        const lowGain = ctx.createGain();
        lowGain.gain.setValueAtTime(0.45, now);

        noise.connect(bp);
        bp.connect(layerGain);
        noise.connect(lowLp);
        lowLp.connect(lowGain);
        lowGain.connect(layerGain);

        noise.start(now);
        lfo.start(now);
        sources.push(noise, lfo);
      } else if (key === "stairwell") {
        // 楼梯间：空旷混凝土井道低频共振气流（160~280Hz 慢速呼吸带通 + 深沉风底）
        targetGain = 0.14;
        const noise = ctx.createBufferSource();
        noise.buffer = this._pinkNoiseBuffer;
        noise.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(220, now);
        bp.Q.setValueAtTime(2.2, now);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = "sine";
        lfo.frequency.setValueAtTime(0.09, now);
        lfoGain.gain.setValueAtTime(55, now);
        lfo.connect(lfoGain);
        lfoGain.connect(bp.frequency);

        const draftLp = ctx.createBiquadFilter();
        draftLp.type = "lowpass";
        draftLp.frequency.setValueAtTime(240, now);
        draftLp.Q.setValueAtTime(0.9, now);

        const draftGain = ctx.createGain();
        draftGain.gain.setValueAtTime(0.42, now);

        noise.connect(bp);
        bp.connect(layerGain);
        noise.connect(draftLp);
        draftLp.connect(draftGain);
        draftGain.connect(layerGain);

        noise.start(now);
        lfo.start(now);
        sources.push(noise, lfo);
      } else if (key === "ending") {
        // 结局：温暖晨风 + 极克制柔和的暖色和弦铺底（C4 / E4 / G4 轻柔开放和声）
        targetGain = 0.17;

        const breeze = ctx.createBufferSource();
        breeze.buffer = this._pinkNoiseBuffer;
        breeze.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(580, now);
        bp.Q.setValueAtTime(1.1, now);

        const breezeGain = ctx.createGain();
        breezeGain.gain.setValueAtTime(0.48, now);

        breeze.connect(bp);
        bp.connect(breezeGain);
        breezeGain.connect(layerGain);
        breeze.start(now);
        sources.push(breeze);

        // 温暖气声和弦 Pad
        const padLp = ctx.createBiquadFilter();
        padLp.type = "lowpass";
        padLp.frequency.setValueAtTime(800, now);
        padLp.Q.setValueAtTime(0.5, now);

        const padGain = ctx.createGain();
        padGain.gain.setValueAtTime(0.32, now);
        padLp.connect(padGain);
        padGain.connect(layerGain);

        // 极慢呼吸 LFO 轻抚滤波器
        const breath = ctx.createOscillator();
        const breathDepth = ctx.createGain();
        breath.type = "sine";
        breath.frequency.setValueAtTime(0.12, now);
        breathDepth.gain.setValueAtTime(140, now);
        breath.connect(breathDepth);
        breathDepth.connect(padLp.frequency);
        breath.start(now);
        sources.push(breath);

        const notes = [261.63, 329.63, 392.0]; // C4, E4, G4
        for (let i = 0; i < notes.length; i++) {
          const osc = ctx.createOscillator();
          osc.type = i === 1 ? "triangle" : "sine";
          osc.frequency.setValueAtTime(notes[i], now);
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(i === 0 ? 0.38 : 0.24, now);
          osc.connect(nGain);
          nGain.connect(padLp);
          osc.start(now);
          sources.push(osc);
        }
      }

      return {
        key: key,
        gain: layerGain,
        targetGain: targetGain,
        sources: sources,
      };
    }

    // ==================== 结局晨间程序化轻柔鸟鸣 ====================

    /** 停止并彻底清理晨间鸟鸣调度定时器 */
    _stopBirdsong() {
      if (this._birdTimer !== null) {
        clearTimeout(this._birdTimer);
        this._birdTimer = null;
      }
    }

    /** 启动结局专属轻柔鸟鸣周期调度（仅在 ending 环境音激活期间运行） */
    _startBirdsong() {
      this._stopBirdsong();
      const scheduleNext = (initialDelay) => {
        if (this._currentAmbienceKey !== "ending") {
          this._stopBirdsong();
          return;
        }
        const delayMs =
          typeof initialDelay === "number"
            ? initialDelay
            : Math.round(2200 + Math.random() * 2400);
        this._birdTimer = setTimeout(() => {
          this._birdTimer = null;
          if (this._currentAmbienceKey !== "ending") return;
          if (
            !this.isMuted &&
            this.ctx &&
            this.unlocked &&
            this._ambienceGain &&
            this.ctx.state === "running"
          ) {
            this._playBirdChirp();
          }
          scheduleNext();
        }, delayMs);
      };
      // 进入结局后约 1.4~2.2 秒轻柔响起第一声晨鸟，随后每 2.2~4.6 秒自然鸣叫
      scheduleNext(Math.round(1400 + Math.random() * 800));
    }

    /** 合成 2~3 声短促清脆的高音正弦弯音晨鸟啼鸣（2200~3400Hz，峰值音量 0.075~0.11） */
    _playBirdChirp() {
      const ctx = this.ctx;
      if (!ctx || !this._ambienceGain) return;
      const now = ctx.currentTime;

      const chirpCount = Math.random() < 0.55 ? 2 : 3;
      const baseFreq = 2250 + Math.random() * 680; // 2250~2930Hz 起音
      let offset = 0;

      for (let i = 0; i < chirpCount; i++) {
        const t = now + offset;
        const dur = 0.052 + Math.random() * 0.032; // 52~84ms
        const startF = clamp(baseFreq + (i === 1 ? 180 : i * 110) + (Math.random() - 0.5) * 140, 2200, 3150);
        const peakF = clamp(startF + 260 + Math.random() * 240, 2400, 3400);
        const endF = clamp(startF - 90 + Math.random() * 140, 2200, 3250);
        const vol = 0.075 + Math.random() * 0.035; // 0.075~0.11

        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(startF, t);
        osc.frequency.exponentialRampToValueAtTime(peakF, t + dur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(endF, t + dur);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(vol, t + dur * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        osc.connect(gain);
        gain.connect(this._ambienceGain);

        osc.start(t);
        osc.stop(t + dur + 0.015);

        offset += dur + 0.065 + Math.random() * 0.06;
      }
    }

    // ==================== 原创程序化极简毛毡钢琴 BGM ====================

    /** 将 MIDI 音高号（<=127）或频率值（Hz）统一转换为赫兹 */
    _midiToFreq(midiOrFreq) {
      const n = Number(midiOrFreq);
      if (!Number.isFinite(n) || n <= 0) return 0;
      if (n <= 127) {
        return 440 * Math.pow(2, (n - 69) / 12);
      }
      return n;
    }

    /**
     * 合成单个极简毛毡钢琴音符（零外部采样、播放结束自动断开节点防泄漏）
     * @param {number} midiOrFreq MIDI 编号（如 60=C4）或频率 Hz
     * @param {Object} [opts] { time, gain, attack, decay, cutoff, harmonicGain, detuneCents, shimmer, dest, isFreq }
     */
    _playFeltNote(midiOrFreq, opts) {
      const ctx = this.ctx;
      if (!ctx || !this.unlocked || !this._bgmBus) return;
      const o = opts || {};
      const dest = o.dest || this._bgmBus;
      const freq = o.isFreq ? Number(midiOrFreq) : this._midiToFreq(midiOrFreq);
      if (!Number.isFinite(freq) || freq <= 20) return;

      const now = ctx.currentTime;
      const t = typeof o.time === "number" ? Math.max(now, o.time) : now;
      const attack = clamp(typeof o.attack === "number" ? o.attack : 0.028, 0.018, 0.05);
      const decay = clamp(typeof o.decay === "number" ? o.decay : 2.6, 1.2, 4.5);
      const peakGain = clamp(typeof o.gain === "number" ? o.gain : 0.072, 0.005, 0.2);
      const cutoff = clamp(typeof o.cutoff === "number" ? o.cutoff : 1200, 620, 2200);
      const harmonicGain = clamp(
        typeof o.harmonicGain === "number" ? o.harmonicGain : 0.16,
        0,
        0.32
      );
      const detuneCents = typeof o.detuneCents === "number" ? o.detuneCents : 1.5;
      const shimmerGain = clamp(typeof o.shimmer === "number" ? o.shimmer : 0, 0, 0.1);

      // 温暖低通滤波（模拟毛毡琴槌柔和阻尼，余韵自然收暗）
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.Q.setValueAtTime(0.65, t);
      lp.frequency.setValueAtTime(cutoff * 1.12, t);
      lp.frequency.exponentialRampToValueAtTime(
        Math.max(420, cutoff * 0.72),
        t + attack + decay * 0.78
      );

      // 无爆音软起音（20~38ms）+ 长自然指数余韵（1.8~4.0s）
      const envGain = ctx.createGain();
      envGain.gain.setValueAtTime(0.0001, t);
      envGain.gain.linearRampToValueAtTime(peakGain, t + attack);
      envGain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);

      // 基音：温暖正弦波
      const fundOsc = ctx.createOscillator();
      fundOsc.type = "sine";
      fundOsc.frequency.setValueAtTime(freq, t);
      fundOsc.connect(lp);

      // 二次谐波：柔和三角波（~0.16 增益 + +1.5 cent 模拟暖感）
      const harmOsc = ctx.createOscillator();
      harmOsc.type = "triangle";
      harmOsc.frequency.setValueAtTime(freq * 2, t);
      if (harmOsc.detune) {
        harmOsc.detune.setValueAtTime(detuneCents, t);
      }
      const harmGainNode = ctx.createGain();
      harmGainNode.gain.setValueAtTime(harmonicGain, t);
      harmOsc.connect(harmGainNode);
      harmGainNode.connect(lp);

      // 可选轻盈泛音光泽（用于结局晨光高音点缀）
      let shimOsc = null;
      let shimGainNode = null;
      if (shimmerGain > 0.001 && freq * 3 < 6800) {
        shimOsc = ctx.createOscillator();
        shimOsc.type = "sine";
        shimOsc.frequency.setValueAtTime(freq * 3, t);
        if (shimOsc.detune) {
          shimOsc.detune.setValueAtTime(-1.8, t);
        }
        shimGainNode = ctx.createGain();
        shimGainNode.gain.setValueAtTime(shimmerGain, t);
        shimGainNode.gain.exponentialRampToValueAtTime(
          0.0001,
          t + attack + decay * 0.55
        );
        shimOsc.connect(shimGainNode);
        shimGainNode.connect(lp);
      }

      lp.connect(envGain);
      envGain.connect(dest);

      const stopAt = t + attack + decay + 0.06;
      fundOsc.start(t);
      harmOsc.start(t);
      if (shimOsc) shimOsc.start(t);

      fundOsc.stop(stopAt);
      harmOsc.stop(stopAt);
      if (shimOsc) shimOsc.stop(stopAt);

      // 播放结束后安全断开所有局部节点，确保长时间游玩零内存/节点泄漏
      fundOsc.onended = function () {
        try {
          fundOsc.disconnect();
          harmOsc.disconnect();
          harmGainNode.disconnect();
          if (shimOsc) shimOsc.disconnect();
          if (shimGainNode) shimGainNode.disconnect();
          lp.disconnect();
          envGain.disconnect();
        } catch (_e) {}
      };
    }

    /** 将场景 ID 与供电状态映射为对应 BGM 曲目键（或 null 保持纯环境音） */
    _resolveBgmKey(sceneId, state) {
      if (sceneId === "balcony") return null;
      if (sceneId === "stairwell") return null;
      if (sceneId === "devlab") return null;
      if (sceneId === "ending") return "ending_dawn";
      if (sceneId === "cover" || (state && state.power === true)) {
        return "act1_lounge";
      }
      return "act2_indoor";
    }

    /** 获取当前正在播放（或挂起试听）的 BGM 曲目键 */
    getCurrentBgmKey() {
      return this._currentBgmKey || this._bgmPreviewKey || null;
    }

    /**
     * 根据场景与供电状态平滑路由 BGM
     * @param {string} sceneId 场景 ID
     * @param {Object} [state] GameState 实例
     */
    syncBgm(sceneId, state) {
      const id = sceneId || "cover";
      const st = state || (this.engine && this.engine.state) || null;
      this._pendingBgm = { sceneId: id, state: st };

      // 离开幕后工坊时自动清除试听覆盖
      if (id !== "devlab") {
        this._bgmPreviewKey = null;
      }

      if (!this.ctx || !this.unlocked || !this._bgmBus) {
        return;
      }

      const targetKey =
        id === "devlab" && this._bgmPreviewKey
          ? this._bgmPreviewKey
          : this._resolveBgmKey(id, st);

      if (targetKey === this._currentBgmKey) {
        if (targetKey === null || this._activeBgmTrack) {
          return;
        }
      }

      const fadeOutDur = targetKey === null ? 0.9 : 0.85;
      this._switchBgmTrack(targetKey, fadeOutDur);
    }

    /**
     * 供幕后工坊 Zone 4 手动试听或停止 BGM
     * @param {"act1_lounge"|"act2_indoor"|"ending_dawn"|null} key
     */
    previewBgm(key) {
      const allowed =
        key === "act1_lounge" || key === "act2_indoor" || key === "ending_dawn"
          ? key
          : null;
      this._bgmPreviewKey = allowed;

      if (!this.ctx || !this.unlocked || !this._bgmBus) {
        return allowed;
      }

      if (allowed === this._currentBgmKey) {
        if (allowed === null || this._activeBgmTrack) {
          return this._currentBgmKey;
        }
      }

      this._switchBgmTrack(allowed, allowed === null ? 0.85 : 0.85);
      return this._currentBgmKey;
    }

    /** 清理待触发的 BGM 音符定时器并推进会话编号 */
    _clearBgmTimer() {
      if (this._bgmTimer !== null) {
        clearTimeout(this._bgmTimer);
        this._bgmTimer = null;
      }
      this._bgmSessionId += 1;
    }

    /** 平滑交叉淡入淡出至目标 BGM 曲目（nextKey === null 时静默淡出） */
    _switchBgmTrack(nextKey, fadeOutDur) {
      const ctx = this.ctx;
      if (!ctx || !this._bgmBus) return;

      this._clearBgmTimer();

      const now = ctx.currentTime;
      const outSec = typeof fadeOutDur === "number" ? fadeOutDur : 0.85;
      const oldTrack = this._activeBgmTrack;

      if (oldTrack && oldTrack.gain) {
        try {
          const g = oldTrack.gain.gain;
          g.cancelScheduledValues(now);
          g.setValueAtTime(Math.max(0.0001, g.value), now);
          g.linearRampToValueAtTime(0.0001, now + outSec);
          setTimeout(function () {
            try {
              oldTrack.gain.disconnect();
            } catch (_e) {}
          }, Math.ceil((outSec + 0.25) * 1000));
        } catch (_e) {}
      }

      this._activeBgmTrack = null;
      this._currentBgmKey = nextKey || null;

      if (!nextKey) {
        return;
      }

      const trackGain = ctx.createGain();
      trackGain.gain.setValueAtTime(0.0001, now);
      trackGain.gain.linearRampToValueAtTime(1.0, now + 1.0);
      trackGain.connect(this._bgmBus);

      this._activeBgmTrack = {
        key: nextKey,
        gain: trackGain,
      };

      const sessionId = this._bgmSessionId;
      if (nextKey === "act1_lounge") {
        this._startBgmAct1Lounge(sessionId, trackGain);
      } else if (nextKey === "act2_indoor") {
        this._startBgmAct2Indoor(sessionId, trackGain);
      } else if (nextKey === "ending_dawn") {
        this._startBgmEndingDawn(sessionId, trackGain);
      }
    }

    /** 收音机激活时平滑压低 BGM（0.25x），关闭后柔和恢复 */
    _duckBgmForRadio(active) {
      const next = Boolean(active);
      if (this._bgmDucked === next) return;
      this._bgmDucked = next;
      if (!this.ctx || !this._bgmGain) return;
      const now = this.ctx.currentTime;
      const bg = this._bgmGain.gain;
      bg.cancelScheduledValues(now);
      bg.setValueAtTime(Math.max(0.0001, bg.value), now);
      if (next) {
        bg.linearRampToValueAtTime(0.25, now + 0.22);
      } else {
        bg.linearRampToValueAtTime(1.0, now + 0.45);
      }
    }

    /**
     * 曲目 1：act1_lounge（封面 & 第一幕通电智能公寓）
     * 清澈节律感的极简电钢/毛毡琶音循环：Dmaj7 → Bm7 → Gmaj7 → A6
     */
    _startBgmAct1Lounge(sessionId, trackGain) {
      // 每小节 8 拍（0.46s/步），保留呼吸留白与轻微循环高音点缀
      const bars = [
        [50, 57, 61, 66, 69, 66, 61, null], // Dmaj7: D3 A3 C#4 F#4 A4 ...
        [47, 54, 57, 62, 66, 62, 57, null], // Bm7:   B2 F#3 A3 D4 F#4 ...
        [43, 50, 54, 59, 62, 59, 54, null], // Gmaj7: G2 D3 F#3 B3 D4 ...
        [45, 52, 54, 61, 64, 61, 54, null], // A6:    A2 E3 F#3 C#4 E4 ...
      ];
      const accents = [76, 74, 71, 73]; // 隔轮轻点晶莹高音（E5 / D5 / B4 / C#5）
      let stepIndex = 0;
      let cycleCount = 0;

      const tick = () => {
        if (this._bgmSessionId !== sessionId || this._currentBgmKey !== "act1_lounge") {
          return;
        }

        const barIdx = Math.floor(stepIndex / 8) % bars.length;
        const beatIdx = stepIndex % 8;
        const note = bars[barIdx][beatIdx];

        if (
          !this.isMuted &&
          this.ctx &&
          this.unlocked &&
          this.ctx.state === "running"
        ) {
          const now = this.ctx.currentTime;
          if (note !== null) {
            const isRoot = beatIdx === 0;
            const vel = isRoot
              ? 0.082
              : beatIdx === 4
              ? 0.068
              : 0.052 + (beatIdx % 2) * 0.008;
            this._playFeltNote(note, {
              dest: trackGain,
              time: now,
              gain: vel,
              attack: 0.02,
              decay: isRoot ? 2.7 : 1.95,
              cutoff: isRoot ? 1320 : 1480,
              harmonicGain: 0.17,
              detuneCents: 1.5,
            });
          } else if (cycleCount % 2 === 1 && beatIdx === 7) {
            // 每两轮在小节尾轻落一粒极柔清澈高音
            this._playFeltNote(accents[barIdx], {
              dest: trackGain,
              time: now,
              gain: 0.036,
              attack: 0.022,
              decay: 2.3,
              cutoff: 1580,
              harmonicGain: 0.16,
              detuneCents: 1.5,
            });
          }
        }

        stepIndex += 1;
        if (stepIndex >= bars.length * 8) {
          stepIndex = 0;
          cycleCount += 1;
        }

        this._bgmTimer = setTimeout(tick, 460);
      };

      // 淡入初始轻缓延迟 320ms 起拍
      this._bgmTimer = setTimeout(tick, 320);
    }

    /**
     * 曲目 2：act2_indoor（第二幕断电室内：卧室 / 客厨 / 玄关）
     * 极慢、疏朗、深沉克制的毛毡钢琴独白：Am → Fmaj7 → Dm9 → Em7
     * 音符间距 1.6~3.4s 并留出自然呼吸停顿，绝不抢夺脚步/收音机/独白阅读注意力
     */
    _startBgmAct2Indoor(sessionId, trackGain) {
      const chords = [
        { bass: 45, inner: [60, 64, 71], melody: [76, 72, 71, 69] }, // Am9
        { bass: 41, inner: [57, 60, 64], melody: [76, 72, 69, 67] }, // Fmaj7
        { bass: 50, inner: [57, 60, 64], melody: [77, 76, 74, 69] }, // Dm9
        { bass: 40, inner: [55, 59, 62], melody: [74, 71, 67, 64] }, // Em7
      ];
      let chordIdx = 0;
      let subStep = 0;
      let melodyCursor = 0;

      const tick = () => {
        if (this._bgmSessionId !== sessionId || this._currentBgmKey !== "act2_indoor") {
          return;
        }

        const ch = chords[chordIdx];
        const canPlay =
          !this.isMuted &&
          this.ctx &&
          this.unlocked &&
          this.ctx.state === "running";

        let nextDelayMs = 2200;

        if (subStep === 0) {
          // 柔和滚奏左手低音与暖内声部
          if (canPlay) {
            const now = this.ctx.currentTime;
            this._playFeltNote(ch.bass, {
              dest: trackGain,
              time: now,
              gain: 0.068,
              attack: 0.036,
              decay: 3.9,
              cutoff: 960,
              harmonicGain: 0.14,
              detuneCents: 1.5,
            });
            this._playFeltNote(ch.inner[0], {
              dest: trackGain,
              time: now + 0.06,
              gain: 0.052,
              attack: 0.034,
              decay: 3.4,
              cutoff: 980,
              harmonicGain: 0.15,
              detuneCents: 1.5,
            });
            if (Math.random() < 0.72) {
              this._playFeltNote(ch.inner[1], {
                dest: trackGain,
                time: now + 0.125,
                gain: 0.044,
                attack: 0.036,
                decay: 3.2,
                cutoff: 980,
                harmonicGain: 0.14,
                detuneCents: 1.5,
              });
            }
          }
          nextDelayMs = Math.round(1750 + Math.random() * 650); // 1.75~2.40s
        } else if (subStep === 1) {
          // 单粒极轻的高音区独思毛毡音（偶尔附一颗轻声回音）
          if (canPlay) {
            const now = this.ctx.currentTime;
            const note = ch.melody[melodyCursor % ch.melody.length];
            melodyCursor += 1;
            this._playFeltNote(note, {
              dest: trackGain,
              time: now,
              gain: 0.056,
              attack: 0.032,
              decay: 3.5,
              cutoff: 980,
              harmonicGain: 0.15,
              detuneCents: 1.5,
            });
            if (Math.random() < 0.35) {
              const reply = ch.melody[(melodyCursor + 1) % ch.melody.length];
              this._playFeltNote(reply, {
                dest: trackGain,
                time: now + 0.68,
                gain: 0.038,
                attack: 0.035,
                decay: 2.9,
                cutoff: 950,
                harmonicGain: 0.14,
                detuneCents: 1.5,
              });
            }
          }
          nextDelayMs = Math.round(1650 + Math.random() * 800); // 1.65~2.45s
        } else {
          // 留白呼吸段落：约一半概率落一粒极轻中音，另一半彻底静默呼吸
          if (canPlay && Math.random() < 0.52) {
            const now = this.ctx.currentTime;
            const mid = ch.inner[Math.floor(Math.random() * ch.inner.length)];
            this._playFeltNote(mid, {
              dest: trackGain,
              time: now,
              gain: 0.042,
              attack: 0.038,
              decay: 3.1,
              cutoff: 960,
              harmonicGain: 0.13,
              detuneCents: 1.5,
            });
          }
          nextDelayMs = Math.round(2300 + Math.random() * 1100); // 2.30~3.40s
        }

        subStep += 1;
        if (subStep >= 3) {
          subStep = 0;
          chordIdx = (chordIdx + 1) % chords.length;
        }

        this._bgmTimer = setTimeout(tick, nextDelayMs);
      };

      // 断电切入时留出约 900ms 呼吸空间再落第一音
      this._bgmTimer = setTimeout(tick, 900);
    }

    /**
     * 曲目 3：ending_dawn（结局晨光）
     * 温暖晴朗的 Cmaj9 → Fmaj7 → Am7 → G6 毛毡钢琴进行 + 疏朗高音旋律与轻盈晨曦泛音
     * 与结局 C4/E4/G4 晨风气声和弦、2200~3400Hz 晨鸟自然融合
     */
    _startBgmEndingDawn(sessionId, trackGain) {
      const chords = [
        { bass: 48, pad: [55, 59, 62, 64], melody: [76, 79, 74, 71] }, // Cmaj9
        { bass: 41, pad: [57, 60, 64], melody: [76, 72, 69, 79] }, // Fmaj7
        { bass: 45, pad: [52, 55, 60], melody: [76, 74, 72, 67] }, // Am7
        { bass: 43, pad: [50, 52, 59], melody: [74, 76, 71, 67] }, // G6
      ];
      let chordIdx = 0;
      let subStep = 0;
      let melodyIdx = 0;

      const tick = () => {
        if (this._bgmSessionId !== sessionId || this._currentBgmKey !== "ending_dawn") {
          return;
        }

        const ch = chords[chordIdx];
        const canPlay =
          !this.isMuted &&
          this.ctx &&
          this.unlocked &&
          this.ctx.state === "running";

        let nextDelayMs = 1700;

        if (subStep === 0) {
          // 温柔滚奏暖色开放和弦
          if (canPlay) {
            const now = this.ctx.currentTime;
            this._playFeltNote(ch.bass, {
              dest: trackGain,
              time: now,
              gain: 0.082,
              attack: 0.026,
              decay: 3.7,
              cutoff: 1320,
              harmonicGain: 0.16,
              detuneCents: 1.5,
            });
            this._playFeltNote(ch.pad[0], {
              dest: trackGain,
              time: now + 0.055,
              gain: 0.06,
              attack: 0.028,
              decay: 3.3,
              cutoff: 1420,
              harmonicGain: 0.16,
              detuneCents: 1.5,
            });
            this._playFeltNote(ch.pad[ch.pad.length - 1], {
              dest: trackGain,
              time: now + 0.115,
              gain: 0.054,
              attack: 0.028,
              decay: 3.1,
              cutoff: 1480,
              harmonicGain: 0.16,
              shimmer: 0.028,
              detuneCents: 1.5,
            });
          }
          nextDelayMs = Math.round(1350 + Math.random() * 450); // 1.35~1.80s
        } else if (subStep === 1) {
          // 轻盈晨光上声部旋律（带微弱空气泛音光泽）
          if (canPlay) {
            const now = this.ctx.currentTime;
            const topNote = ch.melody[melodyIdx % ch.melody.length];
            melodyIdx += 1;
            this._playFeltNote(topNote, {
              dest: trackGain,
              time: now,
              gain: 0.066,
              attack: 0.024,
              decay: 3.2,
              cutoff: 1580,
              harmonicGain: 0.17,
              shimmer: 0.045,
              detuneCents: 1.5,
            });
            if (Math.random() < 0.55) {
              const stepNote = ch.melody[melodyIdx % ch.melody.length];
              this._playFeltNote(stepNote, {
                dest: trackGain,
                time: now + 0.72,
                gain: 0.046,
                attack: 0.026,
                decay: 2.8,
                cutoff: 1520,
                harmonicGain: 0.16,
                shimmer: 0.036,
                detuneCents: 1.5,
              });
            }
          }
          nextDelayMs = Math.round(1450 + Math.random() * 550); // 1.45~2.00s
        } else {
          // 轻缓空气感尾音点缀，与晨鸟形成对话留白
          if (canPlay && Math.random() < 0.68) {
            const now = this.ctx.currentTime;
            const spark = ch.pad[Math.min(1, ch.pad.length - 1)] + 12;
            this._playFeltNote(spark, {
              dest: trackGain,
              time: now,
              gain: 0.044,
              attack: 0.03,
              decay: 2.9,
              cutoff: 1560,
              harmonicGain: 0.15,
              shimmer: 0.042,
              detuneCents: 1.5,
            });
          }
          nextDelayMs = Math.round(1850 + Math.random() * 750); // 1.85~2.60s
        }

        subStep += 1;
        if (subStep >= 3) {
          subStep = 0;
          chordIdx = (chordIdx + 1) % chords.length;
        }

        this._bgmTimer = setTimeout(tick, nextDelayMs);
      };

      this._bgmTimer = setTimeout(tick, 650);
    }

    // ==================== 收音机实时调频引擎 ====================

    /** 懒初始化收音机连续音频图 */
    _ensureRadioGraph() {
      if (this._radioGraph || !this.ctx || !this._whiteNoiseBuffer) {
        return this._radioGraph;
      }

      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 1. 带通静电沙沙声支路
      const noise = ctx.createBufferSource();
      noise.buffer = this._whiteNoiseBuffer;
      noise.loop = true;

      const staticBp = ctx.createBiquadFilter();
      staticBp.type = "bandpass";
      staticBp.frequency.setValueAtTime(1450, now);
      staticBp.Q.setValueAtTime(1.15, now);

      const staticGain = ctx.createGain();
      staticGain.gain.setValueAtTime(0.0001, now);

      noise.connect(staticBp);
      staticBp.connect(staticGain);
      staticGain.connect(this._radioGain);

      // 2. 暖模拟广播载波/柔和报时脉冲支路（clarity > 0.55 时浮现）
      const carrierOscA = ctx.createOscillator();
      carrierOscA.type = "sine";
      carrierOscA.frequency.setValueAtTime(293.66, now); // D4

      const carrierOscB = ctx.createOscillator();
      carrierOscB.type = "triangle";
      carrierOscB.frequency.setValueAtTime(440.0, now); // A4

      const carrierLp = ctx.createBiquadFilter();
      carrierLp.type = "lowpass";
      carrierLp.frequency.setValueAtTime(920, now);

      // 缓慢模拟电台脉冲调制，营造远方播音的呼吸感
      const pulseLfo = ctx.createOscillator();
      pulseLfo.type = "sine";
      pulseLfo.frequency.setValueAtTime(1.65, now);

      const pulseAmp = ctx.createGain();
      pulseAmp.gain.setValueAtTime(0.32, now);

      const pulseOffset = ctx.createGain();
      pulseOffset.gain.setValueAtTime(0.68, now);

      const carrierGain = ctx.createGain();
      carrierGain.gain.setValueAtTime(0.0001, now);

      const oscBGain = ctx.createGain();
      oscBGain.gain.setValueAtTime(0.45, now);

      carrierOscA.connect(carrierLp);
      carrierOscB.connect(oscBGain);
      oscBGain.connect(carrierLp);
      carrierLp.connect(pulseOffset);
      pulseOffset.connect(carrierGain);
      carrierGain.connect(this._radioGain);

      pulseLfo.connect(pulseAmp);
      pulseAmp.connect(pulseOffset.gain);

      noise.start(now);
      carrierOscA.start(now);
      carrierOscB.start(now);
      pulseLfo.start(now);

      this._radioGraph = {
        noise: noise,
        staticBp: staticBp,
        staticGain: staticGain,
        carrierOscA: carrierOscA,
        carrierOscB: carrierOscB,
        carrierGain: carrierGain,
        pulseLfo: pulseLfo,
      };
      return this._radioGraph;
    }

    /**
     * 响应 "radio:tune" 事件
     * @param {{ clarity?: number, active?: boolean }} payload
     */
    _onRadioTune(payload) {
      const active = Boolean(payload && payload.active);
      const clarity = clamp(Number(payload && payload.clarity) || 0, 0, 1);

      this._radioActive = active;
      this._radioClarity = clarity;

      if (!this.ctx || !this.unlocked || !this._radioGain) {
        return;
      }

      const now = this.ctx.currentTime;

      if (!active) {
        const rg = this._radioGain.gain;
        rg.cancelScheduledValues(now);
        rg.setValueAtTime(rg.value, now);
        rg.linearRampToValueAtTime(0.0001, now + 0.12);
        this._duckBgmForRadio(false);
        return;
      }

      this._duckBgmForRadio(true);

      const graph = this._ensureRadioGraph();
      if (!graph) return;

      // 打开收音机总线（提升 1.35x 使调频静噪与载波广播更清晰饱满）
      const rg = this._radioGain.gain;
      rg.cancelScheduledValues(now);
      rg.setValueAtTime(rg.value, now);
      rg.linearRampToValueAtTime(1.35, now + 0.08);

      // 静电噪声随清晰度升高而减弱，但保留极轻微的模拟底噪质感
      const staticLevel = 0.145 * (1 - clarity * 0.88) + 0.008;
      const staticFreq = 1650 - clarity * 650;
      graph.staticGain.gain.setTargetAtTime(staticLevel, now, 0.035);
      graph.staticBp.frequency.setTargetAtTime(staticFreq, now, 0.04);

      // 清晰度超过 0.55 时柔和浮现模拟广播载波和声
      const carrierNorm = clarity > 0.55 ? (clarity - 0.55) / 0.45 : 0;
      const carrierLevel = Math.pow(carrierNorm, 1.35) * 0.11;
      graph.carrierGain.gain.setTargetAtTime(
        Math.max(0.0001, carrierLevel),
        now,
        0.05
      );
    }

    // ==================== 离散程序化拟音 SFX ====================

    /**
     * 播放离散音效
     * @param {string} id 音效标识
     */
    playSfx(id) {
      if (!id || this.isMuted) return;
      if (!this.ctx || !this.unlocked || !this._sfxGain) return;

      if (this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
        try {
          this.ctx.resume().catch(function () {});
        } catch (_e) {}
      }

      const key = String(id).toLowerCase();
      switch (key) {
        case "step":
          this._sfxStep();
          break;
        case "step_echo":
          this._sfxStepEcho();
          break;
        case "knock":
          this._sfxKnock();
          break;
        case "click":
        case "ui":
          this._sfxClick();
          break;
        case "monologue":
          this._sfxMonologue();
          break;
        case "curtain":
          this._sfxCurtain();
          break;
        case "blackout":
        case "power_down":
          this._sfxBlackout();
          break;
        case "can_open":
          this._sfxCanOpen();
          break;
        case "match":
          this._sfxMatch();
          break;
        case "lock_turn":
          this._sfxLockTurn();
          break;
        case "door":
        case "door_open":
          this._sfxDoor();
          break;
        case "bird":
          this._playBirdChirp();
          break;
        default:
          this._sfxClick();
          break;
      }
    }

    /** 脚步：柔和低通轻踏（90~125Hz 随机音高，~45ms） */
    _sfxStep() {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const freq = 90 + Math.random() * 35;

      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.045);

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(240, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this._sfxGain);

      osc.start(now);
      osc.stop(now + 0.055);
    }

    /** 楼梯间回声脚步：清脆混凝土踏步 + 两级衰减回声（+95ms 45%、+195ms 22%） */
    _sfxStepEcho() {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const baseFreq = 148 + Math.random() * 34;

      const triggerTap = (delay, volScale, cutoff) => {
        const t = now + delay;

        // 1. 混凝土鞋底短促敲击体
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(baseFreq, t);
        osc.frequency.exponentialRampToValueAtTime(64, t + 0.042);

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(cutoff, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.125 * volScale, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this._sfxGain);
        osc.start(t);
        osc.stop(t + 0.055);

        // 2. 轻微石面沙砾高频点击瞬态
        if (this._pinkNoiseBuffer) {
          const noise = ctx.createBufferSource();
          noise.buffer = this._pinkNoiseBuffer;

          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(Math.min(1350, cutoff * 1.4), t);
          bp.Q.setValueAtTime(1.6, t);

          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.0001, t);
          nGain.gain.linearRampToValueAtTime(0.085 * volScale, t + 0.003);
          nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

          noise.connect(bp);
          bp.connect(nGain);
          nGain.connect(this._sfxGain);
          noise.start(t, Math.random() * 1.1, 0.04);
        }
      };

      // 直达踏步 + 两级混凝土井道拍击回声
      triggerTap(0.0, 1.0, 760);
      triggerTap(0.095, 0.45, 520);
      triggerTap(0.195, 0.22, 360);
    }

    /** 敲玻璃提示音：3 下轻柔有节奏的指节叩击（0ms / +165ms / +340ms，~420Hz 共振） */
    _sfxKnock() {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const offsets = [0.0, 0.165, 0.34];
      const vols = [0.95, 1.0, 0.86];

      for (let i = 0; i < offsets.length; i++) {
        const t = now + offsets[i];
        const v = vols[i];
        const freq = 420 + (i === 1 ? 14 : i === 2 ? -12 : 0) + (Math.random() - 0.5) * 16;

        // 1. 玻璃面板中频共振正弦/三角体
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.78, t + 0.052);

        const oGain = ctx.createGain();
        oGain.gain.setValueAtTime(0.0001, t);
        oGain.gain.linearRampToValueAtTime(0.16 * v, t + 0.004);
        oGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.058);

        osc.connect(oGain);
        oGain.connect(this._sfxGain);
        osc.start(t);
        osc.stop(t + 0.065);

        // 2. 指节触玻璃的中频带通短促冲击
        if (this._pinkNoiseBuffer) {
          const noise = ctx.createBufferSource();
          noise.buffer = this._pinkNoiseBuffer;

          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(440, t);
          bp.Q.setValueAtTime(3.2, t);

          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.0001, t);
          nGain.gain.linearRampToValueAtTime(0.13 * v, t + 0.003);
          nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);

          noise.connect(bp);
          bp.connect(nGain);
          nGain.connect(this._sfxGain);
          noise.start(t, Math.random() * 1.2, 0.045);
        }
      }
    }

    /** 点击 / UI：清脆温和触感轻点（~25ms） */
    _sfxClick() {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.024);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

      osc.connect(gain);
      gain.connect(this._sfxGain);

      osc.start(now);
      osc.stop(now + 0.032);
    }

    /** 独白推进：轻柔纸页/木质翻动声（~42ms） */
    _sfxMonologue() {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      if (this._pinkNoiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this._pinkNoiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1100, now);
        bp.Q.setValueAtTime(1.8, now);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.001, now);
        nGain.gain.linearRampToValueAtTime(0.065, now + 0.006);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(this._sfxGain);

        noise.start(now, Math.random() * 1.2, 0.05);
      }

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.032);

      const oGain = ctx.createGain();
      oGain.gain.setValueAtTime(0.001, now);
      oGain.gain.linearRampToValueAtTime(0.04, now + 0.004);
      oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

      osc.connect(oGain);
      oGain.connect(this._sfxGain);
      osc.start(now);
      osc.stop(now + 0.04);
    }

    /** 窗帘：滤波布料摩擦滑动声（~180ms） */
    _sfxCurtain() {
      const ctx = this.ctx;
      if (!this._pinkNoiseBuffer) return;
      const now = ctx.currentTime;

      const noise = ctx.createBufferSource();
      noise.buffer = this._pinkNoiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(480, now);
      bp.frequency.linearRampToValueAtTime(920, now + 0.08);
      bp.frequency.linearRampToValueAtTime(380, now + 0.18);
      bp.Q.setValueAtTime(1.4, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.185);

      noise.connect(bp);
      bp.connect(gain);
      gain.connect(this._sfxGain);

      noise.start(now, Math.random() * 1.0, 0.2);
    }

    /** 断电：420Hz -> 38Hz 下坠断电音（0.55s）+ 瞬态电火花爆裂 */
    _sfxBlackout() {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 1. 瞬态电弧/跳闸脆响（~35ms）
      if (this._whiteNoiseBuffer) {
        const snap = ctx.createBufferSource();
        snap.buffer = this._whiteNoiseBuffer;

        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.setValueAtTime(1900, now);

        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(0.24, now);
        sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

        snap.connect(hp);
        hp.connect(sGain);
        sGain.connect(this._sfxGain);
        snap.start(now, 0, 0.05);
      }

      // 2. 锯齿波 + 正弦波协同下坠 420Hz -> 38Hz（0.55s）
      const saw = ctx.createOscillator();
      saw.type = "sawtooth";
      saw.frequency.setValueAtTime(420, now);
      saw.frequency.exponentialRampToValueAtTime(38, now + 0.55);

      const sub = ctx.createOscillator();
      sub.type = "sine";
      sub.frequency.setValueAtTime(210, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.55);

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1200, now);
      lp.frequency.exponentialRampToValueAtTime(140, now + 0.55);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

      saw.connect(lp);
      sub.connect(lp);
      lp.connect(gain);
      gain.connect(this._sfxGain);

      saw.start(now);
      sub.start(now);
      saw.stop(now + 0.6);
      sub.stop(now + 0.6);
    }

    /** 开罐头：短促金属刮擦与拉环脆响（~80ms） */
    _sfxCanOpen() {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 金属拉环瞬态高音
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1820, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.055);

      const oGain = ctx.createGain();
      oGain.gain.setValueAtTime(0.001, now);
      oGain.gain.linearRampToValueAtTime(0.11, now + 0.005);
      oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      osc.connect(oGain);
      oGain.connect(this._sfxGain);
      osc.start(now);
      osc.stop(now + 0.075);

      // 金属摩擦高频噪声
      if (this._whiteNoiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this._whiteNoiseBuffer;

        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.setValueAtTime(2400, now);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.001, now);
        nGain.gain.linearRampToValueAtTime(0.09, now + 0.012);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.082);

        noise.connect(hp);
        hp.connect(nGain);
        nGain.connect(this._sfxGain);
        noise.start(now, Math.random() * 1.0, 0.09);
      }
    }

    /** 火柴：清脆高通擦燃 + 轻柔火焰蓬燃（~220ms） */
    _sfxMatch() {
      const ctx = this.ctx;
      if (!this._whiteNoiseBuffer || !this._pinkNoiseBuffer) return;
      const now = ctx.currentTime;

      // 1. 磷头擦燃（0~55ms）
      const strike = ctx.createBufferSource();
      strike.buffer = this._whiteNoiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(2600, now);

      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.14, now + 0.008);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      strike.connect(hp);
      hp.connect(sGain);
      sGain.connect(this._sfxGain);
      strike.start(now, 0.1, 0.07);

      // 2. 火焰蓬燃低中频呼声（35~225ms）
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = this._pinkNoiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(320, now + 0.03);
      bp.frequency.linearRampToValueAtTime(780, now + 0.11);
      bp.frequency.linearRampToValueAtTime(290, now + 0.22);
      bp.Q.setValueAtTime(1.1, now + 0.03);

      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.0001, now + 0.03);
      wGain.gain.linearRampToValueAtTime(0.16, now + 0.095);
      wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.225);

      whoosh.connect(bp);
      bp.connect(wGain);
      wGain.connect(this._sfxGain);
      whoosh.start(now + 0.03, Math.random() * 0.8, 0.21);
    }

    /** 机械门锁：两段式厚重黄铜锁舌咬合声（~160ms） */
    _sfxLockTurn() {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const strikePart = (offset, startFreq, endFreq, vol) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(startFreq, t);
        osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.065);

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(780, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this._sfxGain);

        osc.start(t);
        osc.stop(t + 0.085);
      };

      // 第一段：锁芯拨动；第二段：厚重锁舌弹回
      strikePart(0.0, 240, 105, 0.16);
      strikePart(0.078, 165, 68, 0.22);
    }

    /** 开门：低沉木门门闩弹开与轻微木轴共鸣（~180ms） */
    _sfxDoor() {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 门闩轻响
      const latch = ctx.createOscillator();
      latch.type = "triangle";
      latch.frequency.setValueAtTime(260, now);
      latch.frequency.exponentialRampToValueAtTime(95, now + 0.045);

      const lGain = ctx.createGain();
      lGain.gain.setValueAtTime(0.001, now);
      lGain.gain.linearRampToValueAtTime(0.14, now + 0.005);
      lGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      latch.connect(lGain);
      lGain.connect(this._sfxGain);
      latch.start(now);
      latch.stop(now + 0.055);

      // 低沉木门推动共鸣
      const creak = ctx.createOscillator();
      creak.type = "sawtooth";
      creak.frequency.setValueAtTime(112, now + 0.03);
      creak.frequency.linearRampToValueAtTime(158, now + 0.11);
      creak.frequency.linearRampToValueAtTime(92, now + 0.18);

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(320, now + 0.03);
      bp.Q.setValueAtTime(2.4, now + 0.03);

      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, now + 0.03);
      cGain.gain.linearRampToValueAtTime(0.095, now + 0.075);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.185);

      creak.connect(bp);
      bp.connect(cGain);
      cGain.connect(this._sfxGain);

      creak.start(now + 0.03);
      creak.stop(now + 0.195);
    }
  }

  G.AudioEngine = AudioEngine;
})(window.G = window.G || {});
