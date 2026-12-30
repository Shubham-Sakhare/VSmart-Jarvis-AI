import { useEffect, useRef } from 'react';
import { UI_THEME_HEX, type VsmartUiTheme } from '../services/uiTheme.ts';

interface HoloWaveformProps {
  audioRms: number;
  isListening: boolean;
  isSpeaking: boolean;
  isThinking: boolean;
  uiTheme?: VsmartUiTheme;
}

function hexToRgba(hex: number, alpha: number): string {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Crisp high-DPI 2D Canvas Sci-Fi Voice Waveform featuring three layered glowing
 * silk sine ribbons with raised-cosine edge tapering, mirrored micro-bars,
 * and traveling crest sparks synced smoothly to live audioRms and UI theme.
 */
export function HoloWaveform({
  audioRms,
  isListening,
  isSpeaking,
  isThinking,
  uiTheme = 'cyber_cyan',
}: HoloWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveRef = useRef({ audioRms, isListening, isSpeaking, isThinking, uiTheme });
  liveRef.current = { audioRms, isListening, isSpeaking, isThinking, uiTheme };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let smoothEnergy = 0.14;
    let phase = 0;
    let lastTs = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(120, Math.floor(parent.clientWidth));
      const h = Math.max(30, Math.floor(parent.clientHeight));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const drawRibbon = (
      w: number,
      midY: number,
      maxAmp: number,
      freq: number,
      phaseShift: number,
      harmonicWeight: number,
      strokeStyle: CanvasGradient | string,
      lineWidth: number,
      glowColor: string,
      glowBlur: number,
      fillAlpha?: string
    ) => {
      const steps = 76;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = t * w;
        // Raised-cosine envelope fades both left/right edges gracefully to zero
        const env = Math.pow(Math.sin(t * Math.PI), 1.35);
        const yOffset =
          (Math.sin(t * Math.PI * 2 * freq + phaseShift) * (1 - harmonicWeight) +
            Math.cos(t * Math.PI * 2 * (freq * 1.9 + 1.1) - phaseShift * 1.32) * harmonicWeight) *
          maxAmp *
          env;
        const y = midY + yOffset;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      if (fillAlpha) {
        ctx.save();
        ctx.lineTo(w, midY);
        ctx.lineTo(0, midY);
        ctx.closePath();
        ctx.fillStyle = fillAlpha;
        ctx.fill();
        ctx.restore();

        // Re-stroke curve cleanly on top
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const x = t * w;
          const env = Math.pow(Math.sin(t * Math.PI), 1.35);
          const yOffset =
            (Math.sin(t * Math.PI * 2 * freq + phaseShift) * (1 - harmonicWeight) +
              Math.cos(t * Math.PI * 2 * (freq * 1.9 + 1.1) - phaseShift * 1.32) * harmonicWeight) *
            maxAmp *
            env;
          const y = midY + yOffset;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }

      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = glowBlur;
      ctx.stroke();
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.08);
      lastTs = now;
      const st = liveRef.current;
      const palette = UI_THEME_HEX[st.uiTheme] ?? UI_THEME_HEX.cyber_cyan;

      const targetEnergy = st.isListening
        ? Math.min(1, 0.34 + st.audioRms * 12.5)
        : st.isSpeaking
          ? 0.58 + Math.abs(Math.sin(now * 0.0085)) * 0.36
          : st.isThinking
            ? 0.48 + Math.sin(now * 0.0045) * 0.14
            : 0.16;

      smoothEnergy += (targetEnergy - smoothEnergy) * (1 - Math.exp(-10 * dt));
      const speed = st.isSpeaking ? 7.2 : st.isThinking ? 5.2 : st.isListening ? 4.8 : 2.1;
      phase += dt * speed;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const midY = h * 0.5;
      const maxAmp = Math.max(4, (h * 0.42) * (0.34 + smoothEnergy * 0.72));

      ctx.clearRect(0, 0, w, h);

      // Subtle horizon baseline hairline with faded ends
      const baseGrad = ctx.createLinearGradient(0, 0, w, 0);
      baseGrad.addColorStop(0, hexToRgba(palette.primary, 0));
      baseGrad.addColorStop(0.5, hexToRgba(palette.primary, 0.22 + smoothEnergy * 0.2));
      baseGrad.addColorStop(1, hexToRgba(palette.accent, 0));
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, midY - 0.5, w, 1);

      // 19 subtle mirrored micro-equalizer bars tucked behind the flowing ribbons
      const barCount = 19;
      const barGap = w / (barCount + 2);
      for (let i = 0; i < barCount; i++) {
        const t = (i + 1) / (barCount + 1);
        const env = Math.pow(Math.sin(t * Math.PI), 1.6);
        const pulse =
          0.35 +
          0.65 * Math.abs(Math.sin(t * 9.5 + phase * 1.15) * 0.65 + Math.cos(t * 14 - phase * 0.9) * 0.35);
        const barH = Math.max(2, maxAmp * 1.38 * env * pulse);
        const bx = (i + 1.5) * barGap;
        ctx.fillStyle = hexToRgba(i % 2 === 0 ? palette.primary : palette.accent, 0.16 + smoothEnergy * 0.26);
        ctx.fillRect(bx - 1, midY - barH * 0.5, 2, barH);
      }

      const mainGrad = ctx.createLinearGradient(0, 0, w, 0);
      mainGrad.addColorStop(0, hexToRgba(palette.secondary, 0.05));
      mainGrad.addColorStop(0.22, hexToRgba(palette.primary, 0.95));
      mainGrad.addColorStop(0.5, hexToRgba(palette.spark, 1));
      mainGrad.addColorStop(0.78, hexToRgba(palette.accent, 0.95));
      mainGrad.addColorStop(1, hexToRgba(palette.secondary, 0.05));

      const altGrad = ctx.createLinearGradient(0, 0, w, 0);
      altGrad.addColorStop(0, hexToRgba(palette.accent, 0));
      altGrad.addColorStop(0.32, hexToRgba(palette.accent, 0.7));
      altGrad.addColorStop(0.68, hexToRgba(palette.primary, 0.7));
      altGrad.addColorStop(1, hexToRgba(palette.primary, 0));

      // Back aurora ribbon with translucent inner fill
      drawRibbon(
        w,
        midY,
        maxAmp * 0.92,
        2.3,
        -phase * 0.85 + 1.1,
        0.38,
        altGrad,
        1.5,
        hexToRgba(palette.accent, 0.75),
        8,
        hexToRgba(palette.primary, 0.08 + smoothEnergy * 0.08)
      );

      // Mid harmonic counter-wave
      drawRibbon(
        w,
        midY,
        maxAmp * 0.78,
        3.2,
        phase * 1.12 + 2.4,
        0.32,
        altGrad,
        1.35,
        hexToRgba(palette.secondary, 0.75),
        7
      );

      // Primary glowing hero ribbon
      drawRibbon(
        w,
        midY,
        maxAmp,
        2.6,
        phase,
        0.28,
        mainGrad,
        2.45,
        hexToRgba(palette.primary, 0.96),
        16
      );

      // Hot-white specular filament riding right along the hero crest
      const coreGrad = ctx.createLinearGradient(0, 0, w, 0);
      coreGrad.addColorStop(0, 'rgba(255,255,255,0)');
      coreGrad.addColorStop(0.28, 'rgba(255,255,255,0.70)');
      coreGrad.addColorStop(0.5, 'rgba(255,255,255,0.96)');
      coreGrad.addColorStop(0.72, 'rgba(255,255,255,0.70)');
      coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
      drawRibbon(w, midY, maxAmp, 2.6, phase, 0.28, coreGrad, 1.05, hexToRgba(palette.primary, 0.72), 6);

      // Traveling plasma sparkle beads gliding along the hero wave
      const sparkCount = st.isListening || st.isSpeaking || st.isThinking ? 3 : 2;
      for (let i = 0; i < sparkCount; i++) {
        const t = ((now * 0.00028 * (i === 0 ? 1 : 0.74) + i * 0.37) % 0.84) + 0.08;
        const env = Math.pow(Math.sin(t * Math.PI), 1.35);
        const yOff =
          (Math.sin(t * Math.PI * 2 * 2.6 + phase) * 0.72 +
            Math.cos(t * Math.PI * 2 * (2.6 * 1.9 + 1.1) - phase * 1.32) * 0.28) *
          maxAmp *
          env;
        const sx = t * w;
        const sy = midY + yOff;
        const r = 2.0 + smoothEnergy * 1.45;
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = hexToRgba(i % 2 === 0 ? palette.primary : palette.accent, 1);
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, []);

  return (
    <div
      data-testid="holo-live-waveform"
      className="h-10 sm:h-11 w-full relative flex items-center justify-center overflow-hidden rounded-lg"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
