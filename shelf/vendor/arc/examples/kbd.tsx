import { Kbd } from "../arc/kbd/kbd"

const KEYS = [["mod+k", "Find anything"], ["mod+s", "Save"], ["shift+mod+p", "Do anything"], ["esc", "Close"]]

export default () => <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "16px 56px", margin: 0, fontSize: 16 }}>{KEYS.map(([keys, says]) => <div key={keys} style={{ display: "contents" }}><dt>{says}</dt><dd style={{ margin: 0, justifySelf: "end" }}><Kbd keys={keys} listen /></dd></div>)}</dl>
