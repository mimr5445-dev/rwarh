"use client";

import {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { LogIn, LogOut } from "lucide-react";
import { auth, googleAuthProvider } from "@/lib/firebase";
import { syncUserProfile } from "@/lib/firestore-store";

type FirebaseContextValue = {
  user: User | null;
  authReady: boolean;
  busy: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  busy: false,
  signIn: async () => {},
  signOut: async () => {},
});

export function useFirebaseAuth() {
  return useContext(FirebaseContext);
}

class FirebaseErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Application ErrorBoundary:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          style={{
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            padding: "2rem",
            background: "#0c0b09",
            color: "#f3ecdf",
            textAlign: "center",
          }}
        >
          <div>
            <h2>حدث خطأ غير متوقع</h2>
            <p style={{ color: "#b7aa98", marginTop: "0.5rem" }}>
              أعد تحميل الصفحة للمتابعة.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                marginTop: "1rem",
                padding: "0.6rem 1.4rem",
                borderRadius: "999px",
                background: "#e0c17a",
                color: "#1b140a",
                fontWeight: 600,
                border: "none",
                cursor: "pointer",
              }}
            >
              إعادة التحميل
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        void syncUserProfile(nextUser.uid, nextUser.displayName).catch(() => {
          // Profile sync is best-effort on auth state change
        });
      }
    });
    return unsubscribe;
  }, []);

  const signIn = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (error) {
      console.error("Google sign-in failed:", error);
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const signOut = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      await firebaseSignOut(auth);
    } catch (error) {
      console.error("Sign-out failed:", error);
    } finally {
      setBusy(false);
    }
  }, [busy]);

  return (
    <FirebaseErrorBoundary>
      <FirebaseContext.Provider value={{ user, authReady, busy, signIn, signOut }}>
        {children}
      </FirebaseContext.Provider>
    </FirebaseErrorBoundary>
  );
}

export function FirebaseAuthButton({ className = "" }: { className?: string }) {
  const { user, authReady, busy, signIn, signOut } = useFirebaseAuth();
  if (!authReady) return null;

  if (user) {
    return (
      <button
        type="button"
        onClick={() => void signOut()}
        disabled={busy}
        className={className}
        title={user.displayName || "تسجيل الخروج"}
      >
        <LogOut size={14} />
        <span>{user.displayName?.split(" ")[0] || "خروج"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void signIn()}
      disabled={busy}
      className={className}
      title="تسجيل الدخول بـ Google لحفظ المشاريع سحابيًا"
    >
      <LogIn size={14} />
      <span>دخول Google</span>
    </button>
  );
}
