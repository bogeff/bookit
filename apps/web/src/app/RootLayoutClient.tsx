"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { LoginModalProvider, useLoginModal } from "@/contexts/LoginModalContext";
import { RegisterModalProvider, useRegisterModal } from "@/contexts/RegisterModalContext";
import { ForgotPasswordModalProvider, useForgotPasswordModal } from "@/contexts/ForgotPasswordModalContext";
import { LoginModal } from "@/components/LoginModal";
import { RegisterModal } from "@/components/RegisterModal";
import { ForgotPasswordModal } from "@/components/ForgotPasswordModal";

function AutoOpenModals() {
  const { open: openLogin, isOpen: isLoginOpen } = useLoginModal();
  const { open: openRegister } = useRegisterModal();
  const { open: openForgotPassword } = useForgotPasswordModal();
  const searchParams = useSearchParams();
  const router = useRouter();
  const hasOpenedRef = useRef(false);

  useEffect(() => {
    if (hasOpenedRef.current) return;
    if (searchParams.get("login") === "1") { hasOpenedRef.current = true; openLogin(); }
    if (searchParams.get("register") === "1") { hasOpenedRef.current = true; openRegister(); }
    if (searchParams.get("forgot") === "1") { hasOpenedRef.current = true; openForgotPassword(); }
  }, [searchParams, openLogin, openRegister, openForgotPassword]);

  useEffect(() => {
    if (hasOpenedRef.current && !isLoginOpen) {
      const params = new URLSearchParams(window.location.search);
      if (params.has("login") || params.has("next")) {
        params.delete("login");
        params.delete("next");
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
      <LoginModalProvider>
        <RegisterModalProvider>
          <ForgotPasswordModalProvider>
            <Suspense fallback={null}>
              <AutoOpenModals />
            </Suspense>
            {children}
            <LoginModal />
            <RegisterModal />
            <ForgotPasswordModal />
          </ForgotPasswordModalProvider>
        </RegisterModalProvider>
      </LoginModalProvider>
    </LanguageProvider>
  );
}
