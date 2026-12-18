'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import api from '@/lib/api';
import { Users, UserPlus, Trash2, Power, KeyRound, Loader2, Check, X } from 'lucide-react';

interface StaffMember {
    _id: string;
    name: string;
    phone: string;
    email: string;
    isActive: boolean;
    createdAt?: string;
}

interface LoungeStaffPanelProps {
    onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export default function LoungeStaffPanel({ onNotify }: LoungeStaffPanelProps) {
    const [staff, setStaff] = useState<StaffMember[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');

    const [resettingId, setResettingId] = useState<string | null>(null);
    const [newPassword, setNewPassword] = useState('');

    const onNotifyRef = useRef(onNotify);
    useEffect(() => {
        onNotifyRef.current = onNotify;
    }, [onNotify]);

    const fetchStaff = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get('/lounge/staff');
            setStaff(Array.isArray(res.data?.data) ? res.data.data : []);
        } catch (err: any) {
            onNotifyRef.current(err?.response?.data?.error || 'فشل تحميل قائمة الكاشيرية', 'error');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchStaff();
    }, [fetchStaff]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !phone.trim() || password.length < 4) {
            onNotify('يرجى إدخال الاسم ورقم الموبايل وكلمة مرور (4 أحرف على الأقل)', 'error');
            return;
        }
        setSubmitting(true);
        try {
            await api.post('/lounge/staff', {
                name: name.trim(),
                phone: phone.trim(),
                password
            });
            setName('');
            setPhone('');
            setPassword('');
            onNotify('تم إضافة حساب الكاشير بنجاح — يمكنه الدخول الآن برقم موبايله', 'success');
            await fetchStaff();
        } catch (err: any) {
            onNotify(err?.response?.data?.error || 'فشل إضافة الكاشير', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleToggleActive = async (member: StaffMember) => {
        try {
            await api.patch(`/lounge/staff/${member._id}`, { isActive: !member.isActive });
            onNotify(
                member.isActive ? `تم إيقاف حساب الكاشير «${member.name}»` : `تم تفعيل حساب الكاشير «${member.name}»`,
                'success'
            );
            await fetchStaff();
        } catch (err: any) {
            onNotify(err?.response?.data?.error || 'فشل تحديث حالة الكاشير', 'error');
        }
    };

    const handleResetPassword = async (id: string) => {
        if (newPassword.trim().length < 4) {
            onNotify('كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل', 'error');
            return;
        }
        try {
            await api.patch(`/lounge/staff/${id}`, { password: newPassword.trim() });
            setResettingId(null);
            setNewPassword('');
            onNotify('تم تغيير كلمة مرور الكاشير بنجاح', 'success');
        } catch (err: any) {
            onNotify(err?.response?.data?.error || 'فشل تغيير كلمة المرور', 'error');
        }
    };

    const handleDelete = async (member: StaffMember) => {
        try {
            await api.delete(`/lounge/staff/${member._id}`);
            onNotify(`تم حذف حساب الكاشير «${member.name}»`, 'success');
            await fetchStaff();
        } catch (err: any) {
            onNotify(err?.response?.data?.error || 'فشل حذف حساب الكاشير', 'error');
        }
    };

    return (
        <div className="space-y-4 text-xs" dir="rtl">
            <form onSubmit={handleCreate} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-slate-200 font-black">
                    <UserPlus size={15} className="text-emerald-400" />
                    <span>إضافة حساب كاشير جديد (يدخل برقم موبايله مباشرة)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                        type="text"
                        required
                        placeholder="اسم الكاشير (مثلاً: أحمد شيفت الصبح)"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-violet-500"
                    />
                    <input
                        type="tel"
                        required
                        dir="ltr"
                        placeholder="01012345678"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono text-left focus:outline-none focus:border-violet-500"
                    />
                    <input
                        type="password"
                        required
                        minLength={4}
                        placeholder="كلمة المرور (4+ أحرف)"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-violet-500"
                    />
                </div>

                <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-xl transition inline-flex items-center justify-center gap-1.5"
                >
                    {submitting ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
                    إضافة الكاشير
                </button>
            </form>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                    <span className="font-black text-slate-200 flex items-center gap-1.5">
                        <Users size={15} className="text-violet-400" />
                        حسابات الكاشيرية ({staff.length})
                    </span>
                </div>

                {loading ? (
                    <div className="py-6 text-center text-slate-400 flex items-center justify-center gap-2">
                        <Loader2 size={16} className="animate-spin" /> جاري التحميل...
                    </div>
                ) : staff.length === 0 ? (
                    <div className="py-6 text-center text-slate-500">
                        لا يوجد كاشيرية مضافين بعد — أضف أول كاشير من النموذج أعلاه ليدخل بحسابه المنفصل.
                    </div>
                ) : (
                    <div className="space-y-2">
                        {staff.map((m) => (
                            <div
                                key={m._id}
                                className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                                <div className="space-y-0.5">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-white">{m.name}</span>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                m.isActive
                                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                                    : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                            }`}
                                        >
                                            {m.isActive ? 'نشط' : 'موقوف'}
                                        </span>
                                    </div>
                                    <div className="text-[11px] text-slate-400 font-mono" dir="ltr">
                                        {m.phone}
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                    {resettingId === m._id ? (
                                        <div className="flex items-center gap-1">
                                            <input
                                                type="password"
                                                placeholder="كلمة مرور جديدة"
                                                value={newPassword}
                                                onChange={(e) => setNewPassword(e.target.value)}
                                                className="w-32 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white text-[11px]"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => handleResetPassword(m._id)}
                                                className="p-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-500"
                                                title="حفظ"
                                            >
                                                <Check size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setResettingId(null);
                                                    setNewPassword('');
                                                }}
                                                className="p-1.5 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700"
                                                title="إلغاء"
                                            >
                                                <X size={13} />
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setResettingId(m._id);
                                                setNewPassword('');
                                            }}
                                            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-bold inline-flex items-center gap-1"
                                        >
                                            <KeyRound size={12} /> باسورد
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => handleToggleActive(m)}
                                        className={`px-2.5 py-1.5 rounded-lg font-bold inline-flex items-center gap-1 ${
                                            m.isActive
                                                ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                                                : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                        }`}
                                    >
                                        <Power size={12} /> {m.isActive ? 'إيقاف' : 'تفعيل'}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleDelete(m)}
                                        className="p-1.5 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 rounded-lg"
                                        title="حذف الكاشير"
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
