"use client";
import { t } from "@/lib/i18n";

import React, { useState, useEffect } from 'react';
import { Bell, BellOff, X } from 'lucide-react';
import { subscribeToPushNotifications, unsubscribeFromPushNotifications, isPushNotificationSubscribed, getNotificationPermission } from '@/lib/pushNotifications';
import { useToast } from './ToastProvider';
import { Button, IconButton } from './ui';

export function NotificationPermissionBanner() {
    const [showBanner, setShowBanner] = useState(false);
    const [isSubscribed, setIsSubscribed] = useState(false);
    const [permission, setPermission] = useState<NotificationPermission>('default');
    const { addToast } = useToast();

    useEffect(() => {
        checkNotificationStatus();
    }, []);

    const checkNotificationStatus = async () => {
        const subscribed = await isPushNotificationSubscribed();
        const perm = getNotificationPermission();

        setIsSubscribed(subscribed);
        setPermission(perm);

        // Show banner if notifications are supported but not enabled
        if (perm === 'default' && !subscribed) {
            // Check if user has dismissed the banner before
            const dismissed = localStorage.getItem('notificationBannerDismissed');
            if (!dismissed) {
                setShowBanner(true);
            }
        }
    };

    const handleEnableNotifications = async () => {
        const success = await subscribeToPushNotifications();
        if (success) {
            addToast(t("push.notificationsAreNowOnForThis"), 'success');
            setIsSubscribed(true);
            setShowBanner(false);
            setPermission('granted');
        } else {
            addToast(t("push.notificationsCouldNotBeTurnedOn"), 'error');
        }
    };

    const handleDismiss = () => {
        setShowBanner(false);
        localStorage.setItem('notificationBannerDismissed', 'true');
    };

    if (!showBanner) {
        return null;
    }

    return (
        <div role="dialog" aria-labelledby="push-title" className="fixed bottom-4 right-4 z-50 w-[calc(100%-2rem)] max-w-sm rounded-panel border border-line bg-surface p-4 shadow-pop">
            <div className="flex items-start gap-3">
                <Bell className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
                <div className="min-w-0 flex-1">
                    <h3 id="push-title" className="font-medium text-ink">{t("push.turnOnNotifications")}</h3>
                    <p className="mt-1 text-sm text-ink-2">{t("push.beToldStraightAwayAboutNew")}</p>
                    <div className="mt-3 flex gap-2">
                        <Button size="sm" onClick={handleEnableNotifications}>{t("push.turnOn")}</Button>
                        <Button size="sm" variant="ghost" onClick={handleDismiss}>{t("push.notNow")}</Button>
                    </div>
                </div>
                <IconButton label={t("common.close")} size="sm" onClick={handleDismiss} className="-mr-2 -mt-2">
                    <X className="h-4 w-4" />
                </IconButton>
            </div>
        </div>
    );
}

export function NotificationToggle() {
    const [isSubscribed, setIsSubscribed] = useState(false);
    const [permission, setPermission] = useState<NotificationPermission>('default');
    const [isLoading, setIsLoading] = useState(false);
    const { addToast } = useToast();

    useEffect(() => {
        checkNotificationStatus();
    }, []);

    const checkNotificationStatus = async () => {
        const subscribed = await isPushNotificationSubscribed();
        const perm = getNotificationPermission();

        setIsSubscribed(subscribed);
        setPermission(perm);
    };

    const handleToggle = async () => {
        setIsLoading(true);
        try {
            if (isSubscribed) {
                const success = await unsubscribeFromPushNotifications();
                if (success) {
                    addToast(t("push.notificationsAreOffForThisDevice"), 'info');
                    setIsSubscribed(false);
                } else {
                    addToast(t("push.notificationsCouldNotBeTurnedOff"), 'error');
                }
            } else {
                const success = await subscribeToPushNotifications();
                if (success) {
                    addToast(t("push.notificationsAreOn"), 'success');
                    setIsSubscribed(true);
                    setPermission('granted');
                } else {
                    addToast(t("push.notificationsCouldNotBeTurnedOn2"), 'error');
                }
            }
        } finally {
            setIsLoading(false);
        }
    };

    // Don't show if notifications are not supported
    if (!('Notification' in window)) {
        return null;
    }

        return (
        <label
            className="flex cursor-pointer items-center justify-between gap-3 py-1 text-base text-ink"
            title={permission === 'denied' ? t("push.notificationsAreBlockedAllowThemIn") : undefined}
        >
            <span className="flex items-center gap-3">
                {isSubscribed ? <Bell className="h-4 w-4 text-ink-2" /> : <BellOff className="h-4 w-4 text-ink-2" />}
                {isSubscribed ? t("push.notificationsOn") : t("push.notificationsOff")}
            </span>
            <input
                type="checkbox"
                role="switch"
                checked={isSubscribed}
                disabled={isLoading || permission === 'denied'}
                onChange={handleToggle}
                className="peer sr-only"
            />
            <span aria-hidden className="relative h-5 w-9 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-4 peer-disabled:opacity-50 peer-focus-visible:ring-2 peer-focus-visible:ring-brand" />
        </label>
    );
}
