import { FormEvent, useEffect, useMemo, useState } from "react";
import { UserRole } from "../App";
import {
  createEnrollment,
  EnrollmentRecord,
  EnrollmentStatus,
  fetchEnrollments,
  logoutUser,
  updateEnrollmentStatus,
} from "../services/eduverseService";

interface DashboardPageProps {
  role: UserRole;
  email: string;
  onLogout: () => void;
}

type NavSection = "overview" | "students" | "departments" | "settings";

interface DepartmentCapacity {
  name: string;
  enrolled: number;
  capacity: number;
}

const INITIAL_DEPARTMENTS: DepartmentCapacity[] = [
  { name: "Computer Science", enrolled: 420, capacity: 500 },
  { name: "Data & AI", enrolled: 285, capacity: 320 },
  { name: "Business & Management", enrolled: 210, capacity: 300 },
  { name: "Design & Media", enrolled: 145, capacity: 200 },
];

export default function DashboardPage({
  role,
  email,
  onLogout,
}: DashboardPageProps) {
  const [activeTab, setActiveTab] = useState<NavSection>("overview");
  const [enrollments, setEnrollments] = useState<EnrollmentRecord[]>([]);
  const [loadingEnrollments, setLoadingEnrollments] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  const [departments] = useState<DepartmentCapacity[]>(INITIAL_DEPARTMENTS);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | EnrollmentStatus>(
    "All"
  );

  // Add Enrollment modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [savingEnrollment, setSavingEnrollment] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newDepartment, setNewDepartment] = useState("Computer Science");
  const [newProgram, setNewProgram] = useState("");
  const [newStatus, setNewStatus] = useState<EnrollmentStatus>("Active");

  useEffect(() => {
    let active = true;
    setLoadingEnrollments(true);
    setError("");

    fetchEnrollments()
      .then((records) => {
        if (active) setEnrollments(records);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load enrollments from Firestore."
          );
        }
      })
      .finally(() => {
        if (active) setLoadingEnrollments(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredEnrollments = useMemo(() => {
    return enrollments.filter((item) => {
      const matchesStatus =
        statusFilter === "All" || item.status === statusFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        item.studentName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q) ||
        item.program.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [enrollments, searchQuery, statusFilter]);

  const totalCapacity = useMemo(
    () => departments.reduce((acc, d) => acc + d.capacity, 0),
    [departments]
  );
  const totalEnrolled = useMemo(
    () => departments.reduce((acc, d) => acc + d.enrolled, 0),
    [departments]
  );

  const handleAddEnrollment = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || !newProgram.trim()) return;

    setSavingEnrollment(true);
    setError("");
    try {
      const created = await createEnrollment({
        studentName: newName.trim(),
        email: newEmail.trim(),
        department: newDepartment,
        program: newProgram.trim(),
        status: newStatus,
      });

      setEnrollments((prev) => [created, ...prev]);
      setNewName("");
      setNewEmail("");
      setNewProgram("");
      setNewStatus("Active");
      setShowAddModal(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save enrollment."
      );
    } finally {
      setSavingEnrollment(false);
    }
  };

  const handleStatusChange = async (
    id: string,
    nextStatus: EnrollmentStatus
  ) => {
    setError("");
    const previous = enrollments;
    setEnrollments((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: nextStatus } : item
      )
    );

    try {
      await updateEnrollmentStatus(id, nextStatus);
    } catch (err) {
      setEnrollments(previous);
      setError(
        err instanceof Error ? err.message : "Could not update status."
      );
    }
  };

  const handleSignOut = async () => {
    try {
      await logoutUser();
    } finally {
      onLogout();
    }
  };

  const statusBadgeClass = (status: EnrollmentStatus) => {
    switch (status) {
      case "Active":
        return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
      case "Pending":
        return "bg-amber-500/15 text-amber-300 border-amber-500/30";
      case "Completed":
        return "bg-blue-500/15 text-blue-300 border-blue-500/30";
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-64 flex-col justify-between border-r border-slate-800 bg-slate-900/70 p-5 md:flex">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 font-bold text-white">
              E
            </div>
            <div>
              <p className="text-sm font-bold text-white">EduVerse</p>
              <p className="text-xs text-slate-400">{role} Workspace</p>
            </div>
          </div>

          <nav className="mt-8 space-y-1.5">
            {(
              [
                ["overview", "Overview"],
                ["students", "Enrollments"],
                ["departments", "Departments"],
                ["settings", "Account & Role"],
              ] as Array<[NavSection, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`flex w-full items-center rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  activeTab === key
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
          <p className="truncate text-xs font-medium text-slate-200">
            {email || "signed-in@eduverse.edu"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Role: {role}</p>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-3 w-full rounded-lg border border-slate-700 py-1.5 text-xs font-medium text-slate-300 transition hover:border-red-500/50 hover:text-red-300"
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/50 px-6 py-4">
          <div>
            <h1 className="text-xl font-bold text-white capitalize">
              {activeTab === "students" ? "Enrollments" : activeTab}
            </h1>
            <p className="text-xs text-slate-400">
              Logged in as <span className="text-blue-300">{role}</span> •{" "}
              {email || "campus.user@eduverse.edu"}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
            >
              + New Enrollment
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 md:hidden"
            >
              Logout
            </button>
          </div>
        </header>

        <main className="space-y-6 p-6">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {(activeTab === "overview" || activeTab === "students") && (
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <p className="text-xs text-slate-400">Total Enrolled</p>
                <p className="mt-2 text-2xl font-bold text-white">
                  {totalEnrolled.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-emerald-400">
                  Across {departments.length} departments
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <p className="text-xs text-slate-400">Seat Capacity</p>
                <p className="mt-2 text-2xl font-bold text-white">
                  {totalCapacity.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {Math.round((totalEnrolled / totalCapacity) * 100)}% utilized
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <p className="text-xs text-slate-400">Active Records</p>
                <p className="mt-2 text-2xl font-bold text-white">
                  {enrollments.filter((e) => e.status === "Active").length}
                </p>
                <p className="mt-1 text-xs text-blue-300">
                  Current cohort tracking
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <p className="text-xs text-slate-400">Pending Approvals</p>
                <p className="mt-2 text-2xl font-bold text-white">
                  {enrollments.filter((e) => e.status === "Pending").length}
                </p>
                <p className="mt-1 text-xs text-amber-300">
                  Awaiting verification
                </p>
              </div>
            </section>
          )}

          {(activeTab === "overview" || activeTab === "students") && (
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Recent Enrollments
                  </h2>
                  <p className="text-xs text-slate-400">
                    Synced with Firestore `enrollments` collection.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search enrollments..."
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  />
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as "All" | EnrollmentStatus)
                    }
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Active">Active</option>
                    <option value="Pending">Pending</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-3 pr-4">ID</th>
                      <th className="py-3 pr-4">Student</th>
                      <th className="py-3 pr-4">Department</th>
                      <th className="py-3 pr-4">Program</th>
                      <th className="py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {loadingEnrollments ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-8 text-center text-xs text-slate-400"
                        >
                          Loading enrollments...
                        </td>
                      </tr>
                    ) : (
                      filteredEnrollments.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-800/30">
                          <td className="py-3.5 pr-4 font-mono text-xs text-slate-400">
                            {row.id.slice(0, 8)}
                          </td>
                          <td className="py-3.5 pr-4">
                            <p className="font-medium text-white">
                              {row.studentName}
                            </p>
                            <p className="text-xs text-slate-400">{row.email}</p>
                          </td>
                          <td className="py-3.5 pr-4 text-xs text-slate-300">
                            {row.department}
                          </td>
                          <td className="py-3.5 pr-4 text-xs text-slate-300">
                            {row.program}
                          </td>
                          <td className="py-3.5">
                            <select
                              value={row.status}
                              aria-label={`Status for ${row.studentName}`}
                              onChange={(e) =>
                                handleStatusChange(
                                  row.id,
                                  e.target.value as EnrollmentStatus
                                )
                              }
                              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium outline-none ${statusBadgeClass(
                                row.status
                              )}`}
                            >
                              <option
                                value="Active"
                                className="bg-slate-900 text-white"
                              >
                                Active
                              </option>
                              <option
                                value="Pending"
                                className="bg-slate-900 text-white"
                              >
                                Pending
                              </option>
                              <option
                                value="Completed"
                                className="bg-slate-900 text-white"
                              >
                                Completed
                              </option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}

                    {!loadingEnrollments && filteredEnrollments.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-8 text-center text-xs text-slate-400"
                        >
                          No matching enrollment records found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {(activeTab === "overview" || activeTab === "departments") && (
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h2 className="text-base font-semibold text-white">
                Department Capacity
              </h2>
              <p className="text-xs text-slate-400">
                Current seat allocation across active academic units.
              </p>

              <div className="mt-4 space-y-4">
                {departments.map((dept) => {
                  const pct = Math.min(
                    100,
                    Math.round((dept.enrolled / dept.capacity) * 100)
                  );
                  return (
                    <div key={dept.name}>
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-200">
                          {dept.name}
                        </span>
                        <span className="text-slate-400">
                          {dept.enrolled} / {dept.capacity} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-blue-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {activeTab === "settings" && (
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h2 className="text-base font-semibold text-white">
                Session & Role Details
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <p className="text-xs text-slate-400">Active Role</p>
                  <p className="mt-1 text-sm font-semibold text-white">{role}</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <p className="text-xs text-slate-400">Account Email</p>
                  <p className="mt-1 text-sm font-semibold text-white">
                    {email || "campus.user@eduverse.edu"}
                  </p>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Add Enrollment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white">Add Enrollment</h3>
            <p className="mt-1 text-xs text-slate-400">
              Create a new student enrollment record in Firestore.
            </p>

            <form onSubmit={handleAddEnrollment} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs text-slate-300">
                  Student Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Full name"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300">Email</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="student@eduverse.edu"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300">
                  Department
                </label>
                <select
                  value={newDepartment}
                  onChange={(e) => setNewDepartment(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                >
                  {departments.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300">Program</label>
                <input
                  type="text"
                  required
                  value={newProgram}
                  onChange={(e) => setNewProgram(e.target.value)}
                  placeholder="e.g., BS Computer Science"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300">Status</label>
                <select
                  value={newStatus}
                  onChange={(e) =>
                    setNewStatus(e.target.value as EnrollmentStatus)
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                >
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEnrollment}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                >
                  {savingEnrollment ? "Saving..." : "Save Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}