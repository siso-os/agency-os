/** A file as its text: what the server puts into a page it draws by itself. */
declare module '*?raw' { const text: string; export default text }
/** A file inside the code, as an address that holds all of it. */
declare module '*.ttf?inline' { const url: string; export default url }
/** A script of its own, built beside the page: its address. */
declare module '*?worker&url' { const url: string; export default url }
/** A stylesheet as its text, after the builder went through it. */
