// ============================================================
// 音效引擎（Web Audio API 合成音）
// ============================================================

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

// 恢复 AudioContext（在用户点击后调用）
export function resumeAudio() {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

/** 正弦/三角/方波振荡器音调 */
function tone(
  freq: number,
  dur: number,
  type: OscillatorType = 'sine',
  vol = 0.3,
  delay = 0,
) {
  const ctx = getCtx();
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.start(t);
  osc.stop(t + dur + 0.01);
}

/** 白噪声短脉冲（模拟牌面打击音） */
function burst(dur: number, vol = 0.1, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const size = Math.ceil(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  src.connect(gain);
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.start(t);
}

export const SFX = {
  /** 打牌：噪声+高频短音，清脆点击感 */
  discard() {
    burst(0.04, 0.1);
    tone(850, 0.06, 'square', 0.07);
  },

  /** 摸牌：轻柔短音 */
  draw() {
    burst(0.025, 0.06);
    tone(520, 0.05, 'triangle', 0.05);
  },

  /** 碰牌：双音符撞击 */
  pon() {
    burst(0.05, 0.1);
    tone(700, 0.09, 'triangle', 0.18);
    tone(900, 0.07, 'triangle', 0.12, 0.07);
  },

  /** 吃牌 */
  chi() {
    burst(0.05, 0.08);
    tone(600, 0.09, 'triangle', 0.14);
    tone(760, 0.07, 'triangle', 0.1, 0.07);
  },

  /** 杠牌：三音符，更厚重 */
  kan() {
    burst(0.07, 0.12);
    tone(500, 0.1, 'triangle', 0.2);
    tone(700, 0.09, 'triangle', 0.16, 0.07);
    tone(900, 0.07, 'triangle', 0.12, 0.13);
  },

  /** 立直：上升三音，戏剧感 */
  riichi() {
    tone(880, 0.13, 'sine', 0.35);
    tone(1100, 0.18, 'sine', 0.3, 0.12);
    tone(1320, 0.28, 'sine', 0.28, 0.25);
  },

  /** 自摸和牌：上行大三和弦 */
  tsumo() {
    tone(523, 0.12, 'sine', 0.35);
    tone(659, 0.12, 'sine', 0.35, 0.12);
    tone(784, 0.12, 'sine', 0.35, 0.24);
    tone(1047, 0.38, 'sine', 0.45, 0.36);
  },

  /** 荣和：略带紧张的上行和弦 */
  ron() {
    tone(440, 0.1, 'sine', 0.4);
    tone(554, 0.1, 'sine', 0.35, 0.1);
    tone(659, 0.1, 'sine', 0.35, 0.2);
    tone(880, 0.4, 'sine', 0.45, 0.3);
  },

  /** 流局：两声低沉下行音 */
  ryuukyoku() {
    tone(300, 0.5, 'sine', 0.2);
    tone(250, 0.5, 'sine', 0.15, 0.35);
  },
};
