"use client";

import { createContext, useContext, useState } from "react";

interface ForgotPasswordModalContextType {
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

const ForgotPasswordModalContext = createContext<ForgotPasswordModalContextType | undefined>(undefined);

export function ForgotPasswordModalProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <ForgotPasswordModalContext.Provider
      value={{ isOpen, open: () => setIsOpen(true), close: () => setIsOpen(false) }}
    >
      {children}
    </ForgotPasswordModalContext.Provider>
  );
}

export function useForgotPasswordModal() {
  const ctx = useContext(ForgotPasswordModalContext);
  if (!ctx) throw new Error("useForgotPasswordModal must be used within ForgotPasswordModalProvider");
  return ctx;
}
