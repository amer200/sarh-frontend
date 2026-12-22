// src/app/admin/page.tsx
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import {
    ShieldCheck, Gamepad2, Store, DollarSign,
    Eye, Search, RefreshCw, Power,
    Award, ArrowUpRight, XCircle,
    Filter, TrendingUp, MessageCircle, Sliders,
    Layers, AlertTriangle, Unlock, Lock,
    Check, Play, Pause, X, Trash2, KeyRound, Clock, Activity, UserCheck, Bike
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface Tenant {
    _id: string;
    name: string;
    subdomain: string;
    phone?: string;
    isActive: boolean;
    allowedModules?: string[];
    maxBranches?: number;
    maxCashiers?: number;
    subscription?: {
        status: 'trial' | 'active' | 'expired' | 'suspended';
        plan: string;
        trialEndsAt?: string;
        expiresAt?: string;
    };
    subscriptions?: {
        pos?: { status: string; plan?: string; expiresAt?: string; trialEndsAt?: string };
        retail?: { status: string; plan?: string; expiresAt?: string; trialEndsAt?: string };
        fleet?: { status: string; plan?: string; expiresAt?: string; trialEndsAt?: string };
        lounge?: { status: string; plan?: string; expiresAt?: string; trialEndsAt?: string };

    };
    createdAt: string;
    metrics?: {
        roomsCount: number;
        shiftsCount: number;
        staffCount: number;
        lastShiftAt?: string | null;
    };
}

interface PendingReg {
    _id: string;
    tenantName: string;
    subdomain: string;
    name: string;
    email: string;
    phone: string;
    verificationCode: string;
    createdAt: string;
    expiresAt: string;
}

interface PaymentProof {
    _id: string;
    tenantId: { _id: string; name: string; subdomain: string; phone?: string };
    appModule?: string;
    amount: number;
    senderPhoneOrName: string;
    paymentMethod: string;
    screenshotUrl: string;
    status: 'pending' | 'approved' | 'rejected';
    createdAt: string;
    metrics?: {
        roomsCount: number;
        shiftsCount: number;
        staffCount: number;
        lastShiftAt?: string | null;
    };
}

interface PendingReg {
    _id: string;
    tenantName: string;
    subdomain: string;
    name: string;
    email: string;
    phone: string;
    verificationCode: string;
    createdAt: string;
    expiresAt: string;
}

interface DemoLead {
    _id: string;
    phone: string;
    rawPhone?: string;
    visits: number;
    lastVisitAt: string;
    ip?: string;
    createdAt: string;
}

const MODULE_DEFINITIONS = [
    { key: 'lounge', name: 'صَرْح Lounge للألعاب والبلايستيشن', icon: Gamepad2, color: 'text-violet-400', bg: 'bg-violet-500/10' }
];

const AVAILABLE_MODULES = [
    { key: 'lounge', name: 'إدارة صالات البلايستيشن والمحاكيات (SARH Lounge)', desc: 'غرف PS4/PS5، المحاكيات، الكافيتريا والجرد، وحماية عهدة الكاشير' }
];

const isSafeImageSrc = (url?: string | null) => {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim();
    return /^https?:\/\/\S+$/i.test(trimmed) || /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed);
};

export default function SuperAdminDashboard() {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'overview' | 'tenants' | 'radar' | 'proofs' | 'pending' | 'demoLeads' | 'telesales'>('overview');

    // Data States
    const [stats, setStats] = useState<any>(null);
    const [tenants, setTenants] = useState<Tenant[]>([]);
    const [expiringTenants, setExpiringTenants] = useState<Tenant[]>([]);
    const [proofs, setProofs] = useState<PaymentProof[]>([]);
    const [pendingRegs, setPendingRegs] = useState<PendingReg[]>([]);
    const [demoLeads, setDemoLeads] = useState<DemoLead[]>([]);
    const [telesalesSummary, setTelesalesSummary] = useState<any>(null);
    const [telesalesMsg, setTelesalesMsg] = useState<string>('');
    const [importOpen, setImportOpen] = useState<boolean>(false);
    const [importText, setImportText] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(true);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [credModal, setCredModal] = useState<{ open: boolean; tenant: Tenant | null; newPassword: string; newPin: string }>({
        open: false,
        tenant: null,
        newPassword: '',
        newPin: ''
    });
    const [deleteModal, setDeleteModal] = useState<{ open: boolean; tenant: Tenant | null; confirmText: string }>({
        open: false,
        tenant: null,
        confirmText: ''
    });

    // Filters
    const [searchTerm, setSearchTerm] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<string>('all');

    // Modals
    const [selectedProofImg, setSelectedProofImg] = useState<string | null>(null);
    const [rejectionModal, setRejectionModal] = useState<{ open: boolean; proofId: string | null; reason: string }>({
        open: false,
        proofId: null,
        reason: ''
    });
    const [quotaModal, setQuotaModal] = useState<{
        open: boolean;
        tenant: Tenant | null;
        modules: string[];
        branches: number;
        cashiers: number;
    }>({
        open: false,
        tenant: null,
        modules: [],
        branches: 1,
        cashiers: 1
    });

    // نافذة التحكم في اشتراكات كل تطبيق للمنشأة
    const [moduleSubModal, setModuleSubModal] = useState<{
        open: boolean;
        tenant: Tenant | null;
    }>({
        open: false,
        tenant: null
    });

    // حماية جلسة السوبر أدمن من الضياع عند المعاينة
    const ensureAdminSession = () => {
        const adminToken = localStorage.getItem('sarh_admin_token');
        if (adminToken) {
            localStorage.setItem('sarh_token', adminToken);
            localStorage.setItem('sarh_role', 'SUPER_ADMIN');
        } else {
            const currentToken = localStorage.getItem('sarh_token');
            const role = localStorage.getItem('sarh_role');
            if (role === 'SUPER_ADMIN' && currentToken) {
                localStorage.setItem('sarh_admin_token', currentToken);
            }
        }
    };

    const fetchData = async () => {
        ensureAdminSession();
        setLoading(true);
        try {
            const [statsRes, tenantsRes, expiringRes, proofsRes, pendingRes, demoLeadsRes, telesalesRes] = await Promise.all([
                api.get('/admin/stats'),
                api.get('/admin/tenants'),
                api.get('/admin/tenants/expiring'),
                api.get('/subscriptions/admin/pending'),
                api.get('/admin/pending-registrations').catch(() => ({ data: { data: [] } })),
                api.get('/admin/demo-leads').catch(() => ({ data: { data: [] } })),
                api.get('/admin/sales-leads/summary').catch(() => ({ data: { data: null } }))
            ]);

            setStats(statsRes.data.data);
            setTenants(tenantsRes.data.data);
            setExpiringTenants(expiringRes.data.data);
            setProofs(proofsRes.data.data);
            setPendingRegs(pendingRes.data.data || []);
            setDemoLeads(demoLeadsRes.data.data || []);
            setTelesalesSummary(telesalesRes.data.data || null);

            // تحديث المنشأة المفتوحة في المودال إن وجدت
            if (moduleSubModal.tenant) {
                const refreshed = tenantsRes.data.data.find((t: Tenant) => t._id === moduleSubModal.tenant?._id);
                if (refreshed) {
                    setModuleSubModal({ open: true, tenant: refreshed });
                }
            }
        } catch (err: any) {
            if (err.response?.status === 401 || err.response?.status === 403) {
                localStorage.removeItem('sarh_token');
                localStorage.removeItem('sarh_admin_token');
                router.replace('/login');
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const token = localStorage.getItem('sarh_admin_token') || localStorage.getItem('sarh_token');
        const role = localStorage.getItem('sarh_role');
        if (!token || role !== 'SUPER_ADMIN') {
            router.replace('/login');
            return;
        }
        fetchData();
    }, []);

    // 1. تنفيذ إجراء عام أو خاص على اشتراك المنشأة
    const handleTenantAction = async (tenantId: string, action: string, days = 7, plan = 'monthly') => {
        ensureAdminSession();
        setActionLoading(tenantId);
        try {
            const res = await api.patch(`/admin/tenants/${tenantId}/subscription`, { action, days, plan });
            alert(res.data?.message || 'تم تحديث حالة المنشأة بنجاح');
            await fetchData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشلت معالجة الطلب');
        } finally {
            setActionLoading(null);
        }
    };

    // 2. تنفيذ إجراء على تطبيق صَرْح Lounge
    const handleModuleSubscriptionAction = async (
        tenantId: string,
        appModule: 'lounge' | 'pos' | 'retail' | 'fleet',
        action: 'activate_module' | 'extend_trial_module' | 'freeze_module' | 'deactivate_module',
        payload: { plan?: 'monthly' | 'yearly'; days?: number; months?: number } = {}
    ) => {
        ensureAdminSession();
        setActionLoading(`${tenantId}_${appModule}`);
        try {
            const res = await api.patch(`/admin/tenants/${tenantId}/subscription`, {
                appModule,
                action,
                ...payload
            });
            alert(res.data?.message || `تم تحديث اشتراك تطبيق ${appModule.toUpperCase()} بنجاح`);
            await fetchData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل تحديث اشتراك التطبيق');
        } finally {
            setActionLoading(null);
        }
    };

    // 3. الدخول كعميل (Impersonation) بتبويب معزول تماماً عبر URL Hash + sessionStorage
    const handleActivatePending = async (pendingId: string, tenantName: string) => {
        if (!confirm(`تأكيد التفعيل اليدوي لصالة «${tenantName}»؟`)) return;
        setActionLoading(pendingId);
        try {
            const res = await api.post(`/admin/pending-registrations/${pendingId}/activate`);
            alert(res.data?.message || 'تم التفعيل بنجاح');
            await fetchData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل التفعيل اليدوي');
        } finally {
            setActionLoading(null);
        }
    };

    const handleDeleteTenant = async (e: React.FormEvent) => {
        e.preventDefault();
        const t = deleteModal.tenant;
        if (!t) return;
        if (deleteModal.confirmText.trim().toLowerCase() !== t.subdomain.trim().toLowerCase()) {
            return;
        }
        setActionLoading(t._id);
        try {
            const res = await api.delete(`/admin/tenants/${t._id}`);
            alert(res.data?.message || 'تم حذف الصالة نهائياً');
            setDeleteModal({ open: false, tenant: null, confirmText: '' });
            await fetchData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل حذف الصالة');
        } finally {
            setActionLoading(null);
        }
    };

    const handleResetCredentials = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!credModal.tenant) return;
        setActionLoading(credModal.tenant._id);
        try {
            const res = await api.post(`/admin/tenants/${credModal.tenant._id}/reset-credentials`, {
                newPassword: credModal.newPassword.trim() || undefined,
                newPin: credModal.newPin.trim() || undefined
            });
            alert(res.data?.message || 'تم التحديث بنجاح');
            setCredModal({ open: false, tenant: null, newPassword: '', newPin: '' });
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل تحديث بيانات الدخول');
        } finally {
            setActionLoading(null);
        }
    };

    const handleImpersonate = async (tenantId: string) => {
        try {
            ensureAdminSession();
            const res = await api.post(`/admin/tenants/${tenantId}/impersonate`);
            if (res.data?.data) {
                const { token, subdomain } = res.data.data;
                const hash = `impersonate_token=${encodeURIComponent(token)}&subdomain=${encodeURIComponent(subdomain || '')}`;
                window.open(`/dashboard#${hash}`, '_blank');
            }
        } catch (err: any) {
            alert(err.response?.data?.error || 'تعذر الدخول لحساب الصالة');
        }
    };

    const handleApproveProof = async (proofId: string, durationMonths: number) => {
        const label = durationMonths >= 12 ? 'سنة كاملة' : 'شهر واحد';
        if (!confirm(`تأكيد اعتماد الإيصال وتفعيل اشتراك صَرْح Lounge لمدة ${label}؟`)) return;
        ensureAdminSession();
        setActionLoading(`proof_${proofId}`);
        try {
            const res = await api.post('/subscriptions/admin/approve', { proofId, durationMonths });
            alert(res.data?.message || 'تم اعتماد الاشتراك بنجاح');
            await fetchData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل اعتماد الاشتراك');
        } finally {
            setActionLoading(null);
        }
    };

    const handleRejectProof = async () => {
        if (!rejectionModal.proofId) return;
        ensureAdminSession();
        setActionLoading(`reject_${rejectionModal.proofId}`);
        try {
            const res = await api.post('/admin/proofs/reject', {
                proofId: rejectionModal.proofId,
                rejectionReason: rejectionModal.reason
            });
            alert(res.data?.message || 'تم رفض الإشعار وإلغاء مهلة السماح');
            setRejectionModal({ open: false, proofId: null, reason: '' });
            await fetchData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل رفض الإشعار');
        } finally {
            setActionLoading(null);
        }
    };

    // 4. حفظ الحصص والتراخيص
    const handleSaveQuotas = async () => {
        if (!quotaModal.tenant) return;
        ensureAdminSession();
        setActionLoading(quotaModal.tenant._id);
        try {
            await api.patch(`/admin/tenants/${quotaModal.tenant._id}/quotas`, {
                allowedModules: quotaModal.modules,
                maxBranches: quotaModal.branches,
                maxCashiers: quotaModal.cashiers
            });
            setQuotaModal({ open: false, tenant: null, modules: [], branches: 1, cashiers: 1 });
            await fetchData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل حفظ الحصص');
        } finally {
            setActionLoading(null);
        }
    };

    const openWhatsAppRenewal = (tenant: Tenant) => {
        const rawPhone = tenant.phone || '';
        const cleanPhone = rawPhone.replace(/\D/g, '');
        const targetPhone = cleanPhone.startsWith('0') ? `2${cleanPhone}` : cleanPhone;

        const loungeSub = tenant.subscriptions?.lounge;
        const isTrial = (loungeSub?.status || tenant.subscription?.status) === 'trial';
        const rawExpiry = loungeSub?.expiresAt || loungeSub?.trialEndsAt || tenant.subscription?.expiresAt || tenant.subscription?.trialEndsAt;
        const expiryDate = rawExpiry ? new Date(rawExpiry).toLocaleDateString('ar-EG') : 'اليوم';

        const appBaseUrl = (
            process.env.NEXT_PUBLIC_APP_URL ||
            (typeof window !== 'undefined' ? window.location.origin : 'https://sarh-eg.vercel.app')
        ).replace(/\/$/, '');
        const text = `مرحباً إدارة صالة (${tenant.name}) 👋\nمعكم إدارة منصة صَرْح Lounge السحابية.\nنود إحاطتكم علماً بأن فترة ${isTrial ? 'التجربة المجانية' : 'الاشتراك'} تنتهي بتاريخ (${expiryDate}).\nلضمان استمرار تشغيل الغرف والورديات دون توقف، يمكنك تجديد الاشتراك بسهولة.\nرابط الدخول لصالتكم: ${appBaseUrl}/login`;

        window.open(`https://wa.me/${targetPhone}?text=${encodeURIComponent(text)}`, '_blank');
    };

    // فلترة المتاجر
    const filteredTenants = useMemo(() => {
        return tenants.filter(t => {
            const matchesSearch =
                t.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                t.subdomain?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                t.phone?.includes(searchTerm);

            const loungeStatus = t.subscriptions?.lounge?.status || t.subscription?.status;
            const isFrozen = !t.isActive || t.subscription?.status === 'suspended' || loungeStatus === 'suspended' || loungeStatus === 'expired' || loungeStatus === 'inactive';
            const isActive = t.isActive && t.subscription?.status !== 'suspended' && (loungeStatus === 'active' || loungeStatus === 'pending_approval');
            const isTrial = t.isActive && t.subscription?.status !== 'suspended' && loungeStatus === 'trial';

            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'active' && isActive) ||
                (statusFilter === 'trial' && isTrial) ||
                (statusFilter === 'expired' && isFrozen);

            return matchesSearch && matchesStatus;
        });
    }, [tenants, searchTerm, statusFilter]);

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-8 font-sans selection:bg-blue-600 selection:text-white" dir="rtl">
            <div className="max-w-7xl mx-auto space-y-6">

                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
                    <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-blue-600/10 border border-blue-500/30 text-blue-400 flex items-center justify-center shadow-inner">
                            <ShieldCheck size={28} />
                        </div>
                        <div>
                            <h1 className="text-xl font-black text-white tracking-wide">
                                منصة صَرْح Lounge • الإدارة المركزية
                            </h1>
                            <p className="text-xs text-slate-400">إدارة الصالات المشتركة، رادار التجديد، واعتماد إيصالات الاشتراك</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <button
                            onClick={fetchData}
                            className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition"
                            title="تحديث البيانات"
                        >
                            <RefreshCw size={16} className={loading ? 'animate-spin text-blue-400' : ''} />
                        </button>
                        <Button
                            onClick={() => window.open('/aswan-riders/results', '_blank')}
                            className="bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs py-2.5 px-4 rounded-xl font-bold flex items-center gap-1.5"
                        >
                            <Bike size={14} /> نتائج استبيان أسوان ({stats?.aswanRiderSurveys ?? 0}) <ArrowUpRight size={14} />
                        </Button>
                        <Button
                            onClick={() => window.open('/lounge', '_blank')}
                            className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs py-2.5 px-4 rounded-xl font-bold flex items-center gap-1.5"
                        >
                            واجهة الصالة <ArrowUpRight size={14} />
                        </Button>
                        <button
                            onClick={() => { sessionStorage.clear(); localStorage.clear(); router.replace('/login'); }}
                            className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 transition"
                            title="تسجيل الخروج"
                        >
                            <Power size={16} />
                        </button>
                    </div>
                </div>

                {/* Navigation Tabs */}
                <div className="flex flex-wrap bg-slate-900 p-1.5 rounded-2xl border border-slate-800 max-w-4xl gap-1">
                    {[
                        { id: 'overview', label: 'المؤشرات الكلية', icon: Award },
                        { id: 'tenants', label: `الصالات (${tenants.length})`, icon: Store },
                        { id: 'pending', label: `تسجيلات معلّقة (${pendingRegs.length})`, icon: Clock, highlight: pendingRegs.length > 0 },
                        { id: 'demoLeads', label: `زوار الديمو (${demoLeads.length})`, icon: Play, highlight: demoLeads.length > 0 },
                        { id: 'telesales', label: `التيليسيلز (${telesalesSummary?.totals?.total || 0})`, icon: UserCheck },
                        { id: 'radar', label: `رادار التجديد (${expiringTenants.length})`, icon: AlertTriangle, highlight: expiringTenants.length > 0 },
                        { id: 'proofs', label: `إشعارات التحويل (${proofs.length})`, icon: DollarSign },
                    ].map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${activeTab === tab.id
                                ? 'bg-blue-600 text-white shadow-lg'
                                : tab.highlight
                                    ? 'text-amber-400 hover:text-amber-300 bg-amber-500/10'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                        >
                            <tab.icon size={15} /> {tab.label}
                        </button>
                    ))}
                </div>

                {loading ? (
                    <div className="text-center py-28 text-slate-500 text-xs flex flex-col items-center gap-3">
                        <RefreshCw size={24} className="animate-spin text-blue-500" />
                        <span>جارٍ تحميل قاعدة بيانات صرح المركزية...</span>
                    </div>
                ) : (
                    <>
                        {/* TAB 1: OVERVIEW */}
                        {activeTab === 'overview' && stats && (
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-2">
                                        <span className="text-xs text-slate-400 font-semibold flex items-center gap-1.5">
                                            <DollarSign size={16} className="text-emerald-400" /> الدخل المتكرر (MRR)
                                        </span>
                                        <p className="text-2xl font-black text-emerald-400 font-mono">
                                            {(stats.mrr || 0).toLocaleString()} ج.م
                                        </p>
                                        <p className="text-[11px] text-slate-500">إيرادات آخر 30 يوماً</p>
                                    </div>

                                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-2">
                                        <span className="text-xs text-slate-400 font-semibold flex items-center gap-1.5">
                                            <TrendingUp size={16} className="text-blue-400" /> معدل التحويل (Conversion)
                                        </span>
                                        <p className="text-2xl font-black text-white font-mono">%{stats.conversionRate}</p>
                                        <p className="text-[11px] text-slate-500">من التجربة المجانية إلى الاشتراك</p>
                                    </div>

                                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-2">
                                        <span className="text-xs text-slate-400 font-semibold flex items-center gap-1.5">
                                            <Store size={16} className="text-indigo-400" /> إجمالي المنشآت
                                        </span>
                                        <p className="text-2xl font-black text-white font-mono">{stats.totalTenants}</p>
                                        <div className="text-[11px] text-slate-500 flex gap-2">
                                            <span className="text-emerald-400">{stats.activeTenants} نشط</span> •
                                            <span className="text-amber-400">{stats.trialTenants} تجريبي</span>
                                        </div>
                                    </div>

                                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-2">
                                        <span className="text-xs text-slate-400 font-semibold flex items-center gap-1.5">
                                            <AlertTriangle size={16} className="text-amber-400" /> مهددة بالإيقاف (4 أيام)
                                        </span>
                                        <p className="text-2xl font-black text-amber-400 font-mono">{expiringTenants.length}</p>
                                        <p className="text-[11px] text-slate-500">تتطلب تواصل عاجل عبر واتساب</p>
                                    </div>

                                    <div
                                        onClick={() => window.open('/aswan-riders/results', '_blank')}
                                        className="bg-slate-900 border border-amber-500/30 hover:border-amber-400/60 p-5 rounded-3xl space-y-2 cursor-pointer transition group"
                                    >
                                        <span className="text-xs text-amber-300 font-semibold flex items-center justify-between gap-1.5">
                                            <span className="flex items-center gap-1.5">
                                                <Bike size={16} className="text-amber-400" /> استبيان طياري أسوان
                                            </span>
                                            <ArrowUpRight size={14} className="text-amber-400 group-hover:translate-x-[-2px] group-hover:translate-y-[-2px] transition" />
                                        </span>
                                        <p className="text-2xl font-black text-white font-mono">{stats.aswanRiderSurveys || 0}</p>
                                        <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
                                            <span className="text-emerald-400">{stats.aswanRiderSurveysWithPhone || 0} واتساب</span>
                                            <span className="text-amber-300 font-bold">عرض النتائج ↗</span>
                                        </div>
                                    </div>
                                </div>

                                {/* شريط صحة النظام والـ MRR المتوقع */}
                                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                                    <div className="flex items-center gap-2.5">
                                        <Activity size={16} className={stats.systemHealth?.dbConnected ? 'text-emerald-400' : 'text-rose-400'} />
                                        <span className="font-bold text-white">صحة النظام:</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${stats.systemHealth?.dbConnected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
                                            {stats.systemHealth?.dbConnected ? 'متصل بقاعدة البيانات ✅' : 'انقطاع الداتابيز ❌'}
                                        </span>
                                        {typeof stats.systemHealth?.uptimeSec === 'number' && (
                                            <span className="text-slate-400 font-mono">
                                                Uptime: {Math.floor(stats.systemHealth.uptimeSec / 60)}m
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-4 text-slate-300">
                                        <span>MRR متوقع: <b className="text-emerald-400 font-mono">{(stats.projectedMrr || 0).toLocaleString()} ج.م</b></span>
                                        <span>تسجيلات معلّقة: <b className="text-amber-400 font-mono">{stats.pendingRegistrations || 0}</b></span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* TAB 2: TENANTS LIST */}
                        {activeTab === 'tenants' && (
                            <div className="space-y-4">
                                <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                                    <div className="relative w-full sm:max-w-md">
                                        <Search className="absolute right-3.5 top-3 text-slate-500" size={16} />
                                        <input
                                            type="text"
                                            placeholder="ابحث باسم المتجر، النطاق الفرعي، أو الهاتف..."
                                            value={searchTerm}
                                            onChange={e => setSearchTerm(e.target.value)}
                                            className="w-full bg-slate-900 border border-slate-800 rounded-xl pr-10 pl-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500 transition"
                                        />
                                    </div>

                                    <div className="flex items-center gap-2 w-full sm:w-auto">
                                        <Filter size={14} className="text-slate-500" />
                                        <select
                                            value={statusFilter}
                                            onChange={e => setStatusFilter(e.target.value)}
                                            className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
                                        >
                                            <option value="all">كل الحالات</option>
                                            <option value="active">مفعل فقط</option>
                                            <option value="trial">تجريبي فقط</option>
                                            <option value="expired">مجمد / منتهي</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-x-auto shadow-xl text-xs">
                                    <table className="w-full min-w-[780px] text-right border-collapse">
                                        <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 text-[11px]">
                                            <tr>
                                                <th className="p-4">اسم الصالة والنطاق</th>
                                                <th className="p-4">اشتراك صَرْح Lounge</th>
                                                <th className="p-4">الحالة العامة</th>
                                                <th className="p-4">الحصص (فروع / كاشير)</th>
                                                <th className="p-4 text-center">إجراءات التحكم</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-800/60">
                                            {filteredTenants.map(t => {
                                                const isFrozen = !t.isActive || t.subscription?.status === 'suspended' || t.subscription?.status === 'expired';
                                                const isActive = t.isActive && t.subscription?.status === 'active';
                                                const loungeStatus = t.subscriptions?.lounge?.status || 'inactive';
                                                const loungeExp = t.subscriptions?.lounge?.expiresAt || t.subscriptions?.lounge?.trialEndsAt;
                                                return (
                                                    <tr key={t._id} className="hover:bg-slate-800/30 transition">
                                                        <td className="p-4">
                                                            <span className="font-bold text-white block">{t.name}</span>
                                                            <span className="font-mono text-slate-400 text-[11px] block">{t.subdomain}.sarh.cloud</span>
                                                            {t.metrics && (
                                                                <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[10px]">
                                                                    <span className={`px-1.5 py-0.5 rounded font-bold ${t.metrics.roomsCount === 0 ? 'bg-amber-500/15 text-amber-300' : 'bg-slate-800 text-slate-300'}`}>
                                                                        {t.metrics.roomsCount} غرفة
                                                                    </span>
                                                                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">
                                                                        {t.metrics.shiftsCount} وردية
                                                                    </span>
                                                                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">
                                                                        {t.metrics.staffCount} كاشير
                                                                    </span>
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="p-4">
                                                            <div className="flex flex-col gap-1 items-start">
                                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${loungeStatus === 'active' ? 'bg-violet-500/15 text-violet-300 border border-violet-500/30' :
                                                                    loungeStatus === 'trial' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                                                                        loungeStatus === 'pending_approval' ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20' :
                                                                            loungeStatus === 'expired' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' :
                                                                                'bg-slate-800 text-slate-400'
                                                                    }`}>
                                                                    Lounge: {loungeStatus === 'active' ? 'نشط' : loungeStatus === 'trial' ? 'تجربة' : loungeStatus === 'pending_approval' ? 'قيد المراجعة' : loungeStatus === 'expired' ? 'منتهي' : 'معطل'}
                                                                </span>
                                                                {loungeExp && (
                                                                    <span className="text-[10px] font-mono text-slate-500">
                                                                        حتى {new Date(loungeExp).toLocaleDateString('ar-EG')}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="p-4">
                                                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border inline-block ${isFrozen
                                                                ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                                                : isActive
                                                                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                                                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                                                }`}>
                                                                {isFrozen ? 'مجمد / منتهي' : isActive ? 'مفعل' : 'تجريبي'}
                                                            </span>
                                                        </td>
                                                        <td className="p-4 font-mono text-slate-300">
                                                            {t.maxBranches || 1} فروع • {t.maxCashiers || 1} كاشير
                                                        </td>
                                                        <td className="p-4">
                                                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                                                <button
                                                                    onClick={() => setModuleSubModal({ open: true, tenant: t })}
                                                                    className="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 rounded-lg text-[10px] font-bold border border-amber-500/30 flex items-center gap-1 transition"
                                                                    title="تفعيل أو تمديد أو إيقاف اشتراك Lounge"
                                                                >
                                                                    <Sliders size={12} /> إدارة الاشتراك
                                                                </button>

                                                                <button
                                                                    onClick={() => setQuotaModal({
                                                                        open: true,
                                                                        tenant: t,
                                                                        modules: t.allowedModules || ['lounge'],
                                                                        branches: t.maxBranches || 1,
                                                                        cashiers: t.maxCashiers || 1
                                                                    })}
                                                                    className="px-2 py-1 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg text-[10px] font-bold border border-indigo-500/20 flex items-center gap-1"
                                                                    title="تعديل الحصص المسموحة"
                                                                >
                                                                    <Layers size={12} /> الحصص
                                                                </button>

                                                                {/* زر الدخول كعميل */}
                                                                <button
                                                                    onClick={() => handleImpersonate(t._id)}
                                                                    className="px-2 py-1 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-lg text-[10px] font-bold border border-blue-500/20 flex items-center gap-1"
                                                                    title="معاينة لوحة المتجر"
                                                                >
                                                                    <Eye size={12} /> دخول
                                                                </button>

                                                                {/* تجميد أو فك تجميد شامل للمنشأة */}
                                                                {t.isActive ? (
                                                                    <button
                                                                        onClick={() => handleTenantAction(t._id, 'freeze')}
                                                                        disabled={actionLoading === t._id}
                                                                        className="px-2 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded-lg text-[10px] font-bold border border-rose-500/20 disabled:opacity-50 flex items-center gap-1"
                                                                        title="تجميد شامل لكافة الأنظمة"
                                                                    >
                                                                        <Lock size={11} /> تجميد عام
                                                                    </button>
                                                                ) : (
                                                                    <button
                                                                        onClick={() => handleTenantAction(t._id, 'unfreeze')}
                                                                        disabled={actionLoading === t._id}
                                                                        className="px-2 py-1 bg-teal-500/10 hover:bg-teal-500/20 text-teal-400 rounded-lg text-[10px] font-bold border border-teal-500/20 disabled:opacity-50 flex items-center gap-1"
                                                                        title="فك تجميد المنشأة"
                                                                    >
                                                                        <Unlock size={11} /> فك التجميد
                                                                    </button>
                                                                )}

                                                                {t.phone && (
                                                                    <a
                                                                        href={`https://wa.me/${t.phone.replace(/\D/g, '').replace(/^0/, '20')}`}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="px-2 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg text-[10px] font-bold border border-emerald-500/20 flex items-center gap-1"
                                                                        title="مراسلة المالك على واتساب"
                                                                    >
                                                                        <MessageCircle size={11} /> واتساب
                                                                    </a>
                                                                )}

                                                                <button
                                                                    onClick={() => setCredModal({ open: true, tenant: t, newPassword: '', newPin: '' })}
                                                                    className="px-2 py-1 bg-violet-500/10 hover:bg-violet-500/20 text-violet-300 rounded-lg text-[10px] font-bold border border-violet-500/20 flex items-center gap-1"
                                                                    title="تصفير باسورد المالك أو PIN المدير"
                                                                >
                                                                    <KeyRound size={11} /> باسورد/PIN
                                                                </button>

                                                                <button
                                                                    onClick={() => setDeleteModal({ open: true, tenant: t, confirmText: '' })}
                                                                    disabled={actionLoading === t._id}
                                                                    className="px-2 py-1 bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 rounded-lg text-[10px] font-bold border border-rose-500/20 flex items-center gap-1"
                                                                    title="حذف الصالة بالكامل (يتطلب تأكيد الـ subdomain)"
                                                                >
                                                                    <Trash2 size={11} /> حذف
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* TAB: TELESALES */}
                        {activeTab === 'telesales' && (
                            <div className="space-y-4">
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                                        <div className="text-[11px] text-slate-400">إجمالي أرقام CRM</div>
                                        <div className="text-xl font-black text-white font-mono">{telesalesSummary?.totals?.total || 0}</div>
                                    </div>
                                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                                        <div className="text-[11px] text-slate-400">متاح للتوزيع</div>
                                        <div className="text-xl font-black text-amber-400 font-mono">{telesalesSummary?.totals?.unassigned || 0}</div>
                                    </div>
                                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                                        <div className="text-[11px] text-slate-400">مهتم / بدأ ديمو</div>
                                        <div className="text-xl font-black text-blue-400 font-mono">
                                            {(telesalesSummary?.totals?.interested || 0) + (telesalesSummary?.totals?.demo_started || 0)}
                                        </div>
                                    </div>
                                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                                        <div className="text-[11px] text-slate-400">اشتراكات مدفوعة</div>
                                        <div className="text-xl font-black text-emerald-400 font-mono">{telesalesSummary?.totals?.converted || 0}</div>
                                    </div>
                                </div>

                                <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
                                    <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="text-sm font-black text-white flex items-center gap-2">
                                            <UserCheck size={16} className="text-blue-400" /> فريق التيليسيلز وتوزيع الدفعات (30 رقم/دفعة)
                                        </h3>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                disabled={actionLoading === 'import-sample'}
                                                onClick={async () => {
                                                    setActionLoading('import-sample');
                                                    setTelesalesMsg('');
                                                    try {
                                                        const sampleLeads = [
                                                            { name: 'صالة أرينا التجريبية', phone: '01011112201', city: 'القاهرة', category: 'PS5' },
                                                            { name: 'لاونج جيمرز التجريبي', phone: '01011112202', city: 'الجيزة', category: 'PS5 & بلياردو' },
                                                            { name: 'كافيه بلاي زون التجريبي', phone: '01011112203', city: 'الإسكندرية', category: 'بلايستيشن وكافيه' },
                                                            { name: 'سترايك بلياردو التجريبي', phone: '01011112204', city: 'المنصورة', category: 'بلياردو' },
                                                            { name: 'في آي بي جيمينج التجريبي', phone: '01011112205', city: 'طنطا', category: 'PS5' }
                                                        ];
                                                        const res = await api.post('/admin/sales-leads/import', { leads: sampleLeads });
                                                        const d = res.data?.data || {};
                                                        setTelesalesMsg(`✅ تم استيراد ${d.inserted || 0} رقم تجريبي جديد (الإجمالي الآن: ${d.total || 0})`);
                                                        await fetchData();
                                                    } catch (e: any) {
                                                        setTelesalesMsg(`❌ ${e?.response?.data?.error || 'فشل استيراد العينة'}`);
                                                    } finally {
                                                        setActionLoading(null);
                                                    }
                                                }}
                                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold"
                                            >
                                                {actionLoading === 'import-sample' ? 'جاري الاستيراد...' : '+ 5 أرقام تجريبية'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setImportOpen((v) => !v)}
                                                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700"
                                            >
                                                {importOpen ? 'إغلاق الاستيراد' : '+ استيراد أرقام (CSV)'}
                                            </button>
                                        </div>
                                    </div>

                                    {telesalesMsg && (
                                        <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-200 text-xs font-bold">
                                            {telesalesMsg}
                                        </div>
                                    )}

                                    {importOpen && (
                                        <div className="p-4 border-b border-slate-800 bg-slate-950/60 space-y-3">
                                            <p className="text-xs text-slate-400">
                                                الصق الأرقام (سطر لكل مكان بصيغة: <span className="font-mono text-slate-200">اسم المكان, 01XXXXXXXXX, المدينة</span>):
                                            </p>
                                            <textarea
                                                rows={4}
                                                value={importText}
                                                onChange={(e) => setImportText(e.target.value)}
                                                placeholder={'صالة النجوم, 01012345678, القاهرة\nكافيه الأبطال, 01123456789, الجيزة'}
                                                className="w-full rounded-xl bg-slate-900 border border-slate-700 p-3 text-xs text-white font-mono"
                                            />
                                            <button
                                                type="button"
                                                disabled={actionLoading === 'import-csv'}
                                                onClick={async () => {
                                                    const parsed = importText
                                                        .split('\n')
                                                        .map((line) => line.split(',').map((s) => s.trim()))
                                                        .filter((parts) => parts.length >= 2 && parts[0] && parts[1])
                                                        .map(([name, phone, city, category]) => ({ name, phone, city: city || '', category: category || '' }));
                                                    if (parsed.length === 0) {
                                                        setTelesalesMsg('⚠️ اكتب سطر واحد على الأقل بصيغة: الاسم, الرقم');
                                                        return;
                                                    }
                                                    setActionLoading('import-csv');
                                                    setTelesalesMsg('');
                                                    try {
                                                        const res = await api.post('/admin/sales-leads/import', { leads: parsed });
                                                        const d = res.data?.data || {};
                                                        setTelesalesMsg(`✅ تم استيراد ${d.inserted || 0} رقم جديد وتجاهل ${d.skipped || 0} (الإجمالي: ${d.total || 0})`);
                                                        setImportText('');
                                                        setImportOpen(false);
                                                        await fetchData();
                                                    } catch (e: any) {
                                                        setTelesalesMsg(`❌ ${e?.response?.data?.error || 'فشل الاستيراد'}`);
                                                    } finally {
                                                        setActionLoading(null);
                                                    }
                                                }}
                                                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold"
                                            >
                                                {actionLoading === 'import-csv' ? 'جاري الاستيراد...' : 'استيراد الآن'}
                                            </button>
                                        </div>
                                    )}
                                    {!telesalesSummary?.affiliates?.length ? (
                                        <div className="p-8 text-center text-slate-400 text-xs">
                                            لا توجد حسابات تيليسيلز/مسوقين مسجّلة حتى الآن — سجل من /affiliate/register لتظهر هنا.
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-right text-xs">
                                                <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                                                    <tr>
                                                        <th className="py-3 px-4">الاسم</th>
                                                        <th className="py-3 px-4">الكود</th>
                                                        <th className="py-3 px-4">الموزّع</th>
                                                        <th className="py-3 px-4">تم التواصل</th>
                                                        <th className="py-3 px-4">مهتم/ديمو</th>
                                                        <th className="py-3 px-4">إغلاق</th>
                                                        <th className="py-3 px-4">توزيع دفعة</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-800/70">
                                                    {telesalesSummary.affiliates.map((aff: any) => (
                                                        <tr key={aff._id} className="hover:bg-slate-800/30">
                                                            <td className="py-3 px-4 font-bold text-white">{aff.fullName}</td>
                                                            <td className="py-3 px-4 font-mono text-blue-400">{aff.referralCode}</td>
                                                            <td className="py-3 px-4 font-mono">{aff.assignedCount}</td>
                                                            <td className="py-3 px-4 font-mono">{aff.contactedCount}</td>
                                                            <td className="py-3 px-4 font-mono text-amber-400">{aff.interestedCount + aff.demoStartedCount}</td>
                                                            <td className="py-3 px-4 font-mono text-emerald-400 font-bold">{aff.convertedCount}</td>
                                                            <td className="py-3 px-4">
                                                                <button
                                                                    type="button"
                                                                    disabled={actionLoading === `assign-${aff._id}`}
                                                                    onClick={async () => {
                                                                        setActionLoading(`assign-${aff._id}`);
                                                                        setTelesalesMsg('');
                                                                        try {
                                                                            const res = await api.post('/admin/sales-leads/assign', { affiliateId: aff._id, count: 30 });
                                                                            const d = res.data?.data || {};
                                                                            if (d.assignedCount > 0) {
                                                                                setTelesalesMsg(`✅ تم توزيع ${d.assignedCount} رقم بنجاح على ${aff.fullName}`);
                                                                            } else {
                                                                                setTelesalesMsg(`⚠️ ${d.message || 'لا توجد أرقام غير موزعة حالياً — اضغط «+ 5 أرقام تجريبية» أو استورد أرقام أولاً'}`);
                                                                            }
                                                                            await fetchData();
                                                                        } catch (e: any) {
                                                                            setTelesalesMsg(`❌ ${e?.response?.data?.error || 'فشل توزيع الأرقام'}`);
                                                                        } finally {
                                                                            setActionLoading(null);
                                                                        }
                                                                    }}
                                                                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold"
                                                                >
                                                                    {actionLoading === `assign-${aff._id}` ? 'جاري التوزيع...' : '+ وزّع 30 رقم'}
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* TAB: DEMO LEADS */}
                        {activeTab === 'demoLeads' && (
                            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
                                <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                                        <Play size={16} className="text-emerald-400" /> أرقام زوار الديمو الحي ({demoLeads.length})
                                    </h3>
                                </div>
                                {demoLeads.length === 0 ? (
                                    <div className="p-10 text-center text-slate-400 text-xs">
                                        لا يوجد زوار ديمو مسجّلون حتى الآن.
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-right text-xs">
                                            <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                                                <tr>
                                                    <th className="py-3 px-4 font-bold">رقم الموبايل</th>
                                                    <th className="py-3 px-4 font-bold">عدد الزيارات</th>
                                                    <th className="py-3 px-4 font-bold">آخر زيارة</th>
                                                    <th className="py-3 px-4 font-bold">تواصل مباشر</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-800/70">
                                                {demoLeads.map((lead) => (
                                                    <tr key={lead._id} className="hover:bg-slate-800/30">
                                                        <td className="py-3 px-4 font-mono font-bold text-white">{lead.phone}</td>
                                                        <td className="py-3 px-4">
                                                            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 font-bold">
                                                                {lead.visits}
                                                            </span>
                                                        </td>
                                                        <td className="py-3 px-4 text-slate-400">
                                                            {new Date(lead.lastVisitAt).toLocaleString('ar-EG')}
                                                        </td>
                                                        <td className="py-3 px-4">
                                                            <a
                                                                href={`https://wa.me/2${lead.phone}?text=${encodeURIComponent('أهلاً بحضرتك! شفت إنك جربت الديمو الحي لنظام صَرْح Lounge — لو عندك أي استفسار أو حابب نجهزلك صالتك مجاناً لمدة 7 أيام، أنا معاك.')}`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition"
                                                            >
                                                                <MessageCircle size={13} /> واتساب
                                                            </a>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* TAB: PENDING REGISTRATIONS */}
                        {activeTab === 'pending' && (
                            <div className="space-y-4">
                                {pendingRegs.length === 0 ? (
                                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-10 text-center text-slate-400 text-xs">
                                        لا توجد تسجيلات معلّقة حالياً — كل من سجّل فعّل حسابه بنجاح! ✅
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {pendingRegs.map((p) => (
                                            <div key={p._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <h4 className="font-black text-white text-sm">{p.tenantName}</h4>
                                                        <p className="text-slate-400">{p.name} • <span className="font-mono">{p.phone}</span></p>
                                                        <p className="text-[11px] text-slate-500 font-mono">{p.email}</p>
                                                    </div>
                                                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 font-mono font-bold text-[11px]">
                                                        {p.verificationCode}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                                                    <button
                                                        type="button"
                                                        disabled={actionLoading === p._id}
                                                        onClick={() => handleActivatePending(p._id, p.tenantName)}
                                                        className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl inline-flex items-center justify-center gap-1.5"
                                                    >
                                                        <UserCheck size={14} /> تفعيل يدوي الآن
                                                    </button>
                                                    <a
                                                        href={`https://wa.me/${p.phone.replace(/\D/g, '').replace(/^0/, '20')}?text=${encodeURIComponent(`أهلاً يا ${p.name} 👋 شفنا إنك بدأت تسجّل صالة «${p.tenantName}» على صَرْح Lounge — تحب نفعّلك الحساب ونجهّزلك الغرف مجاناً دلوقتي؟`)}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="py-2 px-3 bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold rounded-xl inline-flex items-center gap-1.5"
                                                    >
                                                        <MessageCircle size={14} /> واتساب
                                                    </a>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* TAB 3: RADAR */}
                        {activeTab === 'radar' && (
                            <div className="space-y-4">
                                <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-between text-xs text-amber-300">
                                    <div className="flex items-center gap-2">
                                        <AlertTriangle size={18} className="shrink-0" />
                                        <span>قائمة الإنقاذ من التسرب: متاجر تنتهي خلال 96 ساعة أو منتهية حديثاً وتحتاج تواصلاً هاتفياً فورياً.</span>
                                    </div>
                                    <span className="font-bold font-mono">{expiringTenants.length} منشأة</span>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {expiringTenants.map(t => {
                                        const loungeSub = t.subscriptions?.lounge;
                                        const rawExpiry =
                                            loungeSub?.expiresAt ||
                                            loungeSub?.trialEndsAt ||
                                            t.subscription?.expiresAt ||
                                            t.subscription?.trialEndsAt;
                                        const expiry = rawExpiry ? new Date(rawExpiry) : null;

                                        const daysLeft = expiry ? Math.ceil((expiry.getTime() - Date.now()) / (1000 * 3600 * 24)) : 0;

                                        return (
                                            <div key={t._id} className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-3 shadow-lg">
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <h3 className="font-bold text-white text-sm">{t.name}</h3>
                                                        <p className="text-[11px] text-slate-400 font-mono">@{t.subdomain}</p>
                                                    </div>
                                                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold font-mono ${daysLeft <= 0 ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'}`}>
                                                        {daysLeft <= 0 ? 'منتهي الآن' : `متبقي ${daysLeft} يوم`}
                                                    </span>
                                                </div>

                                                <div className="p-3 bg-slate-950 rounded-2xl space-y-1 text-slate-400 text-[11px] border border-slate-800">
                                                    <div className="flex justify-between">
                                                        <span>الهاتف:</span>
                                                        <span className="text-white font-mono">{t.phone || 'غير مسجل'}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>تاريخ الانتهاء:</span>
                                                        <span className="text-slate-300 font-mono">{expiry ? expiry.toLocaleDateString('ar-EG') : '-'}</span>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-2 gap-2 pt-1">
                                                    <Button
                                                        disabled={!t.phone}
                                                        onClick={() => openWhatsAppRenewal(t)}
                                                        className="bg-emerald-600 hover:bg-emerald-500 text-[11px] py-2 font-bold rounded-xl flex items-center justify-center gap-1.5"
                                                    >
                                                        <MessageCircle size={14} /> تواصل واتساب
                                                    </Button>
                                                    <Button
                                                        onClick={() => handleTenantAction(t._id, 'extend_trial', 3)}
                                                        className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] py-2 font-bold rounded-xl"
                                                    >
                                                        +3 أيام مهلة
                                                    </Button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* TAB 4: PAYMENT PROOFS */}
                        {activeTab === 'proofs' && (
                            <div className="space-y-4">
                                {proofs.length === 0 ? (
                                    <div className="text-center py-20 bg-slate-900 rounded-3xl border border-slate-800 text-slate-500 text-xs">
                                        لا توجد إشعارات تحويل معلقة حالياً
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {proofs.map(p => (
                                            <div key={p._id} className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-3.5 text-xs shadow-lg">
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <h3 className="font-bold text-white text-sm">{p.tenantId?.name}</h3>
                                                        <p className="text-[11px] text-slate-400 font-mono">{p.tenantId?.subdomain}.sarh.cloud</p>
                                                        {p.appModule && (
                                                            <span className="inline-block mt-1 uppercase font-mono text-[10px] bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded">
                                                                تطبيق: {p.appModule}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-1 rounded-xl font-mono font-bold">
                                                        {p.amount} ج.م
                                                    </span>
                                                </div>

                                                <div className="p-3 bg-slate-950 rounded-2xl space-y-1 text-slate-400 text-[11px] border border-slate-800">
                                                    <div className="flex justify-between">
                                                        <span>المحول:</span>
                                                        <span className="text-white font-mono">{p.senderPhoneOrName}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>طريقة الدفع:</span>
                                                        <span className="text-white font-bold">
                                                            {p.paymentMethod === 'instapay'
                                                                ? 'InstaPay'
                                                                : p.paymentMethod === 'e_wallet'
                                                                    ? 'محفظة إلكترونية'
                                                                    : p.paymentMethod === 'vodafone_cash'
                                                                        ? 'فودافون كاش'
                                                                        : p.paymentMethod === 'bank_transfer'
                                                                            ? 'تحويل بنكي'
                                                                            : p.paymentMethod}
                                                        </span>
                                                    </div>
                                                </div>

                                                <button
                                                    onClick={() => setSelectedProofImg(p.screenshotUrl)}
                                                    className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl flex items-center justify-center gap-1.5 font-bold transition"
                                                >
                                                    <Eye size={14} /> فحص صورة الإيصال
                                                </button>

                                                <div className="grid grid-cols-3 gap-1.5 pt-1">
                                                    <Button
                                                        disabled={actionLoading === `proof_${p._id}`}
                                                        onClick={() => handleApproveProof(p._id, 1)}
                                                        className="bg-emerald-600 hover:bg-emerald-500 text-[11px] py-1.5 font-bold rounded-xl"
                                                    >
                                                        شهر
                                                    </Button>
                                                    <Button
                                                        disabled={actionLoading === `proof_${p._id}`}
                                                        onClick={() => handleApproveProof(p._id, 12)}
                                                        className="bg-blue-600 hover:bg-blue-500 text-[11px] py-1.5 font-bold rounded-xl"
                                                    >
                                                        سنة
                                                    </Button>
                                                    <Button
                                                        disabled={actionLoading === `proof_${p._id}`}
                                                        onClick={() => setRejectionModal({ open: true, proofId: p._id, reason: '' })}
                                                        className="bg-rose-600/80 hover:bg-rose-600 text-[11px] py-1.5 font-bold rounded-xl"
                                                    >
                                                        رفض
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}

                {/* ========================================================================= */}
                {/* MODAL 1: نافذة التحكم في اشتراك كل موديول مستقل للمنشأة                     */}
                {/* ========================================================================= */}
                {moduleSubModal.open && moduleSubModal.tenant && (
                    <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-2xl w-full space-y-5 shadow-2xl text-xs max-h-[90vh] overflow-y-auto">
                            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                                <div>
                                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                                        <Sliders size={16} className="text-amber-400" /> إدارة باقات واشتراكات أنظمة المنشأة
                                    </h3>
                                    <p className="text-[11px] text-slate-400 font-mono">{moduleSubModal.tenant.name} ({moduleSubModal.tenant.subdomain}.sarh.cloud)</p>
                                </div>
                                <button
                                    onClick={() => setModuleSubModal({ open: false, tenant: null })}
                                    className="p-1.5 text-slate-500 hover:text-white rounded-lg hover:bg-slate-800"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <p className="text-slate-400 text-[11px] leading-relaxed">
                                يمكنك هنا تفعيل أو تمديد أو إيقاف اشتراك نظام صَرْح Lounge لهذه الصالة بشكل مباشر.
                            </p>

                            <div className="space-y-4">
                                {MODULE_DEFINITIONS.map(modDef => {
                                    const tenantSub = moduleSubModal.tenant?.subscriptions
                                        ? (moduleSubModal.tenant.subscriptions as any)[modDef.key]
                                        : null;

                                    const status = tenantSub?.status || 'inactive';
                                    const plan = tenantSub?.plan || 'none';
                                    const expiry = tenantSub?.expiresAt
                                        ? new Date(tenantSub.expiresAt)
                                        : tenantSub?.trialEndsAt
                                            ? new Date(tenantSub.trialEndsAt)
                                            : null;

                                    const isLoading = actionLoading === `${moduleSubModal.tenant?._id}_${modDef.key}`;

                                    return (
                                        <div key={modDef.key} className="bg-slate-950 border border-slate-800/80 rounded-2xl p-4 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2.5">
                                                    <div className={`w-8 h-8 rounded-xl ${modDef.bg} ${modDef.color} flex items-center justify-center shrink-0`}>
                                                        <modDef.icon size={16} />
                                                    </div>
                                                    <div>
                                                        <h4 className="font-bold text-white text-xs">{modDef.name}</h4>
                                                        <span className="text-[10px] text-slate-400 font-mono">
                                                            {expiry ? `ينتهي: ${expiry.toLocaleDateString('ar-EG')}` : 'لم يحدد تاريخ'}
                                                        </span>
                                                    </div>
                                                </div>

                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                                                    status === 'trial' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                                                        status === 'expired' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                                                            'bg-slate-800 text-slate-400'
                                                    }`}>
                                                    {status === 'active' ? `نشط (${plan})` :
                                                        status === 'trial' ? 'تجربة مجانية' :
                                                            status === 'expired' ? 'موقف / منتهي' :
                                                                'غير مشترك (معطل)'}
                                                </span>
                                            </div>

                                            {/* أزرار التحكم الفوري في اشتراك هذا النظام */}
                                            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-800">
                                                <button
                                                    disabled={isLoading}
                                                    onClick={() => handleModuleSubscriptionAction(moduleSubModal.tenant!._id, modDef.key as any, 'activate_module', { plan: 'monthly', months: 1 })}
                                                    className="px-2.5 py-1.5 bg-emerald-600/15 hover:bg-emerald-600/30 text-emerald-400 rounded-lg text-[11px] font-bold border border-emerald-500/30 disabled:opacity-50 flex items-center gap-1 transition"
                                                >
                                                    <Check size={12} /> تفعيل شهر
                                                </button>

                                                <button
                                                    disabled={isLoading}
                                                    onClick={() => handleModuleSubscriptionAction(moduleSubModal.tenant!._id, modDef.key as any, 'activate_module', { plan: 'yearly', months: 12 })}
                                                    className="px-2.5 py-1.5 bg-blue-600/15 hover:bg-blue-600/30 text-blue-400 rounded-lg text-[11px] font-bold border border-blue-500/30 disabled:opacity-50 flex items-center gap-1 transition"
                                                >
                                                    <Award size={12} /> تفعيل سنة
                                                </button>

                                                <button
                                                    disabled={isLoading}
                                                    onClick={() => handleModuleSubscriptionAction(moduleSubModal.tenant!._id, modDef.key as any, 'extend_trial_module', { days: 7 })}
                                                    className="px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/30 text-amber-400 rounded-lg text-[11px] font-bold border border-amber-500/30 disabled:opacity-50 flex items-center gap-1 transition"
                                                >
                                                    <Play size={12} /> +7 أيام تجربة
                                                </button>

                                                <button
                                                    disabled={isLoading || status === 'expired'}
                                                    onClick={() => handleModuleSubscriptionAction(moduleSubModal.tenant!._id, modDef.key as any, 'freeze_module')}
                                                    className="px-2.5 py-1.5 bg-rose-500/15 hover:bg-rose-500/30 text-rose-400 rounded-lg text-[11px] font-bold border border-rose-500/30 disabled:opacity-50 flex items-center gap-1 transition"
                                                >
                                                    <Pause size={12} /> إيقاف النظام
                                                </button>

                                                <button
                                                    disabled={isLoading || status === 'inactive'}
                                                    onClick={() => {
                                                        if (confirm(`تعطيل نظام (${modDef.name}) كلياً للمنشأة؟`)) {
                                                            handleModuleSubscriptionAction(moduleSubModal.tenant!._id, modDef.key as any, 'deactivate_module');
                                                        }
                                                    }}
                                                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-lg text-[11px] font-bold disabled:opacity-50 transition"
                                                >
                                                    إلغاء التفعيل
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex justify-end pt-2">
                                <button
                                    onClick={() => setModuleSubModal({ open: false, tenant: null })}
                                    className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold"
                                >
                                    إغلاق
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* MODAL 2: الحصص والموديولات */}
                {quotaModal.open && quotaModal.tenant && (
                    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-lg w-full space-y-5 shadow-2xl text-xs">
                            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                                <div>
                                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                                        <Sliders size={16} className="text-indigo-400" /> إدارة تراخيص وحصص المنشأة
                                    </h3>
                                    <p className="text-[11px] text-slate-400 font-mono">{quotaModal.tenant.name} ({quotaModal.tenant.subdomain})</p>
                                </div>
                                <button
                                    onClick={() => setQuotaModal({ open: false, tenant: null, modules: [], branches: 1, cashiers: 1 })}
                                    className="text-slate-500 hover:text-white"
                                >
                                    ✕
                                </button>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-slate-400 block mb-1 font-semibold">أقصى عدد فروع (Branches):</label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={quotaModal.branches}
                                        onChange={e => setQuotaModal({ ...quotaModal, branches: Number(e.target.value) })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-mono focus:outline-none focus:border-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="text-slate-400 block mb-1 font-semibold">أقصى عدد كاشيرات (Cashiers):</label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={quotaModal.cashiers}
                                        onChange={e => setQuotaModal({ ...quotaModal, cashiers: Number(e.target.value) })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-mono focus:outline-none focus:border-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-slate-400 block font-semibold">الموديولات المصرح بها للمتجر:</label>
                                <div className="space-y-2 bg-slate-950 p-3 rounded-2xl border border-slate-800">
                                    {AVAILABLE_MODULES.map(mod => {
                                        const isChecked = quotaModal.modules.includes(mod.key);
                                        return (
                                            <label
                                                key={mod.key}
                                                className="flex items-start gap-3 p-2 rounded-xl hover:bg-slate-900 cursor-pointer transition"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={e => {
                                                        const updated = e.target.checked
                                                            ? [...quotaModal.modules, mod.key]
                                                            : quotaModal.modules.filter(m => m !== mod.key);
                                                        setQuotaModal({ ...quotaModal, modules: updated });
                                                    }}
                                                    className="mt-1 accent-indigo-600 rounded"
                                                />
                                                <div>
                                                    <span className="font-bold text-white block">{mod.name}</span>
                                                    <span className="text-[10px] text-slate-500 block">{mod.desc}</span>
                                                </div>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    onClick={() => setQuotaModal({ open: false, tenant: null, modules: [], branches: 1, cashiers: 1 })}
                                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold"
                                >
                                    إلغاء
                                </button>
                                <Button
                                    onClick={handleSaveQuotas}
                                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-5 py-2 rounded-xl"
                                >
                                    حفظ التراخيص
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {/* MODAL 3: فحص صورة الإيصال */}
                {selectedProofImg && (
                    <div
                        onClick={() => setSelectedProofImg(null)}
                        className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4 cursor-pointer backdrop-blur-sm"
                    >
                        {isSafeImageSrc(selectedProofImg) ? (
                            <img
                                src={selectedProofImg}
                                alt="Receipt"
                                className="max-h-[85vh] max-w-full rounded-2xl shadow-2xl object-contain border border-slate-700"
                            />
                        ) : (
                            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 text-rose-400 text-xs">
                                رابط الصورة غير صالح أو غير آمن للعرض.
                            </div>
                        )}
                    </div>
                )}

                {/* MODAL 4: رفض الإيصال */}
                {rejectionModal.open && (
                    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl text-xs">
                            <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                                <XCircle size={18} />
                                <span>رفض إشعار التحويل</span>
                            </div>
                            <textarea
                                value={rejectionModal.reason}
                                onChange={e => setRejectionModal({ ...rejectionModal, reason: e.target.value })}
                                placeholder="سبب الرفض ليظهر للعميل..."
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-rose-500 h-24 text-xs"
                            />
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    onClick={() => setRejectionModal({ open: false, proofId: null, reason: '' })}
                                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold"
                                >
                                    إلغاء
                                </button>
                                <Button
                                    disabled={actionLoading === `reject_${rejectionModal.proofId}`}
                                    onClick={handleRejectProof}
                                    className="bg-rose-600 hover:bg-rose-500 font-bold px-4 py-2 rounded-xl text-white"
                                >
                                    {actionLoading === `reject_${rejectionModal.proofId}` ? 'جارٍ الرفض...' : 'تأكيد الرفض'}
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {/* مودال تصفير باسورد المالك أو PIN المدير */}
                {credModal.open && credModal.tenant && (
                    <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                        <form onSubmit={handleResetCredentials} className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full space-y-4 text-xs shadow-2xl">
                            <div className="flex items-center justify-between">
                                <h3 className="font-black text-white text-sm flex items-center gap-2">
                                    <KeyRound size={16} className="text-violet-400" />
                                    تصفير بيانات الدخول — {credModal.tenant.name}
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setCredModal({ open: false, tenant: null, newPassword: '', newPin: '' })}
                                    className="text-slate-400 hover:text-white"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                            <p className="text-slate-400">اترك أي حقل فارغاً إذا كنت لا تريد تغييره.</p>
                            <div>
                                <label className="text-slate-300 block mb-1 font-bold">كلمة مرور جديدة للمالك (6+ أحرف):</label>
                                <input
                                    type="text"
                                    dir="ltr"
                                    placeholder="مثلاً: Sarh2026"
                                    value={credModal.newPassword}
                                    onChange={(e) => setCredModal((prev) => ({ ...prev, newPassword: e.target.value }))}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white font-mono"
                                />
                            </div>
                            <div>
                                <label className="text-slate-300 block mb-1 font-bold">PIN جديد للوحة المدير (4-8 أرقام):</label>
                                <input
                                    type="text"
                                    dir="ltr"
                                    placeholder="مثلاً: 1234"
                                    value={credModal.newPin}
                                    onChange={(e) => setCredModal((prev) => ({ ...prev, newPin: e.target.value }))}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white font-mono"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setCredModal({ open: false, tenant: null, newPassword: '', newPin: '' })}
                                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold"
                                >
                                    إلغاء
                                </button>
                                <Button
                                    type="submit"
                                    disabled={actionLoading === credModal.tenant._id}
                                    className="bg-violet-600 hover:bg-violet-500 font-bold px-4 py-2 rounded-xl text-white"
                                >
                                    {actionLoading === credModal.tenant._id ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}
                                </Button>
                            </div>
                        </form>
                    </div>
                )}

                {/* مودال تأكيد الحذف النهائي الصارم (يتطلب كتابة الـ subdomain) */}
                {deleteModal.open && deleteModal.tenant && (
                    <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                        <form onSubmit={handleDeleteTenant} className="bg-slate-900 border border-rose-500/40 rounded-3xl p-6 max-w-md w-full space-y-4 text-xs shadow-2xl">
                            <div className="flex items-center justify-between">
                                <h3 className="font-black text-rose-400 text-sm flex items-center gap-2">
                                    <AlertTriangle size={16} />
                                    حذف نهائي لصالة «{deleteModal.tenant.name}»
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setDeleteModal({ open: false, tenant: null, confirmText: '' })}
                                    className="text-slate-400 hover:text-white"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                            <p className="text-slate-300 leading-relaxed">
                                هذا الإجراء <b className="text-rose-400">نهائي ولا يمكن التراجع عنه</b> وسيحذف الصالة وكل الغرف والورديات والحسابات المرتبطة بها. (لو عايز توقفها مؤقتاً استخدم <b>تجميد عام</b> بدلاً من الحذف).
                            </p>
                            <div>
                                <label className="text-slate-400 block mb-1.5">
                                    للتأكيد، اكتب الـ subdomain بالظبط:{' '}
                                    <code className="px-1.5 py-0.5 rounded bg-slate-950 text-rose-300 font-mono font-bold" dir="ltr">
                                        {deleteModal.tenant.subdomain}
                                    </code>
                                </label>
                                <input
                                    type="text"
                                    dir="ltr"
                                    autoFocus
                                    placeholder={deleteModal.tenant.subdomain}
                                    value={deleteModal.confirmText}
                                    onChange={(e) => setDeleteModal((prev) => ({ ...prev, confirmText: e.target.value }))}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white font-mono focus:outline-none focus:border-rose-500"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setDeleteModal({ open: false, tenant: null, confirmText: '' })}
                                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold"
                                >
                                    إلغاء
                                </button>
                                <Button
                                    type="submit"
                                    disabled={
                                        actionLoading === deleteModal.tenant._id ||
                                        deleteModal.confirmText.trim().toLowerCase() !== deleteModal.tenant.subdomain.trim().toLowerCase()
                                    }
                                    className="bg-rose-600 hover:bg-rose-500 disabled:opacity-40 font-bold px-4 py-2 rounded-xl text-white"
                                >
                                    {actionLoading === deleteModal.tenant._id ? 'جارٍ الحذف...' : 'تأكيد الحذف النهائي'}
                                </Button>
                            </div>
                        </form>
                    </div>
                )}

            </div>
        </div>
    );
}