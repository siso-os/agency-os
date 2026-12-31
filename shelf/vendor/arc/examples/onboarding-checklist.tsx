import { OnboardingChecklist } from "../arc/onboarding-checklist/onboarding-checklist"

export default () => <div style={{ width: 420, maxWidth: "100%" }}><OnboardingChecklist title="Set up your shop" defaultCompleted={["name"]} steps={[
  { id: "name", title: "Name your shop" },
  { id: "photo", title: "Add three photographs", description: "Daylight works best. You can change them later.", actionLabel: "Add photographs" },
  { id: "price", title: "Set your first price", description: "Most people start with one thing.", actionLabel: "Set a price" },
  { id: "open", title: "Open the doors", actionLabel: "Open" },
]} /></div>
