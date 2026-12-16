export enum UserRole {
  SUPERADMIN = "SUPERADMIN",
  CHURCH_PRESIDENT = "CHURCH_PRESIDENT",
  CHURCH_VICE_PRESIDENT = "CHURCH_VICE_PRESIDENT",
  CHURCH_SECRETARY = "CHURCH_SECRETARY",
  CHURCH_ACCOUNTANT = "CHURCH_ACCOUNTANT",
  CHURCH_WORKER = "CHURCH_WORKER",
  PRESBYTERY_MODERATOR = "PRESBYTERY_MODERATOR",
  PRESBYTERY_VICE_MODERATOR = "PRESBYTERY_VICE_MODERATOR",
  PRESBYTERY_SECRETARY = "PRESBYTERY_SECRETARY",
  PRESBYTERY_ACCOUNTANT = "PRESBYTERY_ACCOUNTANT",
  PRESBYTERY_WORKER = "PRESBYTERY_WORKER",
  PARISH_PASTOR = "PARISH_PASTOR",
  PARISH_VICE_PASTOR = "PARISH_VICE_PASTOR",
  PARISH_SECRETARY = "PARISH_SECRETARY",
  PARISH_ACCOUNTANT = "PARISH_ACCOUNTANT",
  PARISH_WORKER = "PARISH_WORKER",
  COMMUNITY_LEADER = "COMMUNITY_LEADER",
  COMMUNITY_ASSISTANT = "COMMUNITY_ASSISTANT",
  REVEREND = "REVEREND",
  DEACON = "DEACON",
  EVANGELIST = "EVANGELIST",
  ELDER = "ELDER",
  MEMBER = "MEMBER",
}

import { tEnum } from "@/lib/i18n";
import { authService } from "@/lib/auth";

/** Whether the signed-in person may add users (decided by the API's permission map). */
export const canCreateUsers = (_role?: string): boolean => authService.can("USERS", "CREATE");

/** Role name in the current language. */
export const getRoleDisplayName = (role: string): string => tEnum("role", role);

/* Mirrors canAssignRole in the API (common/access/access-policy.ts): a role can be given, and an
   account with it managed, only by a higher level of the church or a higher office at the same
   level. The API is what enforces it; this only hides choices that would be refused. */
const LEVEL_ORDER = ["synod", "presbytery", "parish", "community"] as const;
const levelIndex = (role: string): number => {
  if (role.startsWith("CHURCH_")) return 0;
  if (role.startsWith("PRESBYTERY_")) return 1;
  if (role.startsWith("PARISH_") || ["REVEREND", "DEACON", "EVANGELIST", "ELDER"].includes(role)) return 2;
  return LEVEL_ORDER.length - 1;
};
const OFFICE_RANK: Record<string, number> = {
  CHURCH_PRESIDENT: 3, PRESBYTERY_MODERATOR: 3, PARISH_PASTOR: 3, COMMUNITY_LEADER: 3,
  CHURCH_VICE_PRESIDENT: 2, CHURCH_SECRETARY: 2, PRESBYTERY_VICE_MODERATOR: 2, PRESBYTERY_SECRETARY: 2,
  PARISH_VICE_PASTOR: 2, PARISH_SECRETARY: 2, COMMUNITY_ASSISTANT: 2,
  MEMBER: 0,
};
const rankOf = (role: string) => OFFICE_RANK[role] ?? 1;

export function outranks(actorRole: string | undefined, targetRole: string): boolean {
  if (!actorRole || targetRole === UserRole.SUPERADMIN) return false;
  if (actorRole === UserRole.SUPERADMIN) return true;
  const a = levelIndex(actorRole);
  const b = levelIndex(targetRole);
  return a !== b ? b > a : rankOf(actorRole) > rankOf(targetRole);
}
