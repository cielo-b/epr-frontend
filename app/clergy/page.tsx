"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authService, User } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import api from "@/lib/api";
import { clean, apiError } from "@/lib/forms";
import { downloadFile } from "@/lib/files";
import { enumOptions, tEnum, fmtDate, t } from "@/lib/i18n";
import { useToast } from "@/components/ToastProvider";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import { TableSkeleton } from "@/components/Skeleton";
import {
    User as UserIcon,
    Search,
    Filter,
    Plus,
    Edit,
    Trash2,
    X,
    Award,
    MapPin,
    Calendar,
    Mail,
    Phone,
    History,
    ArrowRightLeft,
    CheckCircle2,
    MoreVertical,
    Briefcase,
    Upload,
    Download
} from "lucide-react";

interface PreviousAssignment {
    position: string;
    location: string;
    startDate: string;
    endDate: string;
}

interface Clergy {
    id: string;
    clergyNumber: string;
    firstName: string;
    lastName: string;
    middleName?: string;
    rank: string;
    status: string;
    phone: string;
    email: string;
    parishId?: string;
    presbyteryId?: string;
    currentAssignment?: string;
    ordinationDate: string;
    previousAssignments?: PreviousAssignment[];
    parish?: { name: string };
    presbytery?: { name: string };
}

export default function ClergyPage() {
    const router = useRouter();
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [clergyList, setClergyList] = useState<Clergy[]>([]);
    const [parishes, setParishes] = useState<any[]>([]);
    const [presbyteries, setPresbyteries] = useState<any[]>([]);
    const [stats, setStats] = useState<any>(null);

    const [searchQuery, setSearchQuery] = useState("");
    const [filterRank, setFilterRank] = useState("");
    const [showModal, setShowModal] = useState(false);
    const [showTransferModal, setShowTransferModal] = useState(false);
    const [editingClergy, setEditingClergy] = useState<Clergy | null>(null);
    const [showHistory, setShowHistory] = useState<Clergy | null>(null);
    const { addToast } = useToast();
    const [confirmDelete, setConfirmDelete] = useState<{ id: string; isOpen: boolean }>({ id: "", isOpen: false });
    const [isActionLoading, setIsActionLoading] = useState(false);

    const [formData, setFormData] = useState({
        clergyNumber: "",
        firstName: "",
        lastName: "",
        middleName: "",
        rank: "pastor",
        status: "active",
        phone: "",
        email: "",
        parishId: "",
        presbyteryId: "",
        ordinationDate: "",
        currentAssignment: "",
        dateOfBirth: "",
    });

    const [transferData, setTransferData] = useState({
        newParishId: "",
        newPresbyteryId: "",
        newAssignment: "",
        transferDate: new Date().toISOString().split('T')[0],
    });

    useEffect(() => {
        const currentUser = authService.getUser();
        if (!currentUser) {
            router.push("/login");
            return;
        }
        setUser(currentUser);
        loadInitialData();
    }, [router]);

    const loadInitialData = async () => {
        setLoading(true);
        try {
            const [clergyRes, parishesRes, presRes, statsRes] = await Promise.all([
                api.get("/clergy"),
                api.get("/parishes"),
                api.get("/presbyteries"),
                api.get("/clergy/statistics"),
            ]);
            setClergyList(clergyRes.data);
            setParishes(parishesRes.data);
            setPresbyteries(presRes.data);
            setStats(statsRes.data);
        } catch (error) {
            console.error("Load failed:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const FIELDS = ["clergyNumber", "firstName", "lastName", "middleName", "rank", "status", "phone", "email", "parishId", "presbyteryId", "ordinationDate", "currentAssignment", "dateOfBirth"];
            const payload = clean(Object.fromEntries(Object.entries(formData).filter(([k]) => FIELDS.includes(k))));
            if (editingClergy) {
                await api.patch(`/clergy/${editingClergy.id}`, payload);
            } else {
                await api.post("/clergy", payload);
            }
            setShowModal(false);
            resetForm();
            loadInitialData();
            addToast(editingClergy ? t("clergy.ministerSDetailsSaved") : t("clergy.ministerAddedToTheRegister"), "success");
        } catch (error: any) {
            addToast(apiError(error), "error");
        }
    };

    const handleTransfer = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingClergy) return;
        try {
            setIsActionLoading(true);
            await api.patch(`/clergy/${editingClergy.id}/transfer`, clean(transferData));
            setShowTransferModal(false);
            loadInitialData();
            addToast(t("clergy.transferRecorded"), "success");
        } catch (error: any) {
            addToast(apiError(error), "error");
        } finally {
            setIsActionLoading(false);
        }
    };

    const handleExport = async () => {
        downloadFile("/data/template/clergy", "clergy-template.xlsx").catch((err) => addToast(apiError(err), "error"));
    };

    const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const formData = new FormData();
        formData.append('file', file);

        try {
            setLoading(true);
            const res = await api.post('/data/import/clergy', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            addToast(t("common.recordsImportedRowsRejected", { 0: res.data.success, 1: res.data.failed }), res.data.failed ? "warning" : "success");
            res.data.errors?.slice(0, 5).forEach((er: any) => addToast(t("common.row", { 0: er.row, 1: er.error }), "error"));
            loadInitialData();
        } catch (error: any) {
            addToast(apiError(error), "error");
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setFormData({
            clergyNumber: "",
            firstName: "",
            lastName: "",
            middleName: "",
            rank: "pastor",
            status: "active",
            phone: "",
            email: "",
            parishId: "",
            presbyteryId: "",
            ordinationDate: "",
            currentAssignment: "",
            dateOfBirth: "",
        });
        setEditingClergy(null);
    };

    const handleEdit = (c: Clergy) => {
        setEditingClergy(c);
        setFormData({
            clergyNumber: c.clergyNumber,
            firstName: c.firstName,
            lastName: c.lastName,
            middleName: c.middleName ?? "",
            rank: c.rank,
            status: c.status,
            phone: c.phone ?? "",
            email: c.email ?? "",
            parishId: c.parishId ?? "",
            presbyteryId: c.presbyteryId ?? "",
            ordinationDate: c.ordinationDate?.substring(0, 10) || "",
            currentAssignment: c.currentAssignment ?? "",
            dateOfBirth: (c as any).dateOfBirth?.substring(0, 10) || "",
        });
        setShowModal(true);
    };

    const handleDelete = async (id: string) => {
        try {
            setIsActionLoading(true);
            await api.delete(`/clergy/${id}`);
            setConfirmDelete({ id: "", isOpen: false });
            loadInitialData();
            addToast(t("clergy.ministerMarkedAsNoLongerActive"), "info");
        } catch (error) {
            addToast(apiError(error), "error");
        } finally {
            setIsActionLoading(false);
        }
    };

    const getRankBadge = (rank: string) => {
        const styles: any = {
            bishop: "bg-purple-100 text-purple-700 border-purple-200",
            reverend: "bg-blue-100 text-blue-700 border-blue-200",
            pastor: "bg-epr-green-100 text-epr-green-700 border-epr-green-200",
            deacon: "bg-gray-100 text-gray-700 border-gray-200",
        };
        return <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${styles[rank] || styles.pastor}`}>{tEnum("clergyRank", rank)}</span>;
    };

    if (!user) return null;

    return (
        <AppShell
            title={t("clergy.clergy")}
            subtitle={t("clergy.ministersOfTheChurchAndWhere")}
            userName={`${user.firstName} ${user.lastName}`}
            userRole={user.role}
            onLogout={() => { authService.logout(); router.push("/login"); }}
        >
            <div className="space-y-6">
                {/* Stats Row */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {stats?.byRank.map((r: any) => (
                        <div key={r.rank} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{tEnum("clergyRank", r.rank)}</p>
                            <p className="text-2xl font-black text-gray-900">{r.count}</p>
                        </div>
                    ))}
                    <div className="bg-epr-green-600 p-4 rounded-xl shadow-lg shadow-epr-green-100 flex flex-col justify-center">
                        <p className="text-[10px] font-bold text-epr-green-100 uppercase tracking-widest text-center">{t("clergy.ordainedMinisters")}</p>
                        <p className="text-2xl font-black text-white text-center">{stats?.total || 0}</p>
                    </div>
                </div>

                {/* Global Filter Bar */}
                <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                    <div className="flex-1 relative w-full">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                        <input
                            type="text"
                            placeholder={t("clergy.searchByNameNumberOrEmail")}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="input-premium pl-10"
                        />
                    </div>
                    <div className="flex flex-wrap gap-2 w-full md:w-auto">
                        <select
                            value={filterRank}
                            onChange={(e) => setFilterRank(e.target.value)}
                            className="flex-1 md:w-40 px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-epr-green-500"
                        >
                            <option value="">{t("clergy.allRanks")}</option>
                            {enumOptions("clergyRank").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                        <div className="flex gap-2">
                            <button
                                onClick={handleExport}
                                className="p-3 text-gray-400 hover:text-epr-green-600 hover:bg-epr-green-50 bg-white border border-gray-200 rounded-xl transition-all shadow-sm"
                                title={t("common.downloadTheExcelTemplate")}
                            >
                                <Download className="h-5 w-5" />
                            </button>
                            <label className="p-3 text-gray-400 hover:text-purple-600 hover:bg-purple-50 bg-white border border-gray-200 rounded-xl transition-all cursor-pointer shadow-sm" title={t("clergy.importFromExcel")}>
                                <Upload className="h-5 w-5" />
                                <input type="file" className="hidden" accept=".xlsx,.xls" onChange={handleImport} />
                            </label>
                        </div>
                        <button
                            onClick={() => { resetForm(); setShowModal(true); }}
                            className="btn-epr"
                        >
                            <Plus className="h-5 w-5 mr-2" />
                            {t("clergy.addAMinister")}
                        </button>
                    </div>
                </div>

                {/* Clergy Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {loading ? (
                        Array(6).fill(0).map((_, i) => <div key={i} className="h-64 bg-white border border-gray-100 rounded-xl animate-pulse"></div>)
                    ) : clergyList.filter(c =>
                        `${c.firstName} ${c.lastName} ${c.clergyNumber}`.toLowerCase().includes(searchQuery.toLowerCase()) &&
                        (filterRank === "" || c.rank === filterRank)
                    ).map((clergy) => (
                        <div key={clergy.id} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all group flex flex-col">
                            <div className="p-6">
                                <div className="flex justify-between items-start mb-4">
                                    <div className="h-16 w-16 bg-gradient-to-br from-epr-green-50 to-epr-green-100 rounded-2xl flex items-center justify-center text-epr-green-700 font-black text-2xl border border-epr-green-200">
                                        {clergy.firstName[0]}{clergy.lastName[0]}
                                    </div>
                                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={() => { setEditingClergy(clergy); setShowTransferModal(true); }} title={t("common.transfer")} className="p-2 text-gray-400 hover:text-epr-green-600 hover:bg-epr-green-50 rounded-lg">
                                            <ArrowRightLeft className="h-4 w-4" />
                                        </button>
                                        <button onClick={() => setShowHistory(clergy)} title={t("clergy.history")} className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg">
                                            <History className="h-4 w-4" />
                                        </button>
                                        <button onClick={() => handleEdit(clergy)} title={t("common.edit2")} className="p-2 text-gray-400 hover:text-yellow-600 hover:bg-yellow-50 rounded-lg">
                                            <Edit className="h-4 w-4" />
                                        </button>
                                        <button onClick={() => handleDelete(clergy.id)} title={t("common.deactivate")} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg" onClickCapture={(e) => { e.stopPropagation(); setConfirmDelete({ id: clergy.id, isOpen: true }); }}>
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-1 mb-4">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-lg font-black text-gray-900 leading-tight">{clergy.firstName} {clergy.lastName}</h3>
                                        {getRankBadge(clergy.rank)}
                                    </div>
                                    <p className="text-xs font-mono text-gray-400 tracking-tighter">{t("clergy.no")} {clergy.clergyNumber}</p>
                                </div>

                                <div className="space-y-3 pt-4 border-t border-gray-50">
                                    <div className="flex items-center gap-3 text-xs text-gray-600">
                                        <div className="p-1.5 bg-gray-50 rounded-lg"><MapPin className="h-3.5 w-3.5 text-gray-400" /></div>
                                        <span className="font-semibold">{clergy.parish?.name || clergy.presbytery?.name || t("clergy.churchAdministration")}</span>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-gray-600">
                                        <div className="p-1.5 bg-gray-50 rounded-lg"><Briefcase className="h-3.5 w-3.5 text-gray-400" /></div>
                                        <span>{clergy.currentAssignment || t("clergy.noCurrentPosting")}</span>
                                    </div>
                                    <div className="flex items-center gap-6 pt-2">
                                        <div className="flex items-center gap-2 text-[10px] font-bold text-gray-400">
                                            <Phone className="h-3 w-3" />
                                            {clergy.phone}
                                        </div>
                                        <div className="flex items-center gap-2 text-[10px] font-bold text-gray-400">
                                            <Mail className="h-3 w-3" />
                                            {clergy.email}
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="bg-gray-50 px-6 py-3 flex justify-between items-center mt-auto border-t border-gray-100">
                                <div className="flex items-center gap-1.5">
                                    <Calendar className="h-3 w-3 text-gray-400" />
                                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">{t("clergy.ordained")} {new Date(clergy.ordinationDate).getFullYear()}</span>
                                </div>
                                <span className="text-[10px] font-bold text-epr-green-600 flex items-center gap-1 bg-epr-green-50 px-2 py-0.5 rounded-full">
                                    <CheckCircle2 className="h-3 w-3" />
                                    {tEnum("clergyStatus", clergy.status)}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Entry Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                        <div className="p-8 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                            <div>
                                <h2 className="text-2xl font-black text-gray-900 italic">{t("clergy.minister")}</h2>
                                <p className="text-xs font-bold text-epr-green-600 uppercase tracking-[0.3em] mt-1">{t("clergy.registerEntry")}</p>
                            </div>
                            <button onClick={() => setShowModal(false)} className="p-2 text-gray-300 hover:text-gray-900 hover:bg-white rounded-full transition-all">
                                <X className="h-8 w-8" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-8 overflow-y-auto max-h-[calc(90vh-140px)] space-y-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.ministerNumber")}</label>
                                    <input
                                        type="text" required placeholder={t("clergy.eGEprCl2026001")}
                                        value={formData.clergyNumber}
                                        onChange={(e) => setFormData({ ...formData, clergyNumber: e.target.value })}
                                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-4 focus:ring-epr-green-500/10 focus:bg-white focus:border-epr-green-500 outline-none transition-all font-mono"
                                    />
                                </div>
                                <div className="space-y-1.5 flex gap-4">
                                    <div className="flex-1 space-y-1.5">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.rank")}</label>
                                        <select value={formData.rank} onChange={(e) => setFormData({ ...formData, rank: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none font-bold">
                                            {enumOptions("clergyRank").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                        </select>
                                    </div>
                                    <div className="flex-1 space-y-1.5">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("common.status")}</label>
                                        <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none font-bold">
                                            {enumOptions("clergyStatus").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-1.5 md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-6">
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("common.firstName")}</label>
                                        <input type="text" required value={formData.firstName} onChange={(e) => setFormData({ ...formData, firstName: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.otherName")}</label>
                                        <input type="text" value={formData.middleName} onChange={(e) => setFormData({ ...formData, middleName: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("common.lastName")}</label>
                                        <input type="text" required value={formData.lastName} onChange={(e) => setFormData({ ...formData, lastName: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl" />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.phone")}</label>
                                    <input type="text" required value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl" />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.email")}</label>
                                    <input type="email" required value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl" />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.presbyteryWhereTheyServe")}</label>
                                    <select value={formData.presbyteryId} onChange={(e) => setFormData({ ...formData, presbyteryId: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl outline-none">
                                        <option value="">{t("clergy.chooseAPresbytery")}</option>
                                        {presbyteries.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.parishWhereTheyServe")}</label>
                                    <select value={formData.parishId} onChange={(e) => setFormData({ ...formData, parishId: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl outline-none">
                                        <option value="">{t("common.chooseAParish")}</option>
                                        {parishes.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.dateOfOrdination")}</label>
                                    <input type="date" required value={formData.ordinationDate} onChange={(e) => setFormData({ ...formData, ordinationDate: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl" />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("common.dateOfBirth")}</label>
                                    <input type="date" required value={formData.dateOfBirth} onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl" />
                                </div>
                            </div>

                            <div className="flex gap-4 pt-6 mt-6 border-t border-gray-100">
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="btn-outline flex-1 py-4 text-xs tracking-widest"
                                >
                                    {t("common.discard")}
                                </button>
                                <button
                                    type="submit"
                                    className="btn-epr flex-[2] py-4 text-xs tracking-widest"
                                >
                                    {t("clergy.save")}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Transfer Modal */}
            {showTransferModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-3xl w-full max-w-xl overflow-hidden shadow-2xl animate-in fade-in slide-in-from-bottom-5 duration-300">
                        <div className="p-10 bg-epr-green-600 text-white relative overflow-hidden">
                            <h2 className="text-3xl font-black italic tracking-tighter">{t("clergy.transfer")}</h2>
                            <p className="text-epr-green-100 text-[10px] font-bold uppercase tracking-[0.5em] mt-1">{t("clergy.moveAMinisterToANew")}</p>
                            <ArrowRightLeft className="absolute -bottom-10 -right-10 h-48 w-48 text-white/5" />
                        </div>
                        <form onSubmit={handleTransfer} className="p-10 space-y-6">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.minister2")}</label>
                                <div className="px-4 py-4 bg-gray-50 rounded-2xl font-black text-gray-900 border border-gray-100">
                                    {editingClergy?.firstName} {editingClergy?.lastName}
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.newPosting")}</label>
                                <select required value={transferData.newParishId} onChange={(e) => setTransferData({ ...transferData, newParishId: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl font-bold">
                                    <option value="">{t("clergy.chooseTheNewPlace")}</option>
                                    {parishes.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("clergy.startingOn")}</label>
                                <input type="date" required value={transferData.transferDate} onChange={(e) => setTransferData({ ...transferData, transferDate: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl" />
                            </div>
                            <div className="flex gap-4 pt-6 mt-6 border-t border-gray-100">
                                <button
                                    type="button"
                                    onClick={() => setShowTransferModal(false)}
                                    className="btn-outline flex-1 py-4 text-xs tracking-widest"
                                >
                                    {t("clergy.cancelUpper")}
                                </button>
                                <button
                                    type="submit"
                                    className="btn-epr flex-[2] py-4 text-xs tracking-widest"
                                >
                                    {t("clergy.recordTransfer")}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* History Modal */}
            {showHistory && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl">
                        <div className="p-8 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                            <h2 className="text-xl font-black text-gray-900 uppercase tracking-tighter">{t("clergy.pastPostings")}</h2>
                            <button onClick={() => setShowHistory(null)} className="p-2 hover:bg-white rounded-full"><X className="h-6 w-6 text-gray-400" /></button>
                        </div>
                        <div className="p-8 space-y-6 overflow-y-auto max-h-[60vh]">
                            {showHistory.previousAssignments?.length === 0 ? (
                                <div className="py-12 text-center text-gray-400">{t("clergy.noPastPostingsRecorded")}</div>
                            ) : showHistory.previousAssignments?.map((entry, i) => (
                                <div key={i} className="flex gap-4 relative">
                                    {i !== (showHistory.previousAssignments?.length || 0) - 1 && <div className="absolute left-6 top-8 bottom-0 w-px bg-gray-100" />}
                                    <div className="h-12 w-12 rounded-full bg-epr-green-50 border border-epr-green-100 flex items-center justify-center text-epr-green-600 relative z-10">
                                        <History className="h-5 w-5" />
                                    </div>
                                    <div className="flex-1 pt-1">
                                        <h4 className="font-black text-gray-900">{entry.location}</h4>
                                        <p className="text-xs font-bold text-epr-green-600 uppercase tracking-widest">{entry.position}</p>
                                        <div className="flex gap-4 mt-2">
                                            <div className="text-[10px] font-bold text-gray-400 uppercase">{t("clergy.from")} {fmtDate(entry.startDate)}</div>
                                            <div className="text-[10px] font-bold text-gray-400 uppercase">{t("clergy.to")} {fmtDate(entry.endDate)}</div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={confirmDelete.isOpen}
                title={t("clergy.markMinisterAsNoLongerActive")}
                message={t("clergy.markThisMinisterAsNoLonger")}
                type="danger"
                onConfirm={() => handleDelete(confirmDelete.id)}
                onCancel={() => setConfirmDelete({ id: "", isOpen: false })}
                confirmText={t("common.deactivate")}
                isLoading={isActionLoading}
            />
        </AppShell>
    );
}
