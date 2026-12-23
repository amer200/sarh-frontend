// src/lib/sarhGoFeedback.ts
let sharedAudioCtx: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
    if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
};

export type GoSfxType = 'tap' | 'accept' | 'boost' | 'success';

export const playGoSfx = (type: GoSfxType = 'tap') => {
    if (typeof window === 'undefined') return;
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            if (type === 'tap') navigator.vibrate(15);
            else if (type === 'boost') navigator.vibrate([30, 40, 50]);
            else if (type === 'accept') navigator.vibrate([60, 60, 120]);
            else if (type === 'success') navigator.vibrate([50, 50, 50, 50, 150]);
        }

        const ctx = getAudioContext();
        if (!ctx) return;

        const patterns: Record<GoSfxType, { freqs: number[]; dur: number; gap: number; vol: number }> = {
            tap: { freqs: [520], dur: 0.045, gap: 0.04, vol: 0.14 },
            boost: { freqs: [587, 880, 1175], dur: 0.09, gap: 0.08, vol: 0.28 },
            accept: { freqs: [659, 880, 1318], dur: 0.12, gap: 0.11, vol: 0.32 },
            success: { freqs: [523, 659, 784, 1046], dur: 0.12, gap: 0.1, vol: 0.34 }
        };

        const p = patterns[type];
        p.freqs.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type === 'tap' ? 'sine' : 'triangle';
            osc.frequency.value = freq;
            const start = ctx.currentTime + idx * p.gap;
            gain.gain.setValueAtTime(0.001, start);
            gain.gain.exponentialRampToValueAtTime(p.vol, start + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.001, start + p.dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + p.dur + 0.01);
        });
    } catch {
        // ignore audio errors
    }
};

export const triggerMiniConfetti = () => {
    if (typeof document === 'undefined') return;
    const colors = ['#F59E0B', '#10B981', '#38BDF8', '#F43F5E', '#FFFFFF'];
    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;';
    document.body.appendChild(container);

    for (let i = 0; i < 26; i++) {
        const dot = document.createElement('span');
        const left = 15 + Math.random() * 70;
        const delay = Math.random() * 0.25;
        const size = 6 + Math.random() * 6;
        const color = colors[i % colors.length];
        dot.style.cssText = `position:absolute;top:-12px;left:${left}%;width:${size}px;height:${size}px;background:${color};border-radius:${i % 2 === 0 ? '50%' : '2px'};animation:goConfettiFall 1.15s ease-out ${delay}s forwards;`;
        container.appendChild(dot);
    }

    setTimeout(() => {
        container.remove();
    }, 1600);
};
