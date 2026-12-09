import { FormEvent, useState } from "react";
import { UserRole } from "../App";
import CampusScene3D from "./CampusScene3D";
import { authenticateUser, sendLoginOtp } from "../services/eduverseService";

interface LoginPageProps {
  selectedRole: UserRole;
  onSelectRole: (role: UserRole) => void;
  onProceedToOtp: (email: string) => void;
}

const ROLES: UserRole[] = ["Student", "Faculty", "Staff", "Admin"];

export default function LoginPage({
  selectedRole,
  onSelectRole,
  onProceedToOtp,
}: LoginPageProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError("Please enter both email and password.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const cleanEmail = email.trim();
      await authenticateUser({
        mode,
        email: cleanEmail,
        password,
        role: selectedRole,
      });
      await sendLoginOtp(cleanEmail);
      onProceedToOtp(cleanEmail);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      <div className="flex flex-col justify-between bg-gradient-to-br from-blue-950 via-slate-900 to-slate-950 p-8 lg:p-12">
        <div>
          <span className="inline-block rounded-full bg-blue-500/15 px-3 py-1 text-xs font-semibold tracking-wider text-blue-300 uppercase">
            EduVerse Portal
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Unified Campus & Management Access
          </h1>
          <p className="mt-3 max-w-md text-sm text-slate-300">
            Sign in with your institutional account to continue to OTP
            verification and your role-based workspace.
          </p>
        </div>

        <div className="my-8">
          <CampusScene3D />
        </div>

        <p className="text-xs text-slate-400">
          Selected Portal Role:{" "}
          <strong className="text-blue-300">{selectedRole}</strong>
        </p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-8 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-2xl font-semibold text-white">
              {mode === "login" ? "Sign In" : "Create Account"}
            </h2>
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError("");
              }}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              {mode === "login" ? "Need an account?" : "Already registered?"}
            </button>
          </div>

          <div className="mt-6 grid grid-cols-4 gap-2 rounded-xl bg-slate-950 p-1.5">
            {ROLES.map((roleItem) => {
              const active = selectedRole === roleItem;
              return (
                <button
                  key={roleItem}
                  type="button"
                  onClick={() => onSelectRole(roleItem)}
                  className={`rounded-lg py-2 text-xs font-medium transition ${
                    active
                      ? "bg-blue-600 text-white shadow"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {roleItem}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@eduverse.edu"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
              />
            </div>

            {error && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
            >
              {submitting
                ? "Processing..."
                : mode === "login"
                ? "Continue to OTP Verification"
                : "Register & Send OTP"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}