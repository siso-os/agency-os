import { useState } from "react"
import { FormField } from "../arc/form-field/form-field"

export default () => {
  const [mail, setMail] = useState("ivy@harbour"), [bio, setBio] = useState("I look after the harbour lights.")
  const wrong = mail && !/^\S+@\S+\.\S+$/.test(mail) ? "That address is missing its ending, like .com" : undefined
  return (
    <div style={{ display: "grid", gap: 20, width: 380, maxWidth: "100%" }}>
      <FormField label="Name" required success="That name is free"><input defaultValue="Ivy Lane" /></FormField>
      <FormField label="Email" required hint="We send one link here, nothing else" error={wrong}><input type="email" value={mail} onChange={(e) => setMail(e.target.value)} /></FormField>
      <FormField label="About you" optional maxLength={120}><textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} /></FormField>
    </div>
  )
}
