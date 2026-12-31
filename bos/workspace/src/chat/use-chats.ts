// origin: siso build. The chats somebody answers from, asked of the server when they look, and again while they go over there to connect one.
import { useCallback, useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { ChatAsks, ChatRules, ChatsNow, ChatWay } from './names.ts'

export function useChats(rules: ChatRules | undefined) {
  const { source: { chats } } = useBox(), [now, setNow] = useState<ChatsNow | null>(null), [going, setGoing] = useState<{ way: ChatWay; to: string; word?: string } | null>(null), [failed, setFailed] = useState('')
  const load = useCallback(async () => { try { setNow(await chats!.list()) } catch { /* it stays as it was, and is asked again */ } }, [chats])
  // A switch of the owner's makes another list a moment later.
  useEffect(() => { if (!chats) return; const wait = setTimeout(() => { void load() }, rules ? 150 : 0); return () => clearTimeout(wait) }, [chats, load, rules])
  // Somebody sent the word: they are asked about, and that stands in place of the way there.
  const asked = now?.asks ?? [], there = going && now?.mine.some((one) => one.way === going.way)
  useEffect(() => { if (!going || there) return; const clock = setInterval(() => { if (!document.hidden) void load() }, 2_000); return () => clearInterval(clock) }, [going, there, load])
  return {
    now, failed, asked, going: there || asked.some((one) => one.way === going?.way) ? null : going,
    connect: async (way: ChatWay) => { setFailed(''); try { setGoing({ way, ...(await chats!.connect(way)) }) } catch (error) { setFailed((error as Error).message) } },
    says: async (one: ChatAsks, yes: boolean) => { setFailed(''); try { await chats!.says(one.way, one.id, yes); setGoing(null) } catch (error) { setFailed((error as Error).message) } await load() },
    leave: async (way: ChatWay) => { setGoing(null); setFailed(''); try { await chats!.leave(way) } catch (error) { setFailed((error as Error).message) } await load() },
  }
}
