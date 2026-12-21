"use client";

import api from "@/lib/api";

/**
 * Times everyday tasks for the pilot (how long a certificate or a monthly report takes in the app).
 * Only the task and the seconds are sent, never what was typed.
 */
export type Task = "member_registration" | "household_registration" | "gift" | "sacrament" | "certificate" | "monthly_report" | "register_print";

const started = new Map<Task, number>();

/** Call when the person starts the task (opens the form or the page). Starting again restarts the clock. */
export function startTask(task: Task) {
  started.set(task, Date.now());
}

/** Call when the task is done (saved, downloaded). Does nothing if it was never started. */
export function endTask(task: Task) {
  const at = started.get(task);
  if (!at) return;
  started.delete(task);
  const seconds = Math.round((Date.now() - at) / 1000);
  if (seconds < 1) return;
  api.post("/pilot/timing", { task, seconds }).catch(() => undefined);
}
