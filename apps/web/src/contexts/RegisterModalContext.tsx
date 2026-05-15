"use client";

import { createContext, useContext, useState, useCallback } from "react";

export interface SelectedPlan {
  id: string;
  name: string;
  monthlyPrice: number;
  discount: number;
}

interface RegisterModalContextType {
  isOpen: boolean;
  selectedPlan: SelectedPlan | null;
  open: (plan?: SelectedPlan) => void;
  close: () => void;
}

const RegisterModalContext = createContext<RegisterModalContextType | undefined>(undefined);

export function RegisterModalProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<SelectedPlan | null>(null);

  const open = useCallback((plan?: SelectedPlan) => {
    setSelectedPlan(plan ?? null);
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  return (
    <RegisterModalContext.Provider value={{ isOpen, selectedPlan, open, close }}>
      {children}
    </RegisterModalContext.Provider>
  );
}

export function useRegisterModal() {
  const ctx = useContext(RegisterModalContext);
  if (!ctx) throw new Error("useRegisterModal must be used within RegisterModalProvider");
  return ctx;
}
