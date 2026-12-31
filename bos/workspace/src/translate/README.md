# Translate here

Vietnamese, English and Chinese, translated by a model on the business's own machine. Nothing is sent anywhere else.

```ts
import { translator } from '../translate/index.ts'
const one = translator({ endpoint: 'http://127.0.0.1:8080', model: 'qwen3:4b', licence: 'apache-2.0', names: ['Hearth and Loam'] })
await one.translate({ text: 'Lô LOT-2027-0308 còn 120 hộp.', from: 'vi', to: 'en' })
```

- **Server side only.** It asks a door of the machine it runs on: `llama-server`, vLLM or Ollama, over the chat API they share.
- **This machine only.** Any other address is refused before anything is sent, and so is a redirect.
- **Figures stay.** Codes, amounts, dates and the `names` you give are taken out before the model sees the sentence and put back after. An answer that
  lost, doubled or made up one is refused with a `TranslateError`; show the original then.
- **A figure keeps the way it was written** (`4.440.000 ₫` stays that in English).
- **Weights a business may use**: Apache-2.0, MIT or BSD. Of Qwen2.5, the 3B and 72B sizes are under other terms and are refused.

Measure a model before you use it: `node bos/bin/bench-translator.mjs --endpoint http://127.0.0.1:8080`.

**In the app**: on a supplier's paper with Chinese (or, for an English-speaking house, Vietnamese) names, "Translate the names" in its menu. It needs a model
the install runs itself: `LOCAL_ONLY=1`, `LOCAL_MODEL_URL=http://127.0.0.1:8080/v1`, `LOCAL_MODEL_NAME=qwen3:4b` and `LOCAL_MODEL_LICENCE=apache-2.0`.
