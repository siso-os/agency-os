"use client";
import { PasswordStrength } from "../arc/password-strength/password-strength";

export function PasswordStrengthExample() {
  return <PasswordStrength label="A new password" name="password" autoComplete="new-password" />;
}
