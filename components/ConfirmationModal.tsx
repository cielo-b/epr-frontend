"use client";

import { ConfirmDialog } from "./ui";

/** Older name for ConfirmDialog, kept so pages read the same. */
export function ConfirmationModal({
    isOpen,
    title,
    message,
    onConfirm,
    onCancel,
    confirmText,
    type = "danger",
    isLoading = false,
}: {
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
    confirmText: string;
    cancelText?: string;
    type?: "danger" | "warning" | "info" | "success";
    isLoading?: boolean;
}) {
    return (
        <ConfirmDialog
            open={isOpen}
            title={title}
            message={message}
            confirmLabel={confirmText}
            tone={type === "danger" || type === "warning" ? "danger" : "primary"}
            loading={isLoading}
            onConfirm={onConfirm}
            onCancel={onCancel}
        />
    );
}
