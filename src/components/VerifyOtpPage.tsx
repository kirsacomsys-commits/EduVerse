import {
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { UserRole } from "../App";
import { sendLoginOtp, verifyLoginOtp } from "../services/eduverseService";

interface VerifyOtpPageProps {
  email: string;
  role: UserRole;
  onBack: () => void;
  onVerified: () => void;
}

const OTP_LENGTH = 6;
const RESEND_SECONDS = 60;

export default function VerifyOtpPage({
  email,
  role,
  onBack,
  onVerified,
}: VerifyOtpPageProps) {
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [secondsLeft, setSecondsLeft] = useState<number>(RESEND_SECONDS);
  const [error, setError] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isResending, setIsResending] = useState<boolean>(false);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft]);

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, "");
    setError("");
    setStatusMessage("");

    if (!cleaned) {
      const updated = [...digits];
      updated[index] = "";
      setDigits(updated);
      return;
    }

    const nextDigits = [...digits];
    let cursor = index;
    for (const char of cleaned) {
      if (cursor >= OTP_LENGTH) break;
      nextDigits[cursor] = char;
      cursor++;
    }
    setDigits(nextDigits);

    const nextFocusIndex = Math.min(cursor, OTP_LENGTH - 1);
    inputRefs.current[nextFocusIndex]?.focus();
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (!digits[index] && index > 0) {
        const updated = [...digits];
        updated[index - 1] = "";
        setDigits(updated);
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);
    if (!pasted) return;

    const updated = Array(OTP_LENGTH).fill("");
    pasted.split("").forEach((char, idx) => {
      updated[idx] = char;
    });
    setDigits(updated);
    setError("");

    const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || isResending) return;
    setError("");
    setStatusMessage("");
    setIsResending(true);

    try {
      await sendLoginOtp(email);
      setDigits(Array(OTP_LENGTH).fill(""));
      setSecondsLeft(RESEND_SECONDS);
      setStatusMessage(
        `A new 6-digit verification code was sent to ${email || "your email"}.`
      );
      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not resend OTP code."
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const code = digits.join("");

    if (code.length < OTP_LENGTH) {
      setError("Please enter all 6 digits of the verification code.");
      return;
    }

    setError("");
    setIsVerifying(true);

    try {
      await verifyLoginOtp(email, code);
      onVerified();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "OTP verification failed."
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const formattedTimer = `00:${String(secondsLeft).padStart(2, "0")}`;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/95 p-8 shadow-2xl">
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-medium text-slate-400 transition hover:text-white"
        >
          ← Back to Sign In
        </button>

        <div className="mt-4">
          <span className="inline-block rounded-full bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-300">
            {role} Verification
          </span>
          <h1 className="mt-3 text-2xl font-bold text-white">
            Verify Your Identity
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Enter the 6-digit code sent to{" "}
            <span className="font-medium text-slate-200">
              {email || "your registered account"}
            </span>
            .
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <div className="flex justify-between gap-2">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={digit}
                aria-label={`OTP digit ${index + 1}`}
                onChange={(e) => handleDigitChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onPaste={handlePaste}
                className="h-12 w-11 rounded-xl border border-slate-700 bg-slate-950 text-center text-lg font-bold text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 sm:h-13 sm:w-12"
              />
            ))}
          </div>

          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {error}
            </p>
          )}

          {statusMessage && (
            <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {statusMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isVerifying}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isVerifying ? "Verifying..." : "Verify & Continue"}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400">
          <span>
            Code expires in:{" "}
            <strong className="text-slate-200">{formattedTimer}</strong>
          </span>

          <button
            type="button"
            onClick={handleResend}
            disabled={secondsLeft > 0 || isResending}
            className="font-semibold text-blue-400 transition hover:text-blue-300 disabled:cursor-not-allowed disabled:text-slate-600"
          >
            {isResending ? "Sending..." : "Resend Code"}
          </button>
        </div>
      </div>
    </div>
  );
}