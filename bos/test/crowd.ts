// A company of many, for a test and for a look: owners at the top, managers with five to nine people, a circle and a gap for good measure.
import type { Held, Person } from '../workspace/src/base/model.ts'

const FIRST = 'Ada,Ben,Chi,Dara,Eli,Femi,Gia,Hugo,Iris,Jun,Kemi,Lars,Mina,Nils,Olga,Pia,Quinn,Rosa,Sami,Tara,Uma,Vera,Wim,Xenia,Yara,Zoe'.split(','), LAST = 'Moss,Hale,Reed,Vale,Lind,Marsh,Frost,Brook,Stone,Field,Wren'.split(','), TEAMS = ['Workshop', 'Shops', 'Office', 'Service', 'Transport', 'Kitchen'], ROLES = ['Runs the team', 'Front desk', 'Repairs', 'Deliveries', 'Stock', 'Customers', 'Machines', 'Planning']
export function crowd(held: Held, many: number): Held {
  const had = held.person ?? [], faces = had.map((one) => one.photo).filter(Boolean), people: Person[] = [...had]
  for (let n = 0; people.length < many; n++) {
    // Each fills up before the next: every one before has six.
    const boss = n < 6 ? had[0]!.id : `c${Math.floor((n - 6) / 7)}`, team = n < 6 ? TEAMS[n]! : people.find((one) => one.id === boss)!.team
    people.push({ id: `c${n}`, name: `${FIRST[n % FIRST.length]} ${LAST[(n * 7) % LAST.length]}`, role: ROLES[n < 6 ? 0 : 1 + (n % 7)]!, team, email: '', access: 'member', presence: n % 5 ? 'here' : 'away', boss, photo: n % 3 ? undefined : faces[n % faces.length] })
  }
  return { ...held, person: people }
}
