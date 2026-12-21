"use client";

import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { authService } from "@/lib/auth";
import { downloadFile } from "@/lib/files";
import { apiError } from "@/lib/forms";
import { t } from "@/lib/i18n";
import { endTask, startTask } from "@/lib/usage";
import { usePlaces } from "@/lib/usePlaces";
import { useToast } from "./ToastProvider";
import { Button, Field, Panel, SearchSelect, Select } from "./ui";

const KINDS = [
  { value: "baptism", perm: "SACRAMENTS", year: true },
  { value: "confirmation", perm: "SACRAMENTS", year: true },
  { value: "marriage", perm: "SACRAMENTS", year: true },
  { value: "funeral", perm: "SACRAMENTS", year: true },
  { value: "members", perm: "MEMBERS", year: false },
  { value: "households", perm: "MEMBERS", year: false },
] as const;

/**
 * Printed registers in the layout of the parish books, one PDF per register and year, each page
 * with a certified-copy line, signature and seal box. Printing them lets a parish retire its paper books.
 */
export function RegistersPanel() {
  const { addToast } = useToast();
  const places = usePlaces(true);
  const kinds = KINDS.filter((k) => authService.can(k.perm, "DOWNLOAD"));
  const [kind, setKind] = useState<string>(kinds[0]?.value ?? "baptism");
  const [parishId, setParishId] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!parishId && places.parishes.length) setParishId(places.parishes[0].id);
  }, [places.parishes, parishId]);

  if (!kinds.length) return null;
  const withYear = KINDS.find((k) => k.value === kind)?.year;

  const print = async () => {
    setBusy(true);
    startTask("register_print");
    try {
      const q = new URLSearchParams({ kind, parishId });
      if (withYear) q.set("year", year);
      const parish = places.parishes.find((p) => p.id === parishId);
      await downloadFile(`/reports/registers?${q}`, `${kind}-register-${parish?.code ?? "parish"}${withYear ? `-${year}` : ""}.pdf`);
      endTask("register_print");
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={t("registers.title")} description={t("registers.note")}>
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-end">
        <Field label={t("registers.which")} className="md:w-56">
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            {kinds.map((k) => <option key={k.value} value={k.value}>{t(`registers.kind.${k.value}`)}</option>)}
          </Select>
        </Field>
        <Field label={t("common.parish")} className="md:w-72">
          <SearchSelect value={parishId} onChange={setParishId} options={places.parishOptions()} />
        </Field>
        {withYear && (
          <Field label={t("reports.year")} className="md:w-32">
            <Select value={year} onChange={(e) => setYear(e.target.value)}>
              {Array.from({ length: 30 }, (_, i) => String(new Date().getFullYear() - i)).map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </Field>
        )}
        <Button icon={<BookOpen className="h-4 w-4" />} loading={busy} disabled={!parishId} onClick={print}>{t("registers.print")}</Button>
      </div>
    </Panel>
  );
}
