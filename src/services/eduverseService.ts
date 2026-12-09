import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import { UserRole } from "../App";

export type EnrollmentStatus = "Active" | "Pending" | "Completed";

export interface EnrollmentRecord {
  id: string;
  studentName: string;
  email: string;
  department: string;
  program: string;
  status: EnrollmentStatus;
}

export async function authenticateUser(params: {
  mode: "login" | "register";
  email: string;
  password: string;
  role: UserRole;
}) {
  const { mode, email, password, role } = params;
  const credential =
    mode === "register"
      ? await createUserWithEmailAndPassword(auth, email, password)
      : await signInWithEmailAndPassword(auth, email, password);

  const userRef = doc(db, "users", credential.user.uid);
  await setDoc(
    userRef,
    {
      email: credential.user.email ?? email,
      role,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return credential.user;
}

export async function sendLoginOtp(email: string): Promise<string> {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const normalizedEmail = email.trim().toLowerCase();

  await setDoc(doc(db, "otpCodes", normalizedEmail), {
    email: normalizedEmail,
    code,
    expiresAt: Date.now() + 5 * 60 * 1000,
    verified: false,
    updatedAt: serverTimestamp(),
  });

  // Note: Production mein yahan Cloud Function / email API se `code` user ko bhejein.
  return code;
}

export async function verifyLoginOtp(email: string, enteredCode: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const snap = await getDoc(doc(db, "otpCodes", normalizedEmail));

  if (!snap.exists()) {
    throw new Error("No active OTP request found. Please resend the code.");
  }

  const data = snap.data() as {
    code: string;
    expiresAt: number;
    verified?: boolean;
  };

  if (Date.now() > data.expiresAt) {
    throw new Error("This OTP code has expired. Please request a new one.");
  }

  if (data.code !== enteredCode.trim()) {
    throw new Error("Invalid 6-digit verification code.");
  }

  await updateDoc(doc(db, "otpCodes", normalizedEmail), {
    verified: true,
    verifiedAt: serverTimestamp(),
  });
}

export async function fetchEnrollments(): Promise<EnrollmentRecord[]> {
  const q = query(collection(db, "enrollments"), orderBy("createdAt", "desc"));
  const snapshot = await getDocs(q);

  return snapshot.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      studentName: String(data.studentName ?? ""),
      email: String(data.email ?? ""),
      department: String(data.department ?? "Computer Science"),
      program: String(data.program ?? ""),
      status: (data.status as EnrollmentStatus) ?? "Active",
    };
  });
}

export async function createEnrollment(
  record: Omit<EnrollmentRecord, "id">
): Promise<EnrollmentRecord> {
  const docRef = await addDoc(collection(db, "enrollments"), {
    ...record,
    createdAt: serverTimestamp(),
  });

  return { id: docRef.id, ...record };
}

export async function updateEnrollmentStatus(
  id: string,
  status: EnrollmentStatus
) {
  await updateDoc(doc(db, "enrollments", id), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export async function logoutUser() {
  await signOut(auth);
}