// origin: siso build. Non-secret defaults for this business's whatsapp-link connection.
// Never store tokens or secrets here: use WA_LINK_TOKEN, WA_LINK_TOKEN_FILE, or Settings -> Outside services.
export interface WhatsappDefaults {
  url?: string
  chats?: string[]
}

export const CONFIG: WhatsappDefaults = {}
