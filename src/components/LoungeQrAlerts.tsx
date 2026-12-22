'use client';

import React, { useEffect, useState, useRef } from 'react';
import { BellRing, Check, X, Volume2, VolumeX, QrCode, Printer } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import api from '@/lib/api';

interface QrRequestItem {
    name: string;
    price: number;
    qty: number;
}

interface PendingQrRequest {
    _id: string;
    roomName: string;
    type: 'order' | 'waiter' | 'bill' | 'controller' | 'message';
    items: QrRequestItem[];
    message?: string;
    createdAt: string;
}

const TYPE_LABELS: Record<string, string> = {
    order: '🛒 طلب منيو',
    waiter: '🔔 نداء ويتر',
    bill: '🧾 طلب الحساب',
    controller: '🎮 دراع تاني',
    message: '💬 رسالة من الغرفة'
};

function playRingTone() {
    try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        [0, 0.22].forEach((offset) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, now + offset);
            gain.gain.setValueAtTime(0.18, now + offset);
            gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + offset);
            osc.stop(now + offset + 0.19);
        });
    } catch {
        // autoplay may require prior interaction
    }
}

export function LoungeQrAlerts({ onAccepted }: { onAccepted?: () => void }) {
    const [requests, setRequests] = useState<PendingQrRequest[]>([]);
    const [muted, setMuted] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const mutedRef = useRef(muted);
    mutedRef.current = muted;

    const fetchPending = async () => {
        try {
            const res = await api.get('/lounge/qr-requests/pending');
            const list: PendingQrRequest[] = res.data?.data || [];
            setRequests(list);
            if (list.length > 0 && !mutedRef.current) {
                playRingTone();
            }
        } catch {
            // ignore silently when offline
        }
    };

    useEffect(() => {
        fetchPending();
        const timer = setInterval(fetchPending, 5000);
        return () => clearInterval(timer);
    }, []);

    const handleRespond = async (id: string, action: 'accept' | 'reject') => {
        setBusyId(id);
        try {
            await api.patch(`/lounge/qr-requests/${id}/respond`, { action });
            setRequests((prev) => prev.filter((r) => r._id !== id));
            if (action === 'accept' && onAccepted) {
                onAccepted();
            }
        } finally {
            setBusyId(null);
        }
    };

    if (requests.length === 0) return null;

    return (
        <div className="fixed bottom-4 left-4 z-50 w-full max-w-sm space-y-2.5" dir="rtl">
            <div className="flex items-center justify-between bg-amber-500 text-slate-950 px-3.5 py-2 rounded-xl font-black text-xs shadow-xl">
                <span className="flex items-center gap-1.5">
                    <BellRing size={15} className="animate-bounce" /> طلبات QR معلّقة ({requests.length})
                </span>
                <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="p-1 rounded-lg bg-slate-950/15 hover:bg-slate-950/25"
                    title={muted ? 'تشغيل الرنة' : 'كتم الرنة'}
                >
                    {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
            </div>

            {requests.map((req) => (
                <div
                    key={req._id}
                    className="bg-slate-900 border-2 border-amber-500/70 rounded-2xl p-3.5 shadow-2xl space-y-2.5 text-xs"
                >
                    <div className="flex items-center justify-between">
                        <span className="font-black text-white text-sm">{req.roomName}</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-bold">
                            {TYPE_LABELS[req.type] || req.type}
                        </span>
                    </div>

                    {req.items?.length > 0 && (
                        <ul className="bg-slate-950/70 rounded-xl p-2 space-y-1 text-slate-200">
                            {req.items.map((item, idx) => (
                                <li key={idx} className="flex justify-between">
                                    <span>{item.name} × {item.qty}</span>
                                    <span className="font-mono text-emerald-400">{item.price * item.qty} ج.م</span>
                                </li>
                            ))}
                        </ul>
                    )}

                    {req.message && (
                        <p className="bg-slate-950/70 rounded-xl p-2 text-slate-200">«{req.message}»</p>
                    )}

                    <div className="flex gap-2">
                        <button
                            type="button"
                            disabled={busyId === req._id}
                            onClick={() => handleRespond(req._id, 'accept')}
                            className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1"
                        >
                            <Check size={14} /> قبول
                        </button>
                        <button
                            type="button"
                            disabled={busyId === req._id}
                            onClick={() => handleRespond(req._id, 'reject')}
                            className="flex-1 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1"
                        >
                            <X size={14} /> رفض
                        </button>
                    </div>
                </div>
            ))}
        </div>
    );
}

export function RoomQrGalleryButton({ rooms }: { rooms: Array<{ _id: string; name: string; qrToken?: string }> }) {
    const [open, setOpen] = useState(false);
    const [tokens, setTokens] = useState<Record<string, string>>({});
    const [subdomain, setSubdomain] = useState('');

    const handleOpen = async () => {
        setOpen(true);
        const sub = localStorage.getItem('sarh_tenant_subdomain') || '';
        setSubdomain(sub);
        const map: Record<string, string> = {};
        for (const r of rooms) {
            if (r.qrToken) {
                map[r._id] = r.qrToken;
            } else {
                try {
                    const res = await api.post(`/lounge/rooms/${r._id}/qr-token`);
                    if (res.data?.data?.qrToken) map[r._id] = res.data.data.qrToken;
                } catch {
                    // ignore
                }
            }
        }
        setTokens(map);
    };

    const origin = typeof window !== 'undefined' ? window.location.origin : '';

    return (
        <>
            <button
                type="button"
                onClick={handleOpen}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white"
            >
                <QrCode size={15} className="text-emerald-400" /> QR الغرف
            </button>

            {open && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" dir="rtl">
                    <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-3xl max-h-[85vh] overflow-y-auto p-6 space-y-5">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                            <h3 className="text-base font-black text-white flex items-center gap-2">
                                <QrCode size={18} className="text-emerald-400" /> أكواد QR الغرف والترابيزات
                            </h3>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => window.print()}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                                >
                                    <Printer size={14} /> طباعة
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                            {rooms.map((r) => {
                                const tok = tokens[r._id] || r.qrToken;
                                const url = tok && subdomain ? `${origin}/qr/${subdomain}/${tok}` : '';
                                return (
                                    <div key={r._id} className="bg-white text-slate-950 rounded-2xl p-4 flex flex-col items-center gap-2 text-center">
                                        <div className="font-black text-sm">{r.name}</div>
                                        {url ? (
                                            <QRCodeCanvas value={url} size={140} />
                                        ) : (
                                            <div className="h-[140px] flex items-center text-xs text-slate-500">جاري التوليد...</div>
                                        )}
                                        <div className="text-[10px] text-slate-600 font-bold">امسح الكود للطلب أو نداء الكاشير</div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
