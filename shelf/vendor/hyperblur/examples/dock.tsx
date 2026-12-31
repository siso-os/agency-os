import { CalendarDays, Camera, Home, Mail, Music, Settings } from "lucide-react"
import { Dock } from "../hyperblur/dock"

export default () => (
  <Dock items={[{ id: "home", label: "Home", icon: <Home /> }, { id: "mail", label: "Mail", icon: <Mail /> }, { id: "calendar", label: "Calendar", icon: <CalendarDays /> }, { id: "camera", label: "Camera", icon: <Camera /> }, { id: "music", label: "Music", icon: <Music /> }, { id: "settings", label: "Settings", icon: <Settings /> }]} />
)
