"use client";
import { fmtDate, getLang, t } from "@/lib/i18n";

import { useNotifications } from "@/lib/notifications-context";
import { AlertTriangle, Bell, CheckCircle2, Info, XCircle } from "lucide-react";
import { EmptyState, IconButton, cn } from "./ui";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";

export function NotificationBell() {
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const router = useRouter();

    // Close dropdown when clicking outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [dropdownRef]);

    const handleNotificationClick = async (notif: any) => {
        if (!notif.isRead) {
            await markAsRead(notif.id);
        }

        // Message notifications open the chat; others have nowhere specific to go.
        if (notif.translations?.title?.en === "New message") {
            router.push("/chat");
        }

        setIsOpen(false);
    };

    const toneIcon = (type: string) =>
        type === "SUCCESS" ? <CheckCircle2 className="h-4 w-4 text-brand" /> :
        type === "WARNING" ? <AlertTriangle className="h-4 w-4 text-warn" /> :
        type === "ERROR" ? <XCircle className="h-4 w-4 text-bad" /> :
        <Info className="h-4 w-4 text-ink-2" />;

    return (
        <div className="relative" ref={dropdownRef}>
            <IconButton label={t("notifications.viewNotifications")} onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="relative">
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                    <span className="figures absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-bad px-1 text-xs font-medium text-on-bad">
                        {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                )}
            </IconButton>

            {isOpen && (
                <div className="fixed inset-x-4 top-14 z-50 flex max-h-[calc(100vh-5rem)] flex-col rounded-panel border border-line bg-surface shadow-pop md:absolute md:inset-auto md:right-0 md:top-11 md:max-h-[32rem] md:w-96">
                    <div className="flex items-center justify-between border-b border-line-soft px-4 py-3">
                        <h3 className="font-medium text-ink">{t("notifications.notifications")}</h3>
                        {unreadCount > 0 && (
                            <button type="button" onClick={() => markAllAsRead()} className="text-sm font-medium text-brand hover:underline">
                                {t("notifications.markAllAsRead")}
                            </button>
                        )}
                    </div>
                    <div className="scrollbar-thin flex-1 overflow-y-auto">
                        {notifications.length === 0 ? (
                            <EmptyState
                                icon={<Bell />}
                                title={t("notifications.noNotificationsYet")}
                                description={t("notifications.newUpdatesWillAppearHere")}
                            />
                        ) : (
                            <ul className="divide-y divide-line-soft">
                                {notifications.map((n) => (
                                    <li key={n.id}>
                                        <button
                                            type="button"
                                            onClick={() => handleNotificationClick(n)}
                                            className={cn("flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-paper", !n.isRead && "bg-brand-50")}
                                        >
                                            <span className="mt-0.5 shrink-0">{toneIcon(n.type)}</span>
                                            <span className="min-w-0 flex-1">
                                                <span className="flex items-start justify-between gap-2">
                                                    <span className={cn("line-clamp-1 text-base text-ink", !n.isRead && "font-medium")}>
                                                        {n.translations?.title?.[getLang()] ?? n.title}
                                                    </span>
                                                    <span className="whitespace-nowrap text-sm text-ink-3">{fmtDate(n.createdAt)}</span>
                                                </span>
                                                <span className="mt-0.5 line-clamp-2 block whitespace-pre-line text-sm text-ink-2">
                                                    {n.translations?.message?.[getLang()] ?? n.message}
                                                </span>
                                            </span>
                                            {!n.isRead && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand" aria-hidden />}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
