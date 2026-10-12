import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from "firebase/auth";

let app: FirebaseApp | null = null;
let confirmation: ConfirmationResult | null = null;
let verifier: RecaptchaVerifier | null = null;

// Real OTP off for now. 123456 passes everything.
// Flip to false to bring real SMS back. Nothing else changes.
export const OTP_BYPASS = true;
export const OTP_BYPASS_CODE = "123456";

function firebaseApp(): FirebaseApp | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID as string | undefined;
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  if (!app) {
    const existing = getApps();
    app = existing.length > 0 ? existing[0] : initializeApp({ apiKey, authDomain, projectId, appId });
  }
  return app;
}

export function isPhoneOtpConfigured(): boolean {
  return firebaseApp() !== null;
}

function ensureVerifier(): RecaptchaVerifier {
  const fbApp = firebaseApp();
  if (!fbApp) throw new Error("Phone OTP is not configured");
  if (!verifier) {
    verifier = new RecaptchaVerifier(getAuth(fbApp), "otp-recaptcha", { size: "invisible" });
  }
  return verifier;
}

export async function sendPhoneOtp(phone10: string): Promise<void> {
  if (OTP_BYPASS) return;
  const fbApp = firebaseApp();
  if (!fbApp) throw new Error("Phone OTP is not configured");
  confirmation = await signInWithPhoneNumber(getAuth(fbApp), `+91${phone10}`, ensureVerifier());
}

export async function verifyPhoneOtp(code: string): Promise<void> {
  if (OTP_BYPASS) {
    if (code !== OTP_BYPASS_CODE) throw new Error("Invalid OTP. Hint: 123456");
    return;
  }
  if (!confirmation) throw new Error("Send OTP first");
  await confirmation.confirm(code);
  confirmation = null;
}

export function resetPhoneOtp(): void {
  confirmation = null;
  try {
    verifier?.clear();
  } catch {
    /* ignore */
  }
  verifier = null;
}
