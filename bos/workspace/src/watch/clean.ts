// origin: siso build. Takes out of an error, a log line or a line of a job what nobody may read there: keys, passwords, tokens, cookies, card and
// account numbers, and who somebody is: their mail, their phone, their street. One function for all of them, before anything is kept or printed. What is left still says what went wrong. Pure.
export const GONE = '[…]'
/** Names whose value is a secret, however they are written: `api_key=`, `"password": "`, `x-api-key: `, `?token=`, `mật khẩu: `. */
const NAMED = 'pass(?:word|phrase|wd|code)?|pwd|secret|token|(?:api|access|private|secret|signing|auth|encryption)[-_ ]?key|apikey|credentials?|session(?:[-_ ]?id)?|sid|otp|pin|cvc|cvv|signature|sig|m(?:ật|at)[ _]?kh(?:ẩu|au)|khoá'
const RULES: [RegExp, string | ((...found: string[]) => string)][] = [
  // A key in a block of its own.
  [/-----BEGIN [A-Z ]*(?:PRIVATE KEY|CERTIFICATE)[A-Z ]*-----[\s\S]*?(?:-----END [A-Z ]*-----|$)/g, GONE],
  // Whole lines of a request that carry nothing else.
  [/\b((?:set-)?cookie|(?:proxy-)?authorization)("?\s*[:=]\s*)[^\r\n]+/gi, `$1$2${GONE}`],
  [/\b(Bearer|Basic|Digest)\s+[\w.~+/=-]{6,}/gi, `$1 ${GONE}`],
  // A way in that is written into an address: name and word before the "@", and all that stands behind "?" and "#".
  [/\b([a-z][a-z0-9+.-]{1,20}:\/\/)[^\s/@"'<>]+@/gi, `$1${GONE}@`],
  [/(\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s?#"'<>]*)[?#][^\s"'<>)]*/gi, '$1'],
  // The links of ours that open a door, and the bot whose token stands in its address.
  [/(\/(?:door|beat)\/)[\w-]{8,}/g, `$1${GONE}`],
  [/(?<!\d)\d{5,15}:[\w-]{25,60}/g, GONE],
  // Said by name. In quotes to the closing one, else to the next gap.
  [new RegExp(`((?:^|[^\\p{L}\\p{N}])[\\w-]*?(?:${NAMED})["']?(?:\\s*(?:[:=]|=>)\\s*|\\s+(?:is|là)\\s+))("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|[^\\s,;&"'\`})\\]]+)`, 'giu'), `$1${GONE}`],
  // Who somebody is and where they live: a mail address, a house in a street.
  // A name is read once from where it begins, and from its middle no further than a name can be long: a long word stays quick.
  [/(?:(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+|[\p{L}\p{N}._%+-]{1,64})@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu, GONE],
  [/(?<![\p{L}\p{N}])\d{1,5}\p{L}?,? (?:\p{Lu}[\p{L}'’.-]* ){1,4}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Boulevard|Blvd|Terrace|Crescent|Gardens)(?![\p{L}\p{N}])\.?/gu, GONE],
  [/(?:(?:số|so)(?: nhà)? )?\d[\d/]{0,9}\p{L}? (?:đường|phố|ngõ|hẻm) (?:\p{Lu}[\p{L}]* ?|\d+ ?){1,5}/giu, `${GONE} `],
  // The keys that say what they are by how they begin, and tickets with two dots in them.
  [/\b(?:sk|pk|rk|re|ghp|gho|ghs|ghu|glpat|xox[abeprs]|whsec|shpat|shpss|npm|hf|key|AKIA|ASIA|AIza|ya29|EAA|AC|SK)[-_.]?(?=[\w-]*\d)[\w-]{14,}/g, GONE],
  [/\beyJ[\w-]{6,}\.[\w-]{4,}(?:\.[\w-]*)?/g, GONE],
  // An account number of a bank begins with its country.
  [/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, GONE],
]
/** The last figure of a card follows from the others; a number of an order does not fit it nine times in ten. */
const isCard = (figures: string) => { let sum = 0; for (let n = 0; n < figures.length; n++) { const one = Number(figures[figures.length - 1 - n]) * (n % 2 ? 2 : 1); sum += one > 9 ? one - 9 : one } return sum % 10 === 0 }
/** Nine to fifteen figures that begin as a number to ring does: with a plus, or a nought and no point behind it. */
const isPhone = (found: string) => { const many = found.replace(/\D/g, '').length; return many >= 9 && many <= 15 && !/^0[. ]|--|\d{4}-\d\d-\d\d/.test(found) }
/** Long and mixed, as only a machine writes: letters and figures of both sizes, or a long line of hex. A hash of a file of ours is shorter. */
const isMade = (word: string) => word.length >= 32 ? /\d/.test(word) && /[a-z]/i.test(word) : /\d/.test(word) && /[a-z]/.test(word) && /[A-Z]/.test(word) && (word.match(/\d/g)!.length >= 3)
/** `known`: secrets this server holds itself, word for word, also when they look like nothing. */
export function clean(said: unknown, known: Iterable<string> = []): string {
  let text = typeof said === 'string' ? said : said instanceof Error ? said.message : String(said)
  for (const one of known) if (one.length >= 6) { text = text.replaceAll(one, GONE); const inAddress = encodeURIComponent(one); if (inAddress !== one) text = text.replaceAll(inAddress, GONE) }
  for (const [what, by] of RULES) text = text.replace(what, by as string)
  // Cards in groups, or bare; then an account number: nine figures or more, told by the word before it.
  text = text.replace(/(?<![\d.])\d(?:[ -]?\d){12,18}(?![\d.])/g, (found) => (isCard(found.replace(/\D/g, '')) ? GONE : found))
  text = text.replace(/\b((?:account|acct|iban|card|số tài khoản|stk|số thẻ)[^\d\n]{0,20})\d(?:[ -]?\d){5,}/giu, `$1${GONE}`)
  text = text.replace(/(?<![\p{L}\p{N}.:/_-])(?:\+|\(\+?\d|0)[\d ().-]{7,20}\d(?![\p{L}\p{N}:])/gu, (found) => (isPhone(found) ? GONE : found))
  return text.replace(/(?<![\w/.-])[\w+-]{24,}={0,2}(?![\w.])/g, (found) => (isMade(found) ? GONE : found))
}
