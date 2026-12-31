"use client";
import { useState } from "react";
import { PhoneInput } from "../arc/phone-input/phone-input";

export function PhoneInputExample() {
  const [phone, setPhone] = useState("");
  return (
    <PhoneInput label="Phone number" name="phone" value={phone} onValueChange={setPhone} defaultCountry="GB" preferredCountries={["GB", "IE", "VN"]} description="Only for texts about your order" />
  );
}
