"use client";
import { LoginCentered } from "../arc/blocks/login-centered/login-centered";

export function LoginCenteredExample() {
  return <LoginCentered termsHref="#terms" privacyHref="#privacy" onSignIn={() => {}} />;
}
