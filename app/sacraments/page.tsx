"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authService, User } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import api from "@/lib/api";
import { clean, apiError } from "@/lib/forms";
import { downloadFile } from "@/lib/files";
import { enumOptions, tEnum, fmtDate, getLang, t } from "@/lib/i18n";
import { useToast } from "@/components/ToastProvider";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import { TableSkeleton } from "@/components/Skeleton";
import {
    Award,
    Search,
    Filter,
    Plus,
    Edit,
    Trash2,
    X,
    Calendar,
    User as UserIcon,
    Church,
    FileText,
    Download,
    Users,
    Heart,
    UserCheck,
    CheckCircle2,
    Printer,
    ChevronRight
} from "lucide-react";

interface Sacrament {
    id: string;
    type: string;
    date: string;
    memberId: string;
    parishId: string;
    clergyId?: string;
    clergyName?: string;
    location?: string;
    certificateNumber: string;
    fatherName?: string;
    motherName?: string;
    godparentNames?: string;
    sponsorName?: string;
    confirmationName?: string;
    spouseName?: string;
    witnessNames?: string;
    deathDate?: string;
    burialPlace?: string;
    notes?: string;
    member?: { firstName: string; lastName: string };
    parish?: { name: string };
}

export default function SacramentsPage() {
    const router = useRouter();
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [sacraments, setSacraments] = useState<Sacrament[]>([]);
    const [parishes, setParishes] = useState<any[]>([]);
    const [members, setMembers] = useState<any[]>([]);
    const [clergy, setClergy] = useState<any[]>([]);

    const [searchQuery, setSearchQuery] = useState("");
    const [filterType, setFilterType] = useState("");
    const [filterParish, setFilterParish] = useState("");

    const [showModal, setShowModal] = useState(false);
    const [editingSacrament, setEditingSacrament] = useState<Sacrament | null>(null);
    const { addToast } = useToast();
    const [confirmDelete, setConfirmDelete] = useState<{ id: string; isOpen: boolean }>({ id: "", isOpen: false });
    const [isActionLoading, setIsActionLoading] = useState(false);

    const [formData, setFormData] = useState<any>({
        type: "baptism",
        date: "",
        memberId: "",
        parishId: "",
        clergyId: "",
        clergyName: "",
        location: "",
        fatherName: "",
        motherName: "",
        godparentNames: "",
        sponsorName: "",
        confirmationName: "",
        spouseName: "",
        witnessNames: "",
        deathDate: "",
        burialPlace: "",
        notes: "",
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
            const [sacRes, parRes, memRes] = await Promise.all([
                api.get("/sacraments"),
                api.get("/parishes"),
                api.get("/members"),
            ]);
            setSacraments(sacRes.data);
            setParishes(parRes.data);
            setMembers(memRes.data);
            // The clergy list needs its own permission; without it the officiant is typed in.
            api.get("/clergy").then((r) => setClergy(r.data)).catch(() => setClergy([]));
        } catch (error) {
            console.error("Load failed:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleFilter = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (filterType) params.append("type", filterType);
            if (filterParish) params.append("parishId", filterParish);
            const res = await api.get(`/sacraments?${params.toString()}`);
            setSacraments(res.data);
        } catch (error) {
            console.error("Filter failed:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            // Only the fields of this kind of record are sent; names are filled in by the server from the member and clergy records.
            const KEEP: Record<string, string[]> = {
                baptism: ["fatherName", "motherName", "godparentNames"],
                confirmation: ["sponsorName", "confirmationName"],
                marriage: ["spouseName", "witnessNames"],
                holy_communion: [],
                funeral: ["deathDate", "burialPlace"],
            };
            const specific = ["fatherName", "motherName", "godparentNames", "sponsorName", "confirmationName", "spouseName", "witnessNames", "deathDate", "burialPlace"];
            const { id, member, parish, certificateNumber, createdAt, updatedAt, certificateIssued, ...rest } = formData;
            const payload = clean(Object.fromEntries(
                Object.entries(rest).filter(([k]) => !specific.includes(k) || KEEP[formData.type]?.includes(k)),
            ));

            if (editingSacrament) {
                await api.patch(`/sacraments/${editingSacrament.id}`, payload);
            } else {
                await api.post("/sacraments", payload);
            }
            setShowModal(false);
            resetForm();
            loadInitialData();
            addToast(editingSacrament ? t("sacraments.sacramentRecordUpdated") : t("sacraments.sacramentRecordedInTheRegister"), "success");
        } catch (error: any) {
            addToast(apiError(error), "error");
        }
    };

    const resetForm = () => {
        setFormData({
            type: "baptism",
        date: "",
        memberId: "",
        parishId: "",
        clergyId: "",
        clergyName: "",
        location: "",
        fatherName: "",
        motherName: "",
        godparentNames: "",
        sponsorName: "",
        confirmationName: "",
        spouseName: "",
        witnessNames: "",
        deathDate: "",
        burialPlace: "",
        notes: "",
        });
        setEditingSacrament(null);
    };

    const handleEdit = (s: Sacrament) => {
        setEditingSacrament(s);
        const v = (x?: string | null) => x ?? "";
        setFormData({
            type: s.type,
            date: s.date.substring(0, 10),
            memberId: v(s.memberId),
            parishId: v(s.parishId),
            clergyId: v(s.clergyId),
            clergyName: s.clergyId ? "" : v(s.clergyName),
            location: v(s.location),
            fatherName: v(s.fatherName),
            motherName: v(s.motherName),
            godparentNames: v(s.godparentNames),
            sponsorName: v(s.sponsorName),
            confirmationName: v(s.confirmationName),
            spouseName: v(s.spouseName),
            witnessNames: v(s.witnessNames),
            deathDate: s.deathDate ? s.deathDate.substring(0, 10) : "",
            burialPlace: v(s.burialPlace),
            notes: v(s.notes),
        });
        setShowModal(true);
    };

    const handleDelete = async (id: string) => {
        try {
            setIsActionLoading(true);
            await api.delete(`/sacraments/${id}`);
            setConfirmDelete({ id: "", isOpen: false });
            loadInitialData();
            addToast(t("sacraments.recordDeleted"), "success");
        } catch (error) {
            addToast(apiError(error), "error");
        } finally {
            setIsActionLoading(false);
        }
    };

    /** The certificate is made by the server as a PDF, in the language chosen here. */
    const handlePrint = (s: Sacrament, lang: string = getLang()) =>
        downloadFile(`/sacraments/${s.id}/certificate?lang=${lang}`, `${s.certificateNumber}.pdf`, true)
            .catch((err) => addToast(apiError(err), "error"));

    const getSacramentIcon = (type: string) => {
        switch (type) {
            case "baptism": return <Award className="h-6 w-6 text-blue-600" />;
            case "confirmation": return <UserCheck className="h-6 w-6 text-epr-green-600" />;
            case "marriage": return <Heart className="h-6 w-6 text-red-600" />;
            case "holy_communion": return <FileText className="h-6 w-6 text-purple-600" />;
            case "funeral": return <Church className="h-6 w-6 text-gray-600" />;
            default: return <Award className="h-6 w-6 text-gray-600" />;
        }
    };

    if (!user) return null;

    return (
        <AppShell
            title={t("common.sacramentRecords")}
            subtitle={t("sacraments.registerOfTheSacramentsCelebratedIn")}
            userName={`${user.firstName} ${user.lastName}`}
            userRole={user.role}
            onLogout={() => { authService.logout(); router.push("/login"); }}
        >
            <div className="space-y-6">
                {/* Actions Row */}
                <div className="flex flex-col lg:flex-row gap-4 justify-between items-start lg:items-center">
                    <div className="flex flex-1 w-full gap-2">
                        <div className="relative flex-1 max-w-md">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
                            <input
                                type="text"
                                placeholder={t("sacraments.searchByCertificateNumber")}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="input-premium pl-10"
                            />
                        </div>
                        <button className="px-6 py-2 bg-gray-900 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-black transition-all active:scale-95 shadow-sm">{t("common.search")}</button>
                    </div>

                    <button
                        onClick={() => { resetForm(); setShowModal(true); }}
                        className="btn-epr"
                    >
                        <Plus className="h-5 w-5" />
                        {t("sacraments.newRecord")}
                    </button>
                </div>

                {/* Filters */}
                <div className="bg-white border border-gray-100 rounded-xl p-6 shadow-sm flex flex-col md:flex-row gap-6 items-end">
                    <div className="space-y-1.5 flex-1">
                        <label className="text-xs font-bold text-gray-400 uppercase tracking-widest px-1">{t("sacraments.sacrament")}</label>
                        <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg">
                            <option value="">{t("sacraments.allSacraments")}</option>
                            {enumOptions("sacramentType").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1.5 flex-1">
                        <label className="text-xs font-bold text-gray-400 uppercase tracking-widest px-1">{t("common.parish")}</label>
                        <select value={filterParish} onChange={(e) => setFilterParish(e.target.value)} className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg">
                            <option value="">{t("common.allParishes")}</option>
                            {parishes.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={handleFilter} className="px-8 py-2.5 bg-gray-900 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-black transition-all active:scale-95">{t("common.apply")}</button>
                        <button onClick={() => { setFilterType(""); setFilterParish(""); loadInitialData(); }} className="px-8 py-2.5 bg-gray-100 text-gray-500 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-gray-200 transition-all active:scale-95">{t("common.reset")}</button>
                    </div>
                </div>

                {/* List Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {loading ? (
                        Array(6).fill(0).map((_, i) => (
                            <div key={i} className="h-48 bg-white border border-gray-100 rounded-xl animate-pulse"></div>
                        ))
                    ) : sacraments.map((s) => (
                        <div key={s.id} className="bg-white border border-gray-100 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all group">
                            <div className="p-5">
                                <div className="flex justify-between items-start mb-4">
                                    <div className="p-3 bg-gray-50 rounded-xl">
                                        {getSacramentIcon(s.type)}
                                    </div>
                                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={() => handlePrint(s)} title={t("sacraments.certificatePdf")} className="p-2 text-gray-400 hover:text-epr-green-600 hover:bg-epr-green-50 rounded-lg">
                                            <Printer className="h-4 w-4" />
                                        </button>
                                        <button onClick={() => handleEdit(s)} className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg">
                                            <Edit className="h-4 w-4" />
                                        </button>
                                        <button onClick={() => setConfirmDelete({ id: s.id, isOpen: true })} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-1 mb-4">
                                    <h3 className="text-xs font-bold text-epr-green-600 uppercase tracking-widest">{tEnum("sacramentType", s.type)}</h3>
                                    <p className="text-lg font-bold text-gray-900">{s.member?.firstName} {s.member?.lastName}</p>
                                    <p className="text-xs font-mono text-gray-500">{s.certificateNumber}</p>
                                </div>

                                <div className="space-y-2 pt-4 border-t border-gray-50">
                                    <div className="flex items-center gap-2 text-xs text-gray-600">
                                        <Calendar className="h-3.5 w-3.5 text-gray-400" />
                                        {fmtDate(s.date)}
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-gray-600">
                                        <Church className="h-3.5 w-3.5 text-gray-400" />
                                        {s.parish?.name}
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-gray-600">
                                        <UserIcon className="h-3.5 w-3.5 text-gray-400" />
                                        {t("sacraments.celebratedBy")} {s.clergyName || "—"}
                                    </div>
                                </div>
                            </div>
                            <button onClick={() => handleEdit(s)} className="w-full py-3 bg-gray-50 text-[10px] font-bold text-gray-500 uppercase tracking-[0.2em] hover:bg-epr-green-600 hover:text-white transition-all flex items-center justify-center gap-2">
                                {t("sacraments.openRecord")}
                                <ChevronRight className="h-3 w-3" />
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            {/* Sacrament Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
                        <div className="sticky top-0 bg-white/90 backdrop-blur-sm px-10 py-8 border-b border-gray-100 flex justify-between items-center z-10">
                            <div>
                                <h2 className="text-3xl font-black text-gray-900 italic tracking-tight">{t("sacraments.sacramentRecord")}</h2>
                                <p className="text-sm font-medium text-gray-400 uppercase tracking-[0.3em] mt-1">{t("sacraments.parishRegister")}</p>
                            </div>
                            <button onClick={() => setShowModal(false)} className="p-3 text-gray-300 hover:text-gray-900 hover:bg-gray-100 rounded-full transition-all">
                                <X className="h-8 w-8" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="overflow-y-auto max-h-[calc(90vh-160px)] p-10 space-y-10">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                {/* Core Record Info */}
                                <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-6 p-6 bg-gray-50 rounded-2xl border border-gray-100">
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.sacrament2")}</label>
                                        <select required value={formData.type} onChange={(e) => setFormData({ ...formData, type: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-4 focus:ring-epr-green-500/10 focus:border-epr-green-500 outline-none transition-all font-bold text-gray-700">
                                            {enumOptions("sacramentType").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                        </select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.date")}</label>
                                        <input type="date" required value={formData.date} onChange={(e) => setFormData({ ...formData, date: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-4 focus:ring-epr-green-500/10 focus:border-epr-green-500 outline-none transition-all font-bold text-gray-700" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.placeChurchOrChapel")}</label>
                                        <input type="text" value={formData.location} onChange={(e) => setFormData({ ...formData, location: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none font-bold text-gray-700" />
                                    </div>
                                </div>

                                {/* Participants */}
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.memberWhoReceivedIt")}</label>
                                    <select required value={formData.memberId} onChange={(e) => setFormData({ ...formData, memberId: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl focus:ring-4 focus:ring-epr-green-500/10 focus:bg-white focus:border-epr-green-500 outline-none transition-all">
                                        <option value="">{t("sacraments.chooseAMember")}</option>
                                        {members.map(m => <option key={m.id} value={m.id}>{m.firstName} {m.lastName} (#{m.membershipNumber})</option>)}
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.parish")}</label>
                                    <select required value={formData.parishId} onChange={(e) => setFormData({ ...formData, parishId: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl focus:ring-4 focus:ring-epr-green-500/10 focus:bg-white focus:border-epr-green-500 outline-none transition-all">
                                        <option value="">{t("common.chooseAParish")}</option>
                                        {parishes.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                </div>
                                <div className="md:col-span-2 space-y-1.5">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.ministerWhoCelebratedIt")}</label>
                                    {clergy.length > 0 && (
                                        <select value={formData.clergyId} onChange={(e) => setFormData({ ...formData, clergyId: e.target.value, clergyName: "" })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl outline-none">
                                            <option value="">{t("sacraments.someoneNotInTheList")}</option>
                                            {clergy.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
                                        </select>
                                    )}
                                    {!formData.clergyId && (
                                        <input type="text" placeholder={t("sacraments.fullNameOfTheMinister")} value={formData.clergyName} onChange={(e) => setFormData({ ...formData, clergyName: e.target.value })} className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl outline-none" />
                                    )}
                                </div>

                                {/* Sub-form for specific types */}
                                <div className="md:col-span-2 p-8 bg-epr-green-50/20 rounded-2xl border border-epr-green-100/50 space-y-6">
                                    <h4 className="font-bold text-epr-green-700 flex items-center gap-2">
                                        <FileText className="h-5 w-5" />
                                        {t("sacraments.detailsForThisSacrament")}
                                    </h4>

                                    {formData.type === "baptism" && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-300">
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.fatherSName")}</label>
                                                <input type="text" value={formData.fatherName} onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl outline-none" />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.motherSName")}</label>
                                                <input type="text" value={formData.motherName} onChange={(e) => setFormData({ ...formData, motherName: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl outline-none" />
                                            </div>
                                            <div className="md:col-span-2 space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.godparentsSeparateNamesWithCommas")}</label>
                                                <input type="text" value={formData.godparentNames} onChange={(e) => setFormData({ ...formData, godparentNames: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl outline-none" />
                                            </div>
                                        </div>
                                    )}

                                    {formData.type === "confirmation" && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-300">
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.sponsorSName")}</label>
                                                <input type="text" value={formData.sponsorName} onChange={(e) => setFormData({ ...formData, sponsorName: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl outline-none" />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.confirmationName")}</label>
                                                <input type="text" value={formData.confirmationName} onChange={(e) => setFormData({ ...formData, confirmationName: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl outline-none" />
                                            </div>
                                        </div>
                                    )}

                                    {formData.type === "marriage" && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-300">
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.spouseSName")}</label>
                                                <input type="text" value={formData.spouseName} onChange={(e) => setFormData({ ...formData, spouseName: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl outline-none" />
                                            </div>
                                            <div className="md:col-span-2 space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.witnessesSeparateNamesWithCommas")}</label>
                                                <input type="text" value={formData.witnessNames} onChange={(e) => setFormData({ ...formData, witnessNames: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl outline-none" />
                                            </div>
                                        </div>
                                    )}

                                    {formData.type === "funeral" && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-300">
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.dateOfDeath")}</label>
                                                <input type="date" value={formData.deathDate} onChange={(e) => setFormData({ ...formData, deathDate: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl outline-none" />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">{t("sacraments.placeOfBurial")}</label>
                                                <input type="text" value={formData.burialPlace} onChange={(e) => setFormData({ ...formData, burialPlace: e.target.value })} className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl outline-none" />
                                            </div>
                                            <p className="md:col-span-2 text-xs text-gray-500">{t("sacraments.savingAFuneralRecordMarksThe")}</p>
                                        </div>
                                    )}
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
                                    {t("sacraments.saveRecord")}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            <ConfirmationModal
                isOpen={confirmDelete.isOpen}
                title={t("sacraments.deleteSacramentRecord")}
                message={t("sacraments.deleteThisRecordFromTheRegister")}
                type="danger"
                onConfirm={() => handleDelete(confirmDelete.id)}
                onCancel={() => setConfirmDelete({ id: "", isOpen: false })}
                confirmText={t("sacraments.deleteRecord")}
                isLoading={isActionLoading}
            />
        </AppShell>
    );
}
