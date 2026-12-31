# Pairing a real spare test WhatsApp number

Never use a client's number, a personal production session, or the running gateway on the Mini. Start a fresh, isolated `siso-whatsapp-link` instance with its own data folder and port for the test business.

## 1. Build and start an isolated `whatsapp-link` for the test business

```sh
cd apps/whatsapp-link
go build -o /tmp/siso-whatsapp-link-test .

WA_DATA_DIR=/tmp/wa-test-biz \
WA_LISTEN=127.0.0.1:5491 \
WA_SEND=1 \
WA_NO_KEYCHAIN=1 \
/tmp/siso-whatsapp-link-test
```

This creates `/tmp/wa-test-biz/api-token` (0600) and waits in state `needs_qr`.

## 2. Create and start the test Agency OS pointed at that instance

```sh
node packages/siso-blocks/bos/bin/new-os.mjs /tmp/test-biz --name "Harbour Test" --whatsapp-link http://127.0.0.1:5491
cd /tmp/test-biz
npm install && npm run build

WA_LINK_URL=http://127.0.0.1:5491 \
WA_LINK_TOKEN_FILE=/tmp/wa-test-biz/api-token \
PORT=4611 \
npm start
```

Open the printed owner sign-in link (`http://127.0.0.1:4611/#/door/...`).

## 3. Scan the QR code with the spare test phone

1. Inside the Agency OS, open **WhatsApp** in the menu and click **Show pairing QR** (or call `POST /pair` then `GET /qr` on `127.0.0.1:5491` with `api-token`).
2. On the spare test phone: **WhatsApp → Settings → Linked devices → Link a device** and scan the QR code.
3. Confirm the **WhatsApp** panel shows **Connected** and **Sending enabled**.

## 4. Verify the real message loop

1. From another phone, send a test message to the spare test number.
2. Confirm the message appears in **Inbox** inside `Harbour Test` within a few seconds.
3. Type a reply in **Inbox** and press Send.
4. Confirm the reply arrives on the sender's phone and the turn changes from sending to sent.

## 5. Clean up

Stop both processes and delete `/tmp/wa-test-biz` and `/tmp/test-biz`.
