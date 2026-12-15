"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authService, User } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import api from "@/lib/api";
import { tEnum, fmtMoney, fmtNum, getLang, t } from "@/lib/i18n";
import { monthName } from "@/lib/i18n/core";
import Link from "next/link";
import {
    Church,
    Users,
    MapPin,
    DollarSign,
    TrendingUp,
    Calendar,
    Award,
    Heart,
} from "lucide-react";
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    LineChart,
    Line,
    PieChart,
    Pie,
    Cell,
    Legend
} from 'recharts';

interface DashboardStats {
    totalPresbyteries: number;
    totalParishes: number;
    totalCommunities: number;
    totalMembers: number;
    totalContributions: number;
    totalExpenses: number;
    totalClergy: number;
    monthlyContributions: number;
    recentBaptisms: number;
    recentConfirmations: number;
    financialTrends: any[];
    memberStatus: any[];
}

export default function EPRDashboardPage() {
    const router = useRouter();
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<DashboardStats | null>(null);

    useEffect(() => {
        const currentUser = authService.getUser();
        if (!currentUser) {
            router.push("/login");
            return;
        }
        setUser(currentUser);
        loadDashboardData();
    }, [router]);

    const loadDashboardData = async () => {
        setLoading(true);
        try {
            // The dashboard figures are open to everyone and limited to their part of the church.
            // The detailed figures each need their own permission, so a refusal just leaves that part empty.
            const optional = (path: string) => api.get(path).then((r) => r.data).catch(() => null);
            const [dash, financial, expenses, clergy, church, baptisms, confirmations] = await Promise.all([
                api.get("/admin/dashboard").then((r) => r.data),
                optional("/admin/statistics/financial"),
                optional("/admin/statistics/expenses"),
                optional("/admin/statistics/clergy"),
                optional("/admin/statistics/church"),
                optional("/sacraments?type=baptism"),
                optional("/sacraments?type=confirmation"),
            ]);

            // Income and spending per month, both real figures from the ledger.
            const key = (d: string) => new Date(d).toISOString().slice(0, 7);
            const months = new Map<string, { month: string; income: number; expense: number }>();
            for (const r of financial?.byMonth ?? []) months.set(key(r.month), { month: r.month, income: Number(r.total), expense: 0 });
            for (const r of expenses?.byMonth ?? []) {
                const m = months.get(key(r.month)) ?? { month: r.month, income: 0, expense: 0 };
                m.expense = Number(r.total);
                months.set(key(r.month), m);
            }
            const trends = Array.from(months.entries()).sort(([x], [y]) => x.localeCompare(y)).map(([, v]) => v);

            const memberStatusData = (church?.members?.byStatus ?? []).map((s: any) => ({
                name: tEnum("memberStatus", s.status),
                value: parseInt(s.count),
            }));

            setStats({
                totalPresbyteries: dash.overview.totalPresbyteries,
                totalParishes: dash.overview.totalParishes,
                totalCommunities: dash.overview.totalCommunities,
                totalMembers: dash.overview.totalMembers,
                totalContributions: dash.overview.totalContributions || 0,
                totalExpenses: expenses?.total?.amount || 0,
                totalClergy: clergy?.total || 0,
                monthlyContributions: dash.recentActivity?.contributions || 0,
                recentBaptisms: Array.isArray(baptisms) ? baptisms.length : 0,
                recentConfirmations: Array.isArray(confirmations) ? confirmations.length : 0,
                financialTrends: trends,
                memberStatus: memberStatusData,
            });
        } catch (error) {
            console.error("Failed to load dashboard data:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = () => {
        authService.logout();
        router.push("/login");
    };

    if (!user) return null;

    const statCards = [
        {
            title: t("common.presbyteries"),
            value: stats?.totalPresbyteries || 0,
            icon: Church,
            color: "bg-epr-green-600",
            textColor: "text-epr-green-600",
            bgColor: "bg-epr-green-50",
            href: "/presbyteries",
        },
        {
            title: t("common.parishes"),
            value: stats?.totalParishes || 0,
            icon: MapPin,
            color: "bg-epr-gold-600",
            textColor: "text-epr-gold-600",
            bgColor: "bg-epr-gold-50",
            href: "/parishes",
        },
        {
            title: t("common.communities"),
            value: stats?.totalCommunities || 0,
            icon: Users,
            color: "bg-blue-600",
            textColor: "text-blue-600",
            bgColor: "bg-blue-50",
            href: "/communities",
        },
        {
            title: t("common.members2"),
            value: fmtNum(stats?.totalMembers),
            icon: Heart,
            color: "bg-epr-green-700",
            textColor: "text-epr-green-700",
            bgColor: "bg-epr-green-50",
            href: "/members",
        },
        {
            title: t("common.totalReceived"),
            value: fmtMoney(stats?.totalContributions),
            icon: DollarSign,
            color: "bg-epr-gold-500",
            textColor: "text-epr-gold-600",
            bgColor: "bg-epr-gold-50",
            href: "/contributions",
        },
        {
            title: t("dashboard.ministers"),
            value: stats?.totalClergy || 0,
            icon: Users,
            color: "bg-purple-600",
            textColor: "text-purple-600",
            bgColor: "bg-purple-50",
            href: "/clergy",
        },
        {
            title: t("common.totalSpent"),
            value: fmtMoney(stats?.totalExpenses),
            icon: DollarSign,
            color: "bg-red-500",
            textColor: "text-red-600",
            bgColor: "bg-red-50",
            href: "/expenses",
        },
        {
            title: t("dashboard.baptismsRecorded"),
            value: stats?.recentBaptisms || 0,
            icon: Award,
            color: "bg-blue-500",
            textColor: "text-blue-600",
            bgColor: "bg-blue-50",
            href: "/sacraments",
        },
        {
            title: t("dashboard.confirmationsRecorded"),
            value: stats?.recentConfirmations || 0,
            icon: Award,
            color: "bg-epr-green-500",
            textColor: "text-epr-green-600",
            bgColor: "bg-epr-green-50",
            href: "/sacraments",
        },
    ];

    return (
        <AppShell
            title={t("common.dashboard")}
            subtitle={t("dashboard.presbyterianChurchInRwandaManagementSystem")}
            userName={`${user.firstName} ${user.lastName}`}
            userRole={user.role}
            onLogout={handleLogout}
        >
            <div className="max-w-[1600px] mx-auto space-y-8">
                {/* Welcome Banner */}
                <div className="bg-gradient-to-r from-epr-green-600 to-epr-green-700 rounded-xl p-8 text-white shadow-lg">
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="text-3xl font-bold mb-2">
                                {t("dashboard.welcome")}
                            </h1>
                            <p className="text-epr-green-50 text-lg">
                                {t("dashboard.presbyteriesParishesAndCommunities", { 0: fmtNum(stats?.totalPresbyteries), 1: fmtNum(stats?.totalParishes), 2: fmtNum(stats?.totalCommunities) })}
                            </p>
                        </div>
                        <div className="hidden md:block">
                            <Church className="h-24 w-24 text-epr-green-200" />
                        </div>
                    </div>
                </div>

                {/* Statistics Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {statCards.map((card, index) => {
                        const Icon = card.icon;
                        return (
                            <Link
                                key={index}
                                href={card.href}
                                className="group bg-white border border-gray-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-all duration-300 hover:border-epr-green-300"
                            >
                                <div className="flex items-center justify-between mb-4">
                                    <div className={`p-3 rounded-xl ${card.bgColor} group-hover:scale-110 transition-transform`}>
                                        <Icon className={`h-6 w-6 ${card.textColor}`} />
                                    </div>
                                    <TrendingUp className="h-5 w-5 text-gray-400 group-hover:text-epr-green-600 transition-colors" />
                                </div>
                                <h3 className="text-sm font-medium text-gray-600 mb-1">
                                    {card.title}
                                </h3>
                                <p className="text-2xl font-bold text-gray-900">
                                    {loading ? "..." : card.value}
                                </p>
                            </Link>
                        );
                    })}
                </div>

                {/* Analytics Section */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-in slide-in-from-bottom-4 duration-700">

                    {/* Financial Trends Chart */}
                    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">{t("dashboard.moneyInAndOut")}</h3>
                                <p className="text-xs text-gray-500">{t("dashboard.incomeAndSpendingByMonth")}</p>
                            </div>
                            <div className="p-2 bg-green-50 rounded-lg">
                                <TrendingUp className="h-5 w-5 text-green-600" />
                            </div>
                        </div>
                        <div className="h-[300px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={stats?.financialTrends || []}
                                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                                    <XAxis
                                        dataKey="month"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#6B7280', fontSize: 10 }}
                                        tickFormatter={(value) => monthName(new Date(value).getMonth(), getLang()).slice(0, 3)}
                                    />
                                    <YAxis
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#6B7280', fontSize: 10 }}
                                        tickFormatter={(value) => fmtNum(value)}
                                    />
                                    <Tooltip
                                        cursor={{ fill: '#F3F4F6' }}
                                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                    />
                                    <Bar dataKey="income" name="Income" fill="#059669" radius={[4, 4, 0, 0]} barSize={20} />
                                    <Bar dataKey="expense" name="Expenses" fill="#EF4444" radius={[4, 4, 0, 0]} barSize={20} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Member Demographics */}
                    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">{t("dashboard.members")}</h3>
                                <p className="text-xs text-gray-500">{t("dashboard.membersByStatus")}</p>
                            </div>
                            <div className="p-2 bg-blue-50 rounded-lg">
                                <Users className="h-5 w-5 text-blue-600" />
                            </div>
                        </div>
                        <div className="flex items-center justify-center h-[300px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={stats?.memberStatus || []}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={100}
                                        paddingAngle={5}
                                        dataKey="value"
                                    >
                                        {(stats?.memberStatus || []).map((entry: any, index: number) => (
                                            <Cell key={`cell-${index}`} fill={['#059669', '#EAB308', '#dc2626', '#3b82f6'][index % 4]} />
                                        ))}
                                    </Pie>
                                    <Tooltip contentStyle={{ borderRadius: '12px', border: 'none' }} />
                                    <Legend verticalAlign="bottom" height={36} iconType="circle" />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>

                {/* Quick Actions */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
                        <h3 className="text-lg font-bold text-gray-900 mb-4">{t("common.shortcuts")}</h3>
                        <div className="space-y-3">
                            <Link
                                href="/members"
                                className="block w-full py-3 px-4 bg-gray-900 hover:bg-black text-white rounded-xl font-black text-[10px] uppercase tracking-widest text-center transition-all active:scale-95 shadow-sm"
                            >
                                {t("dashboard.registerAMember")}
                            </Link>
                            <Link
                                href="/contributions"
                                className="block w-full py-3 px-4 bg-epr-green-600 hover:bg-epr-green-700 text-white rounded-xl font-black text-[10px] uppercase tracking-widest text-center transition-all active:scale-95 shadow-sm"
                            >
                                {t("dashboard.recordAContribution")}
                            </Link>
                            <Link
                                href="/events"
                                className="block w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black text-[10px] uppercase tracking-widest text-center transition-all active:scale-95 shadow-sm"
                            >
                                {t("common.planAnEvent")}
                            </Link>
                        </div>
                    </div>

                    <div className="lg:col-span-2 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
                        <h3 className="text-lg font-bold text-gray-900 mb-4">{t("dashboard.howTheChurchIsOrganised")}</h3>
                        <div className="space-y-4">
                            <div className="flex items-center justify-between p-4 bg-epr-green-50 rounded-lg border border-epr-green-100 hover:bg-epr-green-100 transition-colors">
                                <div className="flex items-center gap-4">
                                    <div className="p-3 bg-white rounded-full text-epr-green-600 shadow-sm">
                                        <Church className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-gray-900">{`${fmtNum(stats?.totalPresbyteries)} presbyteries`}</p>
                                        <p className="text-xs text-gray-500">{t("dashboard.regionalBodies")}</p>
                                    </div>
                                </div>
                                <Link
                                    href="/presbyteries"
                                    className="px-4 py-2 bg-epr-green-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-epr-green-700 transition-all active:scale-95 shadow-sm"
                                >
                                    {t("dashboard.open")}
                                </Link>
                            </div>
                            <div className="flex items-center justify-between p-4 bg-epr-gold-50 rounded-lg border border-epr-gold-100 hover:bg-epr-gold-100 transition-colors">
                                <div className="flex items-center gap-4">
                                    <div className="p-3 bg-white rounded-full text-epr-gold-600 shadow-sm">
                                        <MapPin className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-gray-900">{fmtNum(stats?.totalParishes)} {t("common.parishes")}</p>
                                        <p className="text-xs text-gray-500">{t("dashboard.inAllPresbyteries")}</p>
                                    </div>
                                </div>
                                <Link
                                    href="/parishes"
                                    className="px-4 py-2 bg-epr-gold-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-epr-gold-700 transition-all active:scale-95 shadow-sm"
                                >
                                    {t("common.viewAll")}
                                </Link>
                            </div>
                            <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg border border-blue-100 hover:bg-blue-100 transition-colors">
                                <div className="flex items-center gap-4">
                                    <div className="p-3 bg-white rounded-full text-blue-600 shadow-sm">
                                        <Users className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-gray-900">{fmtNum(stats?.totalCommunities)} {t("common.communities")}</p>
                                        <p className="text-xs text-gray-500">{t("dashboard.localLevelOfChurchLife")}</p>
                                    </div>
                                </div>
                                <Link
                                    href="/communities"
                                    className="px-4 py-2 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 transition-all active:scale-95 shadow-sm"
                                >
                                    {t("dashboard.open2")}
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                {/* EPR Information */}
                <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
                    <h3 className="text-lg font-bold text-gray-900 mb-4">{t("dashboard.aboutTheEpr")}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                            <p className="text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">{t("dashboard.founded")}</p>
                            <p className="text-3xl font-black text-epr-green-600">1907</p>
                            <p className="text-xs text-gray-500 mt-1 font-medium">{t("dashboard.germanMissionariesOfTheBethelMission")}</p>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                            <p className="text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">{t("dashboard.autonomy")}</p>
                            <p className="text-3xl font-black text-epr-green-600">1959</p>
                            <p className="text-xs text-gray-500 mt-1 font-medium">{t("dashboard.becameAnIndependentChurch")}</p>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                            <p className="text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">{t("dashboard.leadership")}</p>
                            <p className="text-lg font-black text-epr-green-600">{t("dashboard.generalSynod")}</p>
                            <p className="text-xs text-gray-500 mt-1 font-medium">{t("dashboard.ledByTheChurchPresidentIts")}</p>
                        </div>
                    </div>
                </div>
            </div>
        </AppShell>
    );
}
