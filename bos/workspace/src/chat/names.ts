// origin: siso build. A yes from a chat people have on their phone anyway: which chats, what the owner says of them, and what a page is told.
export type ChatWay = 'telegram' | 'whatsapp' | 'zalo'
export const CHAT_WAYS: ChatWay[] = ['telegram', 'whatsapp', 'zalo']
export const CHAT_NAME: Record<ChatWay, string> = { telegram: 'Telegram', whatsapp: 'WhatsApp', zalo: 'Zalo' }
/** What the owner says. Nothing kept: it is off. */
export interface ChatRules { from: ChatWay[]; /** Up to this sum the answer may come from a chat, in the house's smallest coin. Left out, whatever has a sum on it opens the workspace. */ most?: number }
/** One of somebody's own chats. `until`: WhatsApp takes a word from us only for a day after they last wrote, Zalo for two before it costs something. */
export interface MyChat { way: ChatWay; at: number; until?: number }
/** `why`: what is still missing before it can be used here. */
export type ChatWhy = 'key' | 'address' | 'off'
/** A chat that sent the word and is nobody's yet: whoever asked for the word says whether it is theirs. `name` and `handle` are what the service says of
 *  it (of a number its last digits), `check` stands in the chat as well. */
export interface ChatAsks { id: string; way: ChatWay; name: string; handle: string; check: string; until: number }
export interface ChatsNow { ways: { way: ChatWay; why?: ChatWhy }[]; mine: MyChat[]; asks?: ChatAsks[] }
export interface ChatSource { list(): Promise<ChatsNow>; /** The address that opens the chat with a word of ours in it. */ connect(way: ChatWay): Promise<{ to: string; /** Where an address cannot bring the word along, they type it. */ word?: string }>; leave(way: ChatWay): Promise<void>; /** Is that chat theirs? Only a yes here connects it. */ says(way: ChatWay, id: string, yes: boolean): Promise<void> }
