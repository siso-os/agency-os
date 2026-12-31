// origin: siso build. Non-secret defaults for this business's Task OS panel.
// Never store tokens here: use TASK_OS_TOKEN, TASK_OS_TOKEN_FILE, or Settings -> Outside services.
export interface TaskOsDefaults {
  url?: string
  house?: string
  pageUrl?: string
}

export const CONFIG: TaskOsDefaults = {}
