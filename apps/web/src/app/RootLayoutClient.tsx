"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { LoginModalProvider, useLoginModal } from "@/contexts/LoginModalContext";
import { RegisterModalProvider, useRegisterModal } from "@/contexts/RegisterModalContext";
import { ForgotPasswordModalProvider, useForgotPasswordModal } from "@/contexts/ForgotPasswordModalContext";
import { LoginModal } from "@/components/LoginModal";
import { RegisterModal } from "@/components/RegisterModal";
import { ForgotPasswordModal } from "@/components/ForgotPasswordModal";

function AutoOpenModals() {
  const { open: openLogin } = useLoginModal();
  const { open: openRegister } = useRegisterModal();
  const { open: openForgotPassword } = useForgotPasswordModal();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get("login") === "1") openLogin();
    if (searchParams.get("register") === "1") openRegister();
    if (searchParams.get("forgot") === "1") openForgotPassword();
  }, [searchParams, openLogin, openRegister, openForgotPassword]);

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
