"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LoginModalProvider, useLoginModal } from "@/contexts/LoginModalContext";
import { RegisterModalProvider, useRegisterModal } from "@/contexts/RegisterModalContext";
import { LoginModal } from "@/components/LoginModal";
import { RegisterModal } from "@/components/RegisterModal";

function AutoOpenModals() {
  const { open: openLogin, isOpen: isLoginOpen } = useLoginModal();
  const { open: openRegister } = useRegisterModal();
  const searchParams = useSearchParams();
  const router = useRouter();
  const hasOpenedRef = useRef(false);

  useEffect(() => {
    if (hasOpenedRef.current) return;
    if (searchParams.get("login") === "1") { hasOpenedRef.current = true; openLogin(); }
    if (searchParams.get("register") === "1") { hasOpenedRef.current = true; openRegister(); }
    // Forgot-password is a step of the login modal
    if (searchParams.get("forgot") === "1") { hasOpenedRef.current = true; openLogin("forgot"); }
  }, [searchParams, openLogin, openRegister]);

  useEffect(() => {
    if (hasOpenedRef.current && !isLoginOpen) {
      const params = new URLSearchParams(window.location.search);
      if (params.has("login") || params.has("next") || params.has("forgot")) {
        params.delete("login");
        params.delete("next");
        params.delete("forgot");
        const qs = params.toString();
        router.replace(`${window.location.pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
      }
    }
  }, [isLoginOpen, router]);

  return null;
}

export default function RootLayoutClient({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <LoginModalProvider>
          <RegisterModalProvider>
            <Suspense fallback={null}>
              <AutoOpenModals />
            </Suspense>
            {children}
            <LoginModal />
            <RegisterModal />
          </RegisterModalProvider>
        </LoginModalProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}
