"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Award,
  BookUser,
  Building2,
  CalendarDays,
  ChevronRight,
  Church,
  Coins,
  History,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  MessageSquare,
  Receipt,
  Settings,
  ShieldCheck,
  UserCog,
  UserRound,
  Users,
  X,
  Globe,
  Landmark,
  FolderOpen,
  Megaphone,
  Smartphone,
  PiggyBank,
  ArrowUpRight,
  FileBarChart,
  Contact, Fingerprint,
  Home,
  PenLine,
  FileUp,
  SlidersHorizontal,
  Gauge } from "lucide-react";
import { t, tEnum } from "@/lib/i18n";
import { authService } from "@/lib/auth";
import { outboxItems, useBackgroundSync } from "@/lib/offline";
import { loadRules } from "@/lib/rules";
import { OutboxStatus } from "./OutboxStatus";
import { NotificationBell } from "./NotificationBell";
import { Logo } from "./Logo";
import { ThemeChoices, ThemeToggle } from "./ThemeSwitcher";
import { NotificationPermissionBanner, NotificationToggle } from "./NotificationPermission";
import LanguageSwitcher from "./LanguageSwitcher";
import { Avatar, IconButton, cn } from "./ui";

type NavItem = {
  /** Translation key. */
  label: string;
  href: string;
  icon: ReactNode;
  roles?: string[];
  /** [resource, action] the user needs (from GET /permissions/me). */
  perm?: [string, string];
  /** Shown when the user has any one of these. */
  anyPerm?: [string, string][];
  /** Only for accounts linked to a member record. */
  member?: boolean;
};

const icon = "h-[18px] w-[18px]";

/** Grouped by what the work is about, not by how the system is built. */
const NAV: { group?: string; items: NavItem[] }[] = [
  {
    items: [
      { label: "common.dashboard", href: "/epr-dashboard", icon: <LayoutDashboard className={icon} /> },
      { label: "phone.title", href: "/phone", anyPerm: [["MEMBERS", "CREATE"], ["CONTRIBUTIONS", "CREATE"], ["SACRAMENTS", "CREATE"]], icon: <PenLine className={icon} /> },
      { label: "myRecord.title", href: "/my-church", member: true, icon: <Contact className={icon} /> },
      { label: "shell.messages", href: "/chat", icon: <MessageSquare className={icon} /> },
      { label: "announce.title", href: "/announcements", perm: ["MESSAGES", "VIEW"], icon: <Megaphone className={icon} /> },
      { label: "drive.title", href: "/documents", icon: <FolderOpen className={icon} /> },
    ],
  },
  {
    group: "nav.church",
    items: [
      { label: "common.presbyteries", href: "/presbyteries", perm: ["PRESBYTERIES", "VIEW"], icon: <Map className={icon} /> },
      { label: "common.parishes", href: "/parishes", perm: ["PARISHES", "VIEW"], icon: <Church className={icon} /> },
      { label: "localChurches.title", href: "/local-churches", perm: ["COMMUNITIES", "VIEW"], icon: <Landmark className={icon} /> },
      { label: "common.communities", href: "/communities", perm: ["COMMUNITIES", "VIEW"], icon: <Building2 className={icon} /> },
      { label: "common.members", href: "/members", perm: ["MEMBERS", "VIEW"], icon: <Users className={icon} /> },
      { label: "households.title", href: "/households", perm: ["MEMBERS", "VIEW"], icon: <Home className={icon} /> },
      { label: "common.clergy", href: "/clergy", perm: ["CLERGY", "VIEW"], icon: <BookUser className={icon} /> },
      { label: "common.sacraments", href: "/sacraments", perm: ["SACRAMENTS", "VIEW"], icon: <Award className={icon} /> },
      { label: "common.events", href: "/events", perm: ["EVENTS", "VIEW"], icon: <CalendarDays className={icon} /> },
    ],
  },
  {
    group: "nav.finance",
    items: [
      { label: "common.offeringsAndContributions", href: "/contributions", perm: ["CONTRIBUTIONS", "VIEW"], icon: <Coins className={icon} /> },
      { label: "common.expenses", href: "/expenses", perm: ["EXPENSES", "VIEW"], icon: <Receipt className={icon} /> },
      { label: "payments.title", href: "/payments", perm: ["CONTRIBUTIONS", "VIEW"], icon: <Smartphone className={icon} /> },
      { label: "budgets.title", href: "/budgets", perm: ["CONTRIBUTIONS", "VIEW"], icon: <PiggyBank className={icon} /> },
      { label: "remit.title", href: "/remittances", perm: ["CONTRIBUTIONS", "VIEW"], icon: <ArrowUpRight className={icon} /> },
      { label: "reports.title", href: "/reports", anyPerm: [["CONTRIBUTIONS", "VIEW"], ["MEMBERS", "VIEW"], ["SACRAMENTS", "VIEW"]], icon: <FileBarChart className={icon} /> },
    ],
  },
  {
    group: "nav.administration",
    items: [
      { label: "common.users", href: "/users", perm: ["USERS", "VIEW"], icon: <UserCog className={icon} /> },
      { label: "website.website", href: "/website", perm: ["WEBSITE", "VIEW"], icon: <Globe className={icon} /> },
      { label: "migration.title", href: "/data/migration", perm: ["MEMBERS", "CREATE"], icon: <FileUp className={icon} /> },
      { label: "pilot.title", href: "/pilot", perm: ["MEMBERS", "VIEW"], icon: <Gauge className={icon} /> },
      { label: "rules.title", href: "/settings/rules", perm: ["SETTINGS", "UPDATE"], icon: <SlidersHorizontal className={icon} /> },
      { label: "privacy.title", href: "/data-requests", perm: ["MEMBERS", "DELETE"], icon: <Fingerprint className={icon} /> },
      { label: "shell.activityLog", href: "/admin/audit-logs", perm: ["AUDIT_LOGS", "VIEW"], icon: <History className={icon} /> },
      { label: "shell.systemAdministration", href: "/admin/dashboard", roles: ["SUPERADMIN"], icon: <ShieldCheck className={icon} /> },
      { label: "common.settings", href: "/settings", perm: ["SETTINGS", "UPDATE"], icon: <Settings className={icon} /> },
    ],
  },
];

export function attachmentUrl(path?: string | null) {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api").replace(/\/api\/?$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export interface Crumb {
  label: string;
  href?: string;
}

export function AppShell({
  title,
  subtitle,
  actions,
  breadcrumb,
  userName: initialUserName,
  userRole: initialUserRole,
  avatarUrl: initialAvatarUrl,
  children,
  onLogout,
  wide,
}: {
  title: string;
  subtitle?: string;
  /** Buttons for the page (add, export…), shown beside the title. */
  actions?: ReactNode;
  /** Path above the title; defaults to the menu group of the current page. */
  breadcrumb?: Crumb[];
  userName?: string;
  userRole?: string;
  avatarUrl?: string;
  children: ReactNode;
  onLogout?: () => void;
  /** Use the full width (calendar, chat). */
  wide?: boolean;
}) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState<any>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const current = authService.getUser();
    if (current) {
      setUser(current);
      // Sessions from before permissions were cached: fetch them once.
      if (!authService.getPermissions()) authService.loadPermissions().then(() => setUser({ ...current }));
    }
  }, []);

  const userName = initialUserName || (user ? `${user.firstName} ${user.lastName}` : "");
  const userRole = initialUserRole || user?.role || "MEMBER";
  const avatarUrl = initialAvatarUrl || user?.avatarUrl;

  // Records saved without a connection are sent from any page; the church rules are refreshed once.
  useBackgroundSync();
  useEffect(() => {
    loadRules().catch(() => undefined);
  }, []);

  const logout = useCallback(async () => {
    const waiting = await outboxItems().catch(() => []);
    if (waiting.length && !window.confirm(t("offline.signOutWaiting", { n: waiting.length }))) return;
    setMenuOpen(false);
    authService.logout();
    onLogout?.();
    router.push("/login");
  }, [onLogout, router]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setSidebarOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);

  useEffect(() => setSidebarOpen(false), [pathname]);

  const visible = (item: NavItem) =>
    (!item.roles || item.roles.includes(userRole)) && (!item.perm || authService.can(item.perm[0], item.perm[1])) && (!item.member || !!user?.memberId) &&
    (!item.anyPerm || item.anyPerm.some(([r, a]) => authService.can(r, a)));
  // The signed-in person's own pages live under /users but are not the user register.
  const ownPage = pathname.startsWith("/users/profile") || pathname.startsWith("/users/update-info") || pathname.startsWith("/users/change-password");
  const under = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  // The closest menu entry wins: /settings/rules lights "Church rules", not "Settings".
  const best = NAV.flatMap((g) => g.items.map((i) => i.href)).filter(under).sort((a, b) => b.length - a.length)[0];
  const isActive = (href: string) => !ownPage && href === best;

  const groups = NAV.map((g) => ({ ...g, items: g.items.filter(visible) })).filter((g) => g.items.length);
  const currentGroup = NAV.find((g) => g.items.some((i) => isActive(i.href)));
  const currentItem = currentGroup?.items.find((i) => isActive(i.href));
  const crumbs: Crumb[] =
    breadcrumb ??
    (currentItem && pathname !== currentItem.href
      ? [{ label: t(currentItem.label), href: currentItem.href }]
      : currentGroup?.group
        ? [{ label: t(currentGroup.group) }]
        : []);

  return (
    <div className="flex h-screen overflow-hidden bg-paper">
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-ink/40 dark:bg-black/60 md:hidden" onClick={() => setSidebarOpen(false)} aria-hidden />}

      <aside
        aria-label={t("nav.main")}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-line bg-surface transition-transform duration-200 md:static md:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="imigongo h-2 shrink-0" aria-hidden />
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-5">
          <Link href="/epr-dashboard" className="flex min-w-0 items-center" aria-label={t("shell.churchName")}>
            <Logo alt={t("shell.churchName")} className="h-11" />
          </Link>
          <IconButton label={t("common.close")} size="sm" className="md:hidden" onClick={() => setSidebarOpen(false)}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        <nav className="scrollbar-thin relative flex-1 overflow-y-auto px-3 pb-4">
          {groups.map((g, gi) => (
            <div key={gi} className={cn(gi > 0 && "mt-5")}>
              {g.group && <p className="mb-1 px-3 text-sm text-ink-3">{t(g.group)}</p>}
              <ul className="flex flex-col gap-0.5">
                {g.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative flex items-center gap-3 rounded-control px-3 py-2 text-base transition-colors",
                          active ? "bg-brand-tint font-medium text-brand" : "text-ink-2 hover:bg-paper hover:text-ink",
                        )}
                      >
                        {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-gold" aria-hidden />}
                        <span className={active ? "text-brand" : "text-ink-3"}>{item.icon}</span>
                        <span className="truncate">{t(item.label)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-3 border-t border-line-soft px-4 py-3">
          <Avatar name={userName} src={attachmentUrl(avatarUrl) || null} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-medium text-ink">{userName}</p>
            <p className="truncate text-sm text-ink-2">{tEnum("role", userRole)}</p>
          </div>
          <IconButton label={t("shell.signOut")} size="sm" onClick={logout}>
            <LogOut className="h-4 w-4" />
          </IconButton>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <IconButton label={t("nav.open")} className="-ml-2 md:hidden" onClick={() => setSidebarOpen(true)}>
              <Menu className="h-5 w-5" />
            </IconButton>
            {crumbs.length > 0 && (
              <ol className="flex min-w-0 items-center gap-1.5 text-sm text-ink-2">
                {crumbs.map((c, i) => (
                  <li key={i} className="flex min-w-0 items-center gap-1.5">
                    {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden />}
                    {c.href ? (
                      <Link href={c.href} className="truncate hover:text-ink hover:underline">{c.label}</Link>
                    ) : (
                      <span className="truncate">{c.label}</span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="relative flex items-center gap-1" ref={menuRef}>
            <OutboxStatus className="mr-1" />
            <LanguageSwitcher className="mr-2 hidden sm:flex" />
            <ThemeToggle className="hidden sm:inline-flex" />
            <NotificationBell />
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={t("shell.accountMenu")}
              className="ml-1 rounded-full"
            >
              <Avatar name={userName} src={attachmentUrl(avatarUrl) || null} size="sm" />
            </button>

            {menuOpen && (
              <div role="menu" className="absolute right-0 top-11 z-40 w-64 rounded-panel border border-line bg-surface py-1 shadow-pop">
                <div className="border-b border-line-soft px-4 py-3">
                  <p className="truncate font-medium text-ink">{userName}</p>
                  <p className="truncate text-sm text-ink-2">{tEnum("role", userRole)}</p>
                </div>
                <MenuLink href="/users/profile" icon={<UserRound className="h-4 w-4" />} onClick={() => setMenuOpen(false)}>
                  {t("shell.myProfile")}
                </MenuLink>
                {authService.can("SETTINGS", "UPDATE") && (
                  <MenuLink href="/settings" icon={<Settings className="h-4 w-4" />} onClick={() => setMenuOpen(false)}>
                    {t("common.systemSettings")}
                  </MenuLink>
                )}
                <div className="px-4 py-2 sm:hidden">
                  <LanguageSwitcher />
                </div>
                <div className="border-t border-line-soft px-4 py-3">
                  <ThemeChoices />
                </div>
                <div className="border-t border-line-soft px-4 py-2">
                  <NotificationToggle />
                </div>
                <button
                  role="menuitem"
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-3 border-t border-line-soft px-4 py-2.5 text-left text-base text-bad hover:bg-bad-tint"
                >
                  <LogOut className="h-4 w-4" />
                  {t("shell.signOut")}
                </button>
              </div>
            )}
          </div>
        </header>

        {/* relative: hidden labels (sr-only, absolutely placed) stay inside this scroll area;
            without it they stretch the whole window and leave empty space below the page. */}
        <main className="scrollbar-thin relative flex-1 overflow-y-auto">
          <div className={cn("mx-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-8", wide ? "max-w-none" : "max-w-7xl")}>
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h1 className="font-serif text-xl font-semibold text-ink sm:text-2xl">{title}</h1>
                {subtitle && <p className="mt-1 max-w-2xl text-base text-ink-2">{subtitle}</p>}
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
            {children}
          </div>
        </main>
      </div>

      <NotificationPermissionBanner />
    </div>
  );
}

function MenuLink({ href, icon, children, onClick }: { href: string; icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <Link role="menuitem" href={href} onClick={onClick} className="flex items-center gap-3 px-4 py-2.5 text-base text-ink hover:bg-paper">
      <span className="text-ink-2">{icon}</span>
      {children}
    </Link>
  );
}
