"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { authService, User } from "@/lib/auth";
import { UserRole, canCreateUsers, getRoleDisplayName } from "@/lib/roles";
import api from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { AppShell } from "@/components/AppShell";
import { TableSkeleton, Skeleton } from "@/components/Skeleton";
import PermissionManager from "@/components/PermissionManager";
import { clean, apiError } from "@/lib/forms";
import { tEnum, fmtDate, t } from "@/lib/i18n";
import { LANGS } from "@/lib/i18n/core";

const ROLE_LEVEL = (role: string): "synod" | "presbytery" | "parish" | "community" => {
  if (role === "SUPERADMIN" || role.startsWith("CHURCH_")) return "synod";
  if (role.startsWith("PRESBYTERY_")) return "presbytery";
  if (role.startsWith("PARISH_") || ["REVEREND", "DEACON", "EVANGELIST"].includes(role)) return "parish";
  return "community";
};
const roleLevel = ROLE_LEVEL;


export default function UsersPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"toggle" | "delete" | null>(null);
  const [confirmUser, setConfirmUser] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<"details" | "permissions">("details");
  const [editForm, setEditForm] = useState({
    firstName: "",
      lastName: "",
      email: "",
      role: UserRole.MEMBER,
      isActive: true,
      password: "",
      customRoleId: "",
      presbyteryId: "",
      parishId: "",
      communityId: "",
      preferredLanguage: "",
  });
  const [customRoles, setCustomRoles] = useState<any[]>([]);
  const [presbyteries, setPresbyteries] = useState<any[]>([]);
  const [parishes, setParishes] = useState<any[]>([]);
  const [communities, setCommunities] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    const currentUser = authService.getUser();
    if (!currentUser) {
      router.push("/login");
      return;
    }
    setUser(currentUser);
    loadUsers();
  }, [router]);

  useEffect(() => {
    setPage(1);
  }, [users.length]);

  const loadUsers = async () => {
    try {
      const usersRes = await api.get("/users");
      setUsers(usersRes.data);
      const me = authService.getUser();
      // Custom roles are only for the system administrator; unit lists are limited to the viewer's part of the church.
      if (me?.role === UserRole.SUPERADMIN) api.get("/roles").then((r) => setCustomRoles(r.data)).catch(() => undefined);
      api.get("/presbyteries").then((r) => setPresbyteries(r.data)).catch(() => undefined);
      api.get("/parishes").then((r) => setParishes(r.data)).catch(() => undefined);
      api.get("/communities").then((r) => setCommunities(r.data)).catch(() => undefined);
    } catch (error) {
      console.error("Failed to load users:", error);
    } finally {
      setLoading(false);
    }
  };


  const roleOptions = useMemo(() => Object.values(UserRole).filter((r) => r !== UserRole.SUPERADMIN), []);
  const isAdmin = user?.role === UserRole.SUPERADMIN;

  const openModal = (u: any) => {
    setSelectedUser(u);
    setEditForm({
      firstName: u.firstName || "",
      lastName: u.lastName || "",
      email: u.email || "",
      role: u.role || UserRole.MEMBER,
      isActive: u.isActive ?? true,
      password: "",
      customRoleId: u.customRoleId || "",
      presbyteryId: u.presbyteryId || "",
      parishId: u.parishId || "",
      communityId: u.communityId || "",
      preferredLanguage: u.preferredLanguage || "",
    });
    setActiveTab("details");
    setModalOpen(true);
  };

  const openCreateModal = () => {
    setSelectedUser(null);
    setEditForm({
      firstName: "",
      lastName: "",
      email: "",
      role: UserRole.MEMBER,
      isActive: true,
      password: "",
      customRoleId: "",
      presbyteryId: "",
      parishId: "",
      communityId: "",
      preferredLanguage: "",
    });
    setActiveTab("details");
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setSelectedUser(null);
    setActiveTab("details");
    setEditForm({
      firstName: "",
      lastName: "",
      email: "",
      role: UserRole.MEMBER,
      isActive: true,
      password: "",
      customRoleId: "",
      presbyteryId: "",
      parishId: "",
      communityId: "",
      preferredLanguage: "",
    });
  };

  const handleEditChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    const nextValue =
      e.target instanceof HTMLInputElement && e.target.type === "checkbox"
        ? e.target.checked
        : value;
    setEditForm((prev) => ({
      ...prev,
      [name]: nextValue,
    }));
  };

  const saveUser = async () => {
    setSaving(true);
    try {
      const level = roleLevel(editForm.role);
      const payload: any = clean({
        firstName: editForm.firstName,
        lastName: editForm.lastName,
        email: editForm.email,
        role: editForm.role,
        isActive: editForm.isActive,
        // Each role belongs to one unit of the church: send only the unit its level needs.
        presbyteryId: level === "presbytery" ? editForm.presbyteryId : undefined,
        parishId: level === "parish" ? editForm.parishId : undefined,
        communityId: level === "community" ? editForm.communityId : undefined,
        preferredLanguage: editForm.preferredLanguage,
      });
      if (isAdmin) payload.customRoleId = editForm.customRoleId || undefined;
      if (editForm.password) {
        payload.password = editForm.password;
      }

      if (selectedUser) {
        await api.patch(`/users/${selectedUser.id}`, payload);
        addToast(t("users.accountSaved"), "success");
      } else {
        await api.post(`/users`, payload);
        addToast(t("users.accountCreated"), "success");
      }
      await loadUsers();
      closeModal();
    } catch (error: any) {
      addToast(apiError(error), "error");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u: any) => {
    try {
      await api.patch(`/users/${u.id}`, { isActive: !u.isActive });
      addToast(u.isActive ? t("users.accountDeactivated") : t("users.accountActivated"));
      await loadUsers();
    } catch (error: any) {
      addToast(apiError(error), "error");
    }
  };

  const deleteUser = async (u: any) => {
    setDeleting(true);
    try {
      await api.delete(`/users/${u.id}`);
      addToast(t("users.accountDeleted"));
      await loadUsers();
      if (selectedUser?.id === u.id) {
        closeModal();
      }
    } catch (error: any) {
      addToast(apiError(error), "error");
    } finally {
      setDeleting(false);
    }
  };

  if (loading || !user) {
    return (
      <AppShell
        title={t("common.users2")}
        subtitle={t("users.whoCanUseTheSystemAnd")}
        userName={user ? `${user.firstName} ${user.lastName}` : "Loading..."}
        userRole={user?.role}
      >
        <div className="flex justify-end mb-4">
          <Skeleton className="h-10 w-32" />
        </div>
        <TableSkeleton rows={10} columns={5} />
      </AppShell>
    );
  }

  const canManageUsers = canCreateUsers(user.role);
  const totalPages = Math.max(1, Math.ceil(users.length / pageSize));
  const paginatedUsers = users.slice((page - 1) * pageSize, page * pageSize);

  return (
    <AppShell
      title={t("common.users2")}
      subtitle={t("users.whoCanUseTheSystemAnd")}
      userName={`${user.firstName} ${user.lastName}`}
      userRole={user.role}
    >
      <>
        <div className="flex justify-end mb-4">
          {canManageUsers && (
            <button onClick={openCreateModal} className="btn btn-primary">
              {t("users.newAccount")}
            </button>
          )}
        </div>
        <div className="bg-white border border-[var(--border-subtle)] rounded-lg shadow-sm overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr>
                <th>{t("users.name")}</th>
                <th>{t("common.email")}</th>
                <th>{t("users.role")}</th>
                <th>{t("common.status")}</th>
                <th className="text-right">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {paginatedUsers.map((u) => (
                <tr key={u.id}>
                  <td className="font-medium">
                    {u.firstName} {u.lastName}
                  </td>
                  <td className="text-sm text-gray-700">{u.email}</td>
                  <td>
                    <span className="badge badge-info">{getRoleDisplayName(u.role)}</span>
                    {u.customRole && (
                      <span className="ml-2 text-xs text-blue-600 font-bold uppercase tracking-widest">({u.customRole.name})</span>
                    )}
                  </td>
                  <td className="text-sm text-gray-700">
                    <span className={u.isActive ? "badge badge-success" : "badge badge-muted"}>
                      {u.isActive ? t("common.active") : t("common.inactive")}
                    </span>
                  </td>
                  <td className="text-right space-x-2">
                    {canManageUsers ? (
                      <>
                        <button
                          onClick={() => openModal(u)}
                          className="btn btn-ghost btn-sm"
                        >
                          {t("users.open")}
                        </button>
                        <button
                          onClick={() => {
                            setConfirmOpen(true);
                            setConfirmAction("toggle");
                            setConfirmUser(u);
                          }}
                          className={`btn btn-sm ${u.isActive ? "btn-warn" : "btn-primary"
                            }`}
                        >
                          {u.isActive ? t("common.deactivate") : t("users.activate")}
                        </button>
                        <button
                          onClick={() => {
                            setConfirmOpen(true);
                            setConfirmAction("delete");
                            setConfirmUser(u);
                          }}
                          disabled={deleting}
                          className="btn btn-danger btn-sm"
                        >
                          {t("common.delete")}
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-gray-400">{t("users.viewOnly")}</span>
                    )}
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-6 text-sm text-gray-500">
                    {t("users.noAccountsFound")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {users.length > 0 && (
          <div className="flex items-center justify-between mt-4 text-sm text-gray-700">
            <div>
              {t("users.pageOfAccounts", { 0: page, 1: totalPages, 2: users.length })}
            </div>
            <div className="flex gap-2">
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                {t("users.previous")}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                {t("users.next")}
              </button>
            </div>
          </div>
        )}

        {/* Enhanced Modal with Tabs */}
        {modalOpen && (
          <div className="modal-overlay">
            <div className="modal-card max-w-4xl">
              <div className="modal-header">
                <div className="flex justify-between items-center w-full">
                  <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                    {selectedUser ? `${selectedUser.firstName} ${selectedUser.lastName}` : t("users.newAccount")}
                  </h3>
                  <button
                    onClick={closeModal}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    aria-label={t("users.close")}
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Extra permissions: only the system administrator can grant them */}
              {isAdmin && selectedUser && (
                <div className="border-b border-gray-200">
                  <nav className="flex -mb-px">
                    <button
                      onClick={() => setActiveTab("details")}
                      className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === "details"
                        ? "border-brand-green-500 text-brand-green-700"
                        : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}
                    >
                      {t("users.account")}
                    </button>
                    <button
                      onClick={() => setActiveTab("permissions")}
                      className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === "permissions"
                        ? "border-brand-green-500 text-brand-green-700"
                        : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}
                    >
                      {t("users.extraPermissions")}
                    </button>
                  </nav>
                </div>
              )}

              <div className="modal-body">
                {activeTab === "details" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="label">{t("common.firstName2")}</label>
                        <input
                          name="firstName"
                          value={editForm.firstName}
                          onChange={handleEditChange}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="label">{t("common.lastName2")}</label>
                        <input
                          name="lastName"
                          value={editForm.lastName}
                          onChange={handleEditChange}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="label">{t("common.email")}</label>
                        <input
                          type="email"
                          name="email"
                          value={editForm.email}
                          onChange={handleEditChange}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="label">{t("users.role2")}</label>
                        <select
                          name="role"
                          value={editForm.role}
                          onChange={handleEditChange}
                          className="input"
                        >
                          {roleOptions.map((role) => (
                            <option key={role} value={role}>
                              {tEnum("role", role)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {roleLevel(editForm.role) === "presbytery" && (
                        <div>
                          <label className="label">{t("common.presbytery")}</label>
                          <select name="presbyteryId" value={editForm.presbyteryId} onChange={handleEditChange} className="input" required>
                            <option value="">{t("users.choose")}</option>
                            {presbyteries.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                          </select>
                        </div>
                      )}
                      {roleLevel(editForm.role) === "parish" && (
                        <div>
                          <label className="label">{t("common.parish")}</label>
                          <select name="parishId" value={editForm.parishId} onChange={handleEditChange} className="input" required>
                            <option value="">{t("users.choose")}</option>
                            {parishes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                          </select>
                        </div>
                      )}
                      {roleLevel(editForm.role) === "community" && (
                        <div>
                          <label className="label">{t("common.community")}</label>
                          <select name="communityId" value={editForm.communityId} onChange={handleEditChange} className="input" required>
                            <option value="">{t("users.choose")}</option>
                            {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="label">{t("users.languageForEmails")}</label>
                        <select name="preferredLanguage" value={editForm.preferredLanguage} onChange={handleEditChange} className="input">
                          <option value="">{t("common.systemDefault")}</option>
                          {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                        </select>
                      </div>

                      {/* Custom Role Selection */}
                      {isAdmin && <div className="md:col-span-2">
                        <label className="label">{t("users.customRoleReplacesTheRoleS")}</label>
                        <select
                          name="customRoleId"
                          value={editForm.customRoleId}
                          onChange={handleEditChange}
                          className="w-full px-4 py-3 bg-epr-green-50 border border-epr-green-100 rounded-xl outline-none focus:ring-4 focus:ring-epr-green-500/10 font-bold text-epr-green-700"
                        >
                          <option value="">{t("users.noneStandardPermissions")}</option>
                          {customRoles.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.name} ({tEnum("roleLevel", role.level)})
                            </option>
                          ))}
                        </select>
                        <p className="text-[10px] text-gray-400 uppercase tracking-widest mt-1 ml-1">{t("users.aCustomRoleReplacesTheStandard")}</p>
                      </div>}

                      <div className="flex items-center space-x-2 mt-6">
                        <input
                          id="isActiveModal"
                          name="isActive"
                          type="checkbox"
                          checked={editForm.isActive}
                          onChange={handleEditChange}
                          className="h-4 w-4 text-brand-green-600 border-gray-300 rounded"
                        />
                        <label htmlFor="isActiveModal" className="text-sm text-[var(--text-secondary)]">
                          {t("common.active")}
                        </label>
                      </div>
                    </div>
                    {selectedUser?.createdAt && (
                      <div className="text-sm text-gray-500">
                        {t("users.created")} {fmtDate(selectedUser.createdAt, true)}
                      </div>
                    )}
                    {!selectedUser && !editForm.password && (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-4">
                        <p className="text-sm text-blue-800">
                          {t("users.withoutAPasswordThePersonReceives")}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  // Permissions Tab
                  selectedUser && (
                    <PermissionManager
                      userId={selectedUser.id}
                      userName={`${selectedUser.firstName} ${selectedUser.lastName}`}
                    />
                  )
                )}
              </div>

              {activeTab === "details" && (
                <div className="modal-footer">
                  {selectedUser && (
                    <button
                      onClick={() => deleteUser(selectedUser)}
                      disabled={deleting}
                      className="btn btn-danger"
                    >
                      {deleting ? t("users.deleting") : t("common.delete")}
                    </button>
                  )}
                  <button
                    onClick={saveUser}
                    disabled={saving}
                    className="btn btn-primary"
                  >
                    {saving ? t("common.saving2") : selectedUser ? t("common.saveChanges2") : t("common.add")}
                  </button>
                </div>
              )}
            </div>
          </div>
        )
        }

        {/* Confirmation Dialog */}
        {
          confirmOpen && confirmUser && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 px-4">
              <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
                <div className="px-6 py-4 border-b">
                  <h3 className="text-lg font-semibold text-gray-900">{t("users.pleaseConfirm")}</h3>
                </div>
                <div className="px-6 py-4 space-y-2">
                  <p className="text-sm text-gray-700">
                    {confirmAction === "delete"
                      ? t("users.deleteTheAccountOfThisCannot", { 0: confirmUser.firstName, 1: confirmUser.lastName })
                      : confirmUser.isActive ? t("users.deactivateTheAccountOf", { 0: confirmUser.firstName, 1: confirmUser.lastName }) : t("users.activateTheAccountOf", { 0: confirmUser.firstName, 1: confirmUser.lastName })}
                  </p>
                </div>
                <div className="px-6 py-4 border-t flex justify-end space-x-3">
                  <button
                    onClick={() => {
                      setConfirmOpen(false);
                      setConfirmAction(null);
                      setConfirmUser(null);
                    }}
                    className="btn btn-ghost"
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    onClick={async () => {
                      if (!confirmUser || !confirmAction) return;
                      setConfirmOpen(false);
                      if (confirmAction === "toggle") {
                        await toggleActive(confirmUser);
                      } else if (confirmAction === "delete") {
                        await deleteUser(confirmUser);
                      }
                      setConfirmAction(null);
                      setConfirmUser(null);
                    }}
                    className={`btn ${confirmAction === "delete" ? "btn-danger" : "btn-primary"
                      }`}
                  >
                    {t("users.confirm")}
                  </button>
                </div>
              </div>
            </div>
          )
        }
      </>
    </AppShell >
  );
}
