import { useState } from "react";
import LoginPage from "./components/LoginPage";
import VerifyOtpPage from "./components/VerifyOtpPage";
import DashboardPage from "./components/DashboardPage";

export type UserRole = "Student" | "Faculty" | "Staff" | "Admin";
export type AppStep = "login" | "verify" | "dashboard";

export default function App() {
  const [step, setStep] = useState<AppStep>("login");
  const [role, setRole] = useState<UserRole>("Student");
  const [email, setEmail] = useState<string>("");

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {step === "login" && (
        <LoginPage
          selectedRole={role}
          onSelectRole={setRole}
          onProceedToOtp={(userEmail) => {
            setEmail(userEmail);
            setStep("verify");
          }}
        />
      )}

      {step === "verify" && (
        <VerifyOtpPage
          email={email}
          role={role}
          onBack={() => setStep("login")}
          onVerified={() => setStep("dashboard")}
        />
      )}

      {step === "dashboard" && (
        <DashboardPage
          role={role}
          email={email}
          onLogout={() => setStep("login")}
        />
      )}
    </div>
  );
}