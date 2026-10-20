"use client";

import { createContext, useCallback, useContext, useState } from "react";

export type LoginModalStep = "form" | "forgot";

interface LoginModalContextType {
  isOpen: boolean;
  /** Step the modal starts on for the current open. */
  initialStep: LoginModalStep;
  /** Opens on the sign-in form; pass "forgot" to open on the reset-password step. */
  open: (step?: LoginModalStep) => void;
  close: () => void;
}

const LoginModalContext = createContext<LoginModalContextType | undefined>(undefined);

export function LoginModalProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [initialStep, setInitialStep] = useState<LoginModalStep>("form");

  // `open` is often passed straight to onClick, so anything other than the
  // literal "forgot" (e.g. a click event) means the default form step.
  const open = useCallback((step?: unknown) => {
    setInitialStep(step === "forgot" ? "forgot" : "form");
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);

  return (
    <LoginModalContext.Provider value={{ isOpen, initialStep, open, close }}>
      {children}
    </LoginModalContext.Provider>
  );
}

export function useLoginModal() {
  const ctx = useContext(LoginModalContext);
  if (!ctx) throw new Error("useLoginModal must be used within LoginModalProvider");
  return ctx;
}
