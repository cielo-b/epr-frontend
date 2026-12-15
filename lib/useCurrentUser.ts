"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authService, type User } from "@/lib/auth";

/** The signed-in user; sends the person to sign in when there is none. */
export function useCurrentUser(): User | null {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    const current = authService.getUser();
    if (!current) {
      router.push("/login");
      return;
    }
    setUser(current);
  }, [router]);
  return user;
}
