"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/ui";

/** Old address of the dashboard: sends people on to the current one. */
export default function DashboardRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/epr-dashboard");
  }, [router]);
  return <Loading />;
}
