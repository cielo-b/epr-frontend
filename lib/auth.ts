import api from "./api";

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  preferredLanguage?: "en" | "fr" | "rw" | null;
  permissions?: {
    resource: string;
    action: string;
    resourceId?: string | null;
    constraints?: Record<string, any> | null;
  }[];
  avatarUrl?: string;
  /** Linked member record, for the self-service page. */
  memberId?: string | null;
  phone?: string | null;
  presbyteryId?: string | null;
  parishId?: string | null;
  communityId?: string | null;
}

/** Resource -> allowed actions, as returned by GET /permissions/me. */
export type PermissionMap = Record<string, string[]>;

export interface LoginResponse {
  access_token: string;
  user: User;
}

export const authService = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const response = await api.post<LoginResponse>("/auth/login", {
      email,
      password,
    });
    if (typeof window !== "undefined") {
      localStorage.setItem("token", response.data.access_token);
      localStorage.setItem("user", JSON.stringify(response.data.user));
    }
    await authService.loadPermissions();
    return response.data;
  },

  /** Fetches what the user may do; the API enforces it, the UI only hides what would be refused. */
  async loadPermissions(): Promise<PermissionMap> {
    try {
      const { data } = await api.get<PermissionMap>("/permissions/me");
      if (typeof window !== "undefined") localStorage.setItem("permissions", JSON.stringify(data));
      return data;
    } catch {
      return {};
    }
  },

  getPermissions(): PermissionMap | null {
    if (typeof window === "undefined") return null;
    const raw = localStorage.getItem("permissions");
    return raw ? JSON.parse(raw) : null;
  },

  can(resource: string, action = "VIEW"): boolean {
    const user = authService.getUser();
    if (user?.role === "SUPERADMIN") return true;
    return !!authService.getPermissions()?.[resource]?.includes(action);
  },

  logout() {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("permissions");
      // Lists kept for offline use belong to this account; records still waiting to be sent
      // stay on the phone (each tagged with its author) until that person signs in again.
      for (const k of Object.keys(localStorage)) if (k.startsWith("epr-cache:") || k === "epr-offline-sent") localStorage.removeItem(k);
    }
  },

  getToken(): string | null {
    if (typeof window !== "undefined") {
      return localStorage.getItem("token");
    }
    return null;
  },

  getUser(): User | null {
    if (typeof window !== "undefined") {
      const userStr = localStorage.getItem("user");
      return userStr ? JSON.parse(userStr) : null;
    }
    return null;
  },

  async getProfile(): Promise<User> {
    const response = await api.get<User>("/auth/profile");
    if (typeof window !== "undefined") {
      localStorage.setItem("user", JSON.stringify(response.data));
    }
    return response.data;
  },

  setUser(user: User): void {
    if (typeof window !== "undefined") {
      localStorage.setItem("user", JSON.stringify(user));
    }
  },
};
