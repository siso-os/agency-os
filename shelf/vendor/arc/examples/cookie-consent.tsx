import { CookieConsent } from "../arc/cookie-consent/cookie-consent"

export default () => <div style={{ position: "relative", width: 720, maxWidth: "100%", height: 460 }}><CookieConsent strategy="absolute" policy={{ label: "What we keep", href: "#policy" }} /></div>
