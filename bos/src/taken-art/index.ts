// Written by take.mjs from list.json and the UI Hub's art index (packages/ui/art); change the list, not this file.
// A picture is loaded only by the page that shows it.
export interface TakenArt { id: string; url: string; /** What it shows, for its alt text and for search. */ shows: string; /** The ground it needs, when it is lost on the other one. */ on?: 'dark' | 'light'; /** One colour: it takes the colour of the text when the SVG is drawn in the page, or as a mask. */ ink?: true }

export const TAKEN_ART: TakenArt[] = [
  { id: 'art:clay/wallet', url: new URL('./clay/wallet.webp', import.meta.url).href, shows: 'a wallet with a card and banknotes, pay and money', on: 'dark' },
  { id: 'art:clay/bag', url: new URL('./clay/bag.webp', import.meta.url).href, shows: 'a paper shopping bag tied with a cord, order and pick up', on: 'dark' },
  { id: 'art:clay/calendar', url: new URL('./clay/calendar.webp', import.meta.url).href, shows: 'a desk calendar, dates and booking' },
  { id: 'art:clay/chat', url: new URL('./clay/chat.webp', import.meta.url).href, shows: 'two speech bubbles, chat and messages', on: 'dark' },
  { id: 'art:clay/alarm-clock', url: new URL('./clay/alarm-clock.webp', import.meta.url).href, shows: 'a twin-bell alarm clock, opening hours and time' },
  { id: 'art:clay/shopfront', url: new URL('./clay/shopfront.webp', import.meta.url).href, shows: 'a little shop with an awning and a plant, store' },
  { id: 'art:clay/jar', url: new URL('./clay/jar.webp', import.meta.url).href, shows: 'a glass jar of round sweets, stock and food' },
  { id: 'art:clay/phone', url: new URL('./clay/phone.webp', import.meta.url).href, shows: 'a phone with a chat bubble, call and app', on: 'dark' },
  { id: 'art:clay/map-pin', url: new URL('./clay/map-pin.webp', import.meta.url).href, shows: 'a map pin on its foot, location and address', on: 'dark' },
  { id: 'art:clay/sneakers', url: new URL('./clay/sneakers.webp', import.meta.url).href, shows: 'a pair of sneakers, shoes and walking' },
  { id: 'art:clay/taxi', url: new URL('./clay/taxi.webp', import.meta.url).href, shows: 'a small taxi car, ride and delivery' },
  { id: 'art:clay/train', url: new URL('./clay/train.webp', import.meta.url).href, shows: 'the front of a city train, travel' },
  { id: 'art:clay/coffee-cup', url: new URL('./clay/coffee-cup.webp', import.meta.url).href, shows: 'a takeaway coffee cup, café', on: 'dark' },
  { id: 'art:clay/shopping-bags', url: new URL('./clay/shopping-bags.webp', import.meta.url).href, shows: 'two shopping bags, sale' },
  { id: 'art:clay/noodle-bowl', url: new URL('./clay/noodle-bowl.webp', import.meta.url).href, shows: 'a bowl of noodles with chopsticks, restaurant food' },
  { id: 'art:clay/hotel', url: new URL('./clay/hotel.webp', import.meta.url).href, shows: 'a hotel building, stay and rooms' },
  { id: 'art:clay/lantern', url: new URL('./clay/lantern.webp', import.meta.url).href, shows: 'a paper lantern, festival and new year' },
  { id: 'art:clay/temple', url: new URL('./clay/temple.webp', import.meta.url).href, shows: 'a temple, sights and culture' },
]

/** The picture with this id. */
export const takenArt = (id: string): TakenArt | undefined => TAKEN_ART.find((one) => one.id === id)
