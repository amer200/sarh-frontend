'use client';

import React, { useEffect, useState } from 'react';

const WINTER_2027_EXPIRES_AT = new Date('2027-01-05T23:59:59+02:00').getTime();

const SNOWFLAKES = [
    { left: '3%', size: 13, duration: 11, delay: 0, opacity: 0.82 },
    { left: '9%', size: 16, duration: 15, delay: -3, opacity: 0.75 },
    { left: '15%', size: 10, duration: 10, delay: -7, opacity: 0.85 },
    { left: '21%', size: 14, duration: 13, delay: -2, opacity: 0.78 },
    { left: '27%', size: 12, duration: 16, delay: -6, opacity: 0.72 },
    { left: '33%', size: 17, duration: 12, delay: -9, opacity: 0.80 },
    { left: '39%', size: 11, duration: 14, delay: -4, opacity: 0.84 },
    { left: '45%', size: 15, duration: 11, delay: -8, opacity: 0.76 },
    { left: '51%', size: 12, duration: 17, delay: -5, opacity: 0.78 },
    { left: '57%', size: 16, duration: 13, delay: -10, opacity: 0.74 },
    { left: '63%', size: 10, duration: 10, delay: -1, opacity: 0.86 },
    { left: '69%', size: 14, duration: 15, delay: -6, opacity: 0.78 },
    { left: '75%', size: 12, duration: 12, delay: -9, opacity: 0.82 },
    { left: '81%', size: 17, duration: 16, delay: -3, opacity: 0.72 },
    { left: '87%', size: 11, duration: 11, delay: -7, opacity: 0.85 },
    { left: '92%', size: 15, duration: 14, delay: -4, opacity: 0.78 },
    { left: '96%', size: 13, duration: 13, delay: -8, opacity: 0.80 }
];

const CARD_SNOW_SVG_DARK =
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 16' preserveAspectRatio='none'%3E%3Cpath d='M0,0 L240,0 L240,7 C228,11 222,4 212,9 C202,14 196,5 184,8 C172,11 168,15 162,7 C154,12 142,5 130,9 C118,13 112,6 100,10 C88,14 82,4 70,8 C58,12 50,15 44,7 C34,11 22,5 12,9 C6,11 2,8 0,7 Z' fill='%23e0f2fe' fill-opacity='0.88'/%3E%3Cpath d='M0,0 L240,0 L240,4 C220,7 200,3 180,6 C160,9 140,3 120,6 C100,9 80,3 60,6 C40,9 20,3 0,5 Z' fill='%23ffffff' fill-opacity='0.95'/%3E%3C/svg%3E\")";

const CARD_SNOW_SVG_LIGHT =
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 16' preserveAspectRatio='none'%3E%3Cpath d='M0,0 L240,0 L240,7 C228,11 222,4 212,9 C202,14 196,5 184,8 C172,11 168,15 162,7 C154,12 142,5 130,9 C118,13 112,6 100,10 C88,14 82,4 70,8 C58,12 50,15 44,7 C34,11 22,5 12,9 C6,11 2,8 0,7 Z' fill='%237dd3fc' fill-opacity='0.78'/%3E%3Cpath d='M0,0 L240,0 L240,4 C220,7 200,3 180,6 C160,9 140,3 120,6 C100,9 80,3 60,6 C40,9 20,3 0,5 Z' fill='%23bae6fd' fill-opacity='0.92'/%3E%3C/svg%3E\")";

export default function Winter2027Overlay({ variant = 'dark' }: { variant?: 'dark' | 'light' }) {
    const [active, setActive] = useState(false);

    useEffect(() => {
        const isActive = Date.now() <= WINTER_2027_EXPIRES_AT;
        setActive(isActive);
        if (!isActive) return;
        document.body.classList.add('winter-2027-active');
        return () => {
            document.body.classList.remove('winter-2027-active');
        };
    }, []);

    if (!active) return null;

    const isLight = variant === 'light';
    const flakeColor = isLight ? '#0284c7' : '#e0f2fe';
    const cornerMain = isLight ? '#bae6fd' : '#ffffff';
    const cornerShade = isLight ? '#38bdf8' : '#7dd3fc';
    const cardSnowBg = isLight ? CARD_SNOW_SVG_LIGHT : CARD_SNOW_SVG_DARK;
    const flakesToRender = isLight ? SNOWFLAKES.slice(0, 14) : SNOWFLAKES;

    return (
        <>
            <style>{`
                @keyframes sarhWinterFall {
                    0% { transform: translate3d(0, -10vh, 0) rotate(0deg); }
                    50% { transform: translate3d(14px, 50vh, 0) rotate(180deg); }
                    100% { transform: translate3d(-8px, 110vh, 0) rotate(360deg); }
                }
                .sarh-winter-flake {
                    position: fixed;
                    top: -24px;
                    pointer-events: none;
                    user-select: none;
                    will-change: transform;
                    line-height: 1;
                    animation-name: sarhWinterFall;
                    animation-timing-function: linear;
                    animation-iteration-count: infinite;
                }
                .winter-2027-active .rounded-2xl,
                .winter-2027-active .rounded-3xl {
                    position: relative;
                    border-top: 2px solid ${isLight ? 'rgba(56, 189, 248, 0.7)' : 'rgba(224, 242, 254, 0.75)'};
                }
                .winter-2027-active .rounded-2xl::before,
                .winter-2027-active .rounded-3xl::before {
                    content: '';
                    position: absolute;
                    top: -2px;
                    left: 6px;
                    right: 6px;
                    height: 13px;
                    background-image: ${cardSnowBg};
                    background-size: 100% 100%;
                    background-repeat: no-repeat;
                    pointer-events: none;
                    z-index: 2;
                    border-top-left-radius: 14px;
                    border-top-right-radius: 14px;
                }
            `}</style>

            {/* علامة مائية جليدية 2027 في الخلفية (تحت الكروت والعدادات) */}
            <div
                aria-hidden="true"
                className="fixed inset-0 overflow-hidden pointer-events-none select-none flex items-center justify-center"
                style={{ zIndex: 0 }}
            >
                <div
                    className={`font-black tracking-widest ${isLight ? 'text-sky-700' : 'text-sky-200'}`}
                    style={{ fontSize: 'clamp(7rem, 22vw, 18rem)', opacity: isLight ? 0.07 : 0.09 }}
                >
                    2027
                </div>
            </div>

            {/* تلج الزوايا الـ 4 والندف فوق الخلفية وتحت المودالات (zIndex: 35) */}
            <div
                aria-hidden="true"
                className="fixed inset-0 overflow-hidden pointer-events-none select-none"
                style={{ zIndex: 35 }}
            >

                {/* زاوية أعلى اليسار: ثلج متراكم + أنياب جليد */}
                <svg className="fixed top-0 left-0 w-36 h-28 sm:w-52 sm:h-36" viewBox="0 0 200 130" fill="none">
                    <path d="M0,0 L200,0 C175,18 158,10 142,24 C128,36 118,16 102,28 C88,38 78,56 72,32 C58,42 46,66 38,38 C26,52 16,86 10,56 C5,74 2,96 0,115 Z" fill={cornerShade} fillOpacity="0.55" />
                    <path d="M0,0 L180,0 C158,14 142,6 126,18 C110,28 98,12 84,22 C68,32 58,48 52,26 C40,36 28,54 22,32 C14,44 6,68 0,88 Z" fill={cornerMain} fillOpacity="0.92" />
                </svg>

                {/* زاوية أعلى اليمين: ثلج متراكم + أنياب جليد */}
                <svg className="fixed top-0 right-0 w-36 h-28 sm:w-52 sm:h-36" viewBox="0 0 200 130" fill="none" style={{ transform: 'scaleX(-1)' }}>
                    <path d="M0,0 L200,0 C175,18 158,10 142,24 C128,36 118,16 102,28 C88,38 78,56 72,32 C58,42 46,66 38,38 C26,52 16,86 10,56 C5,74 2,96 0,115 Z" fill={cornerShade} fillOpacity="0.55" />
                    <path d="M0,0 L180,0 C158,14 142,6 126,18 C110,28 98,12 84,22 C68,32 58,48 52,26 C40,36 28,54 22,32 C14,44 6,68 0,88 Z" fill={cornerMain} fillOpacity="0.92" />
                </svg>

                {/* زاوية أسفل اليسار: تراكم ثلج قطبي */}
                <svg className="fixed bottom-0 left-0 w-40 h-20 sm:w-56 sm:h-28" viewBox="0 0 220 90" fill="none">
                    <path d="M0,90 L220,90 C190,74 162,78 134,64 C104,50 76,58 48,36 C28,20 12,18 0,8 Z" fill={cornerShade} fillOpacity="0.48" />
                    <path d="M0,90 L195,90 C168,78 140,82 114,70 C84,56 58,64 34,44 C18,32 8,30 0,22 Z" fill={cornerMain} fillOpacity="0.88" />
                </svg>

                {/* زاوية أسفل اليمين: تراكم ثلج قطبي */}
                <svg className="fixed bottom-0 right-0 w-40 h-20 sm:w-56 sm:h-28" viewBox="0 0 220 90" fill="none" style={{ transform: 'scaleX(-1)' }}>
                    <path d="M0,90 L220,90 C190,74 162,78 134,64 C104,50 76,58 48,36 C28,20 12,18 0,8 Z" fill={cornerShade} fillOpacity="0.48" />
                    <path d="M0,90 L195,90 C168,78 140,82 114,70 C84,56 58,64 34,44 C18,32 8,30 0,22 Z" fill={cornerMain} fillOpacity="0.88" />
                </svg>

                {/* ندف ثلج حقيقية متساقطة */}
                {flakesToRender.map((f, idx) => (
                    <span
                        key={idx}
                        className="sarh-winter-flake"
                        style={{
                            left: f.left,
                            fontSize: `${f.size}px`,
                            color: flakeColor,
                            opacity: f.opacity,
                            textShadow: isLight ? '0 0 4px rgba(255,255,255,0.9)' : '0 0 6px rgba(186,230,253,0.75)',
                            animationDuration: `${f.duration}s`,
                            animationDelay: `${f.delay}s`
                        }}
                    >
                        ❄
                    </span>
                ))}
            </div>
        </>
    );
}
