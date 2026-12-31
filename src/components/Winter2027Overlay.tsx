'use client';

import React, { useMemo } from 'react';

const WINTER_2027_EXPIRES_AT = new Date('2027-01-05T23:59:59+02:00').getTime();

const SNOWFLAKES = [
    { left: '4%', size: 4, duration: 14, delay: 0, opacity: 0.24 },
    { left: '10%', size: 6, duration: 18, delay: -4, opacity: 0.20 },
    { left: '16%', size: 3, duration: 13, delay: -9, opacity: 0.26 },
    { left: '22%', size: 5, duration: 16, delay: -2, opacity: 0.22 },
    { left: '28%', size: 4, duration: 19, delay: -7, opacity: 0.18 },
    { left: '34%', size: 6, duration: 15, delay: -11, opacity: 0.24 },
    { left: '40%', size: 3, duration: 17, delay: -3, opacity: 0.25 },
    { left: '46%', size: 5, duration: 14, delay: -8, opacity: 0.20 },
    { left: '52%', size: 4, duration: 20, delay: -5, opacity: 0.22 },
    { left: '58%', size: 6, duration: 16, delay: -12, opacity: 0.19 },
    { left: '64%', size: 3, duration: 13, delay: -1, opacity: 0.26 },
    { left: '70%', size: 5, duration: 18, delay: -6, opacity: 0.21 },
    { left: '76%', size: 4, duration: 15, delay: -10, opacity: 0.24 },
    { left: '82%', size: 6, duration: 19, delay: -3, opacity: 0.18 },
    { left: '88%', size: 3, duration: 14, delay: -8, opacity: 0.25 },
    { left: '93%', size: 5, duration: 17, delay: -4, opacity: 0.22 },
    { left: '97%', size: 4, duration: 16, delay: -11, opacity: 0.20 },
    { left: '13%', size: 4, duration: 21, delay: -13, opacity: 0.18 }
];

export function isWinter2027Active(): boolean {
    return Date.now() <= WINTER_2027_EXPIRES_AT;
}

export default function Winter2027Overlay({ variant = 'dark' }: { variant?: 'dark' | 'light' }) {
    const active = useMemo(() => isWinter2027Active(), []);
    if (!active) return null;

    const isLight = variant === 'light';
    const flakeColor = isLight ? '#7dd3fc' : '#e0f2fe';
    const watermarkClass = isLight ? 'text-sky-600' : 'text-sky-200';
    const flakesToRender = isLight ? SNOWFLAKES.slice(0, 14) : SNOWFLAKES;

    return (
        <>
            <style>{`
                @keyframes sarhWinterFall {
                    0% { transform: translate3d(0, -10vh, 0); }
                    100% { transform: translate3d(12px, 110vh, 0); }
                }
                .sarh-winter-flake {
                    position: fixed;
                    top: -10px;
                    border-radius: 9999px;
                    pointer-events: none;
                    will-change: transform;
                    animation-name: sarhWinterFall;
                    animation-timing-function: linear;
                    animation-iteration-count: infinite;
                }
                .winter-2027-active .rounded-2xl {
                    border-top-color: ${isLight ? 'rgba(186, 230, 253, 0.85)' : 'rgba(186, 230, 253, 0.32)'};
                    box-shadow: inset 0 2px 6px ${isLight ? 'rgba(186, 230, 253, 0.35)' : 'rgba(186, 230, 253, 0.08)'};
                }
            `}</style>
            <div
                aria-hidden="true"
                className="fixed inset-0 overflow-hidden pointer-events-none select-none"
                style={{ zIndex: 0 }}
            >
                <div
                    className={`absolute inset-0 flex items-center justify-center font-black tracking-widest ${watermarkClass}`}
                    style={{ fontSize: 'clamp(7rem, 22vw, 18rem)', opacity: isLight ? 0.05 : 0.045 }}
                >
                    2027
                </div>
                {flakesToRender.map((f, idx) => (
                    <span
                        key={idx}
                        className="sarh-winter-flake"
                        style={{
                            left: f.left,
                            width: `${f.size}px`,
                            height: `${f.size}px`,
                            background: flakeColor,
                            opacity: isLight ? Math.min(f.opacity + 0.14, 0.4) : f.opacity,
                            animationDuration: `${f.duration}s`,
                            animationDelay: `${f.delay}s`
                        }}
                    />
                ))}
            </div>
        </>
    );
}
