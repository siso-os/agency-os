// origin: siso build. The door of Ask beside any page. All of it is in `ask/`.
import { Conversation } from '../ask/conversation.tsx'
import type { Module } from '../modules.tsx'

export function Helper(all: { modules: Module[]; /** Asked at once, for each new object. */ asked?: { words: string }; onClose: () => void }) { return <Conversation {...all} /> }
