import React, { useId } from 'react';
import Link from 'next/link';

export interface SarhIconProps {
    size?: number;
    tone?: 'color' | 'white' | 'mono';
    className?: string;
}

export const SarhIcon: React.FC<SarhIconProps> = ({
    size = 40,
    tone = 'color',
    className = '',
}) => {
    const uid = useId().replace(/:/g, '');
    const bodyGradId = `sarh-body-${uid}`;
    const crownGradId = `sarh-crown-${uid}`;

    const bodyFill =
        tone === 'white'
            ? '#FFFFFF'
            : tone === 'mono'
              ? '#0F172A'
              : `url(#${bodyGradId})`;

    const crownFill =
        tone === 'white'
            ? '#FFFFFF'
            : tone === 'mono'
              ? '#0F172A'
              : `url(#${crownGradId})`;

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 128 128"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="شعار صَرْح"
            className={className}
        >
            {tone === 'color' && (
                <defs>
                    <linearGradient
                        id={bodyGradId}
                        x1="26"
                        y1="24"
                        x2="102"
                        y2="120"
                        gradientUnits="userSpaceOnUse"
                    >
                        <stop offset="0%" stopColor="#A78BFA" />
                        <stop offset="42%" stopColor="#7C3AED" />
                        <stop offset="100%" stopColor="#4338CA" />
                    </linearGradient>
                    <linearGradient
                        id={crownGradId}
                        x1="54"
                        y1="28"
                        x2="74"
                        y2="8"
                        gradientUnits="userSpaceOnUse"
                    >
                        <stop offset="0%" stopColor="#10B981" />
                        <stop offset="100%" stopColor="#34D399" />
                    </linearGradient>
                </defs>
            )}
            <g>
                <polygon points="54,18 74,8 74,18 54,28" fill={crownFill} />
                <polygon points="26,48 46,38 46,70 26,60" fill={bodyFill} />
                <polygon points="26,69 46,79 46,111 26,101" fill={bodyFill} />
                <polygon
                    points="54,34 74,24 74,64 102,78 102,101 82,111 82,88 54,74"
                    fill={bodyFill}
                />
                <polygon points="82,28 102,38 102,69 82,59" fill={bodyFill} />
                <polygon points="54,83 74,93 74,115 64,120 54,115" fill={bodyFill} />
            </g>
        </svg>
    );
};

export interface LogoProps {
    size?: number;
    variant?: 'master' | 'lounge';
    tone?: 'color' | 'white' | 'mono';
    showText?: boolean;
    subtitle?: string;
    href?: string | null;
    className?: string;
}

export const Logo: React.FC<LogoProps> = ({
    size = 40,
    variant = 'master',
    tone = 'color',
    showText = true,
    subtitle,
    href = '/',
    className = '',
}) => {
    const iconInnerSize = Math.round(size * 0.78);
    const textColor = tone === 'mono' ? 'text-slate-900' : 'text-white';

    const content = (
        <div className={`inline-flex items-center gap-3 select-none ${className}`}>
            <div
                className="relative flex items-center justify-center shrink-0 rounded-2xl bg-slate-900/90 border border-violet-500/35 shadow-lg shadow-violet-600/20"
                style={{ width: size, height: size }}
            >
                <SarhIcon size={iconInnerSize} tone={tone} />
            </div>
            {showText && (
                <div className="leading-tight">
                    <div className="flex items-center gap-2">
                        <span className={`text-lg font-black tracking-wide font-sans ${textColor}`}>
                            صَرْح
                        </span>
                        {variant === 'lounge' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase bg-violet-500/10 border border-violet-500/40 text-emerald-400 font-mono">
                                LOUNGE
                            </span>
                        )}
                    </div>
                    {subtitle && (
                        <span className="text-[10px] text-violet-400 font-mono block mt-0.5">
                            {subtitle}
                        </span>
                    )}
                </div>
            )}
        </div>
    );

    if (href) {
        return (
            <Link href={href} className="inline-flex items-center hover:opacity-95 transition-opacity">
                {content}
            </Link>
        );
    }

    return content;
};
