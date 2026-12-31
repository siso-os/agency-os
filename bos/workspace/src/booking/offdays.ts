// origin: siso build. Whether the doors stay shut on a day.
import type { House } from '../base/model.ts'
import { hoursOf } from '../inbox/threads.ts'
export const isOff = (house: House, day: number) => !hoursOf(house).days.includes(new Date(day).getDay() || 7)
