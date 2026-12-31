// origin: siso build. The small lamp in Here now needs only an ID, never a room or its pictures.
// A name or language change should never rearrange a room.
export function styleOf(owner: string) {
  const seed = [...owner].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 9973, 4)
  return seed % 4 + (seed % 9 === 6 || seed % 9 === 7 ? 4 : 0)
}
const finishes = ['', '-green', '-gold', '-green', '-gold', '', '-green', '-gold'] as const
export const lampFinish = (owner: string) => finishes[styleOf(owner)]!

const animals = ['fox', 'otter', 'hedgehog', 'fox', 'hedgehog', 'fox', 'otter', 'otter'] as const
export const mugAnimal = (person: { id: string }) => animals[styleOf(person.id)]!
