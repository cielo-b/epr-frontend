"use client";

import { useRef, useState } from "react";
import { FileDown, FileSpreadsheet, FileText, Pencil, Trash2, Upload } from "lucide-react";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { downloadFile } from "@/lib/files";
import { t, getLang } from "@/lib/i18n";
import { useToast } from "./ToastProvider";
import { Button, IconButton } from "./ui";

/**
 * Excel template, import and export for one register, the same on every page.
 * Each button is shown only when the user may use it.
 */
export function DataTransfer({
  module,
  onImported,
  canImport = true,
  canExport = false,
  pdf = false,
  filters,
}: {
  /** API module name: members, clergy, presbyteries… */
  module: string;
  onImported?: () => void;
  canImport?: boolean;
  canExport?: boolean;
  /** Also offer a PDF export. */
  pdf?: boolean;
  /** Current filters, so the export matches what is on screen. */
  filters?: Record<string, string | undefined>;
}) {
  const { addToast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const query = () => {
    const p = new URLSearchParams({ lang: getLang() });
    for (const [k, v] of Object.entries(filters ?? {})) if (v) p.set(k, v);
    return p.toString();
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(null);
    }
  };

  const importFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    run("import", async () => {
      const body = new FormData();
      body.append("file", file);
      const res = await api.post(`/data/import/${module}`, body, { headers: { "Content-Type": "multipart/form-data" } });
      addToast(t("common.recordsImportedRowsRejected", { 0: res.data.success, 1: res.data.failed }), res.data.failed ? "warning" : "success");
      res.data.errors?.slice(0, 5).forEach((er: any) => addToast(t("common.row", { 0: er.row, 1: er.error }), "error"));
      onImported?.();
    });
  };

  return (
    <>
      {canImport && (
        <>
          <Button
            variant="secondary"
            icon={<FileDown className="h-4 w-4" />}
            loading={busy === "template"}
            onClick={() => run("template", () => downloadFile(`/data/template/${module}?${query()}`, `${module}-template.xlsx`))}
            title={t("common.downloadTheExcelTemplate")}
          >
            <span className="hidden lg:inline">{t("transfer.template")}</span>
          </Button>
          <Button
            variant="secondary"
            icon={<Upload className="h-4 w-4" />}
            loading={busy === "import"}
            onClick={() => input.current?.click()}
            title={t("transfer.importHint")}
          >
            <span className="hidden lg:inline">{t("transfer.import")}</span>
          </Button>
          <input ref={input} type="file" accept=".xlsx" className="hidden" onChange={importFile} />
        </>
      )}
      {canExport && (
        <Button
          variant="secondary"
          icon={<FileSpreadsheet className="h-4 w-4" />}
          loading={busy === "excel"}
          onClick={() => run("excel", () => downloadFile(`/data/export/excel/${module}?${query()}`, `${module}.xlsx`))}
        >
          <span className="hidden lg:inline">{t("transfer.excel")}</span>
        </Button>
      )}
      {canExport && pdf && (
        <Button
          variant="secondary"
          icon={<FileText className="h-4 w-4" />}
          loading={busy === "pdf"}
          onClick={() => run("pdf", () => downloadFile(`/data/export/pdf/${module}?${query()}`, `${module}.pdf`))}
        >
          <span className="hidden lg:inline">{t("transfer.pdf")}</span>
        </Button>
      )}
    </>
  );
}

/** Edit and delete buttons at the end of a table row. */
export function RowActions({
  onEdit,
  onDelete,
  editLabel,
  deleteLabel,
  children,
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
      {children}
      {onEdit && (
        <IconButton label={editLabel ?? t("common.edit")} size="sm" onClick={onEdit}>
          <Pencil className="h-4 w-4" />
        </IconButton>
      )}
      {onDelete && (
        <IconButton label={deleteLabel ?? t("common.delete")} size="sm" tone="danger" onClick={onDelete}>
          <Trash2 className="h-4 w-4" />
        </IconButton>
      )}
    </div>
  );
}
