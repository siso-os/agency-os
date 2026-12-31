# Run it for real

`npm run dev` is for looking and changing. To work in it with other people, the app you made runs as one Node process (22.18+) that keeps everything in one folder.

**1. Start it.** In the folder of your app:

```sh
npm run build
npm start
```

It stands at `http://127.0.0.1:4600`, and the first start prints the owner's way in. Open that link once, say your name, and you are in; that browser stays signed in. Invite everybody else from the People page. Lost the way in? `npm start link` prints a new one for the owner, `npm start link ann@example.com` for somebody else, and the old link stops working.

**2. Give it an address.** Put any HTTPS proxy in front and tell the app what it is called. With [Caddy](https://caddyserver.com) the whole `Caddyfile` is:

```
team.example.com {
  reverse_proxy 127.0.0.1:4600
}
```

```sh
ADDRESS=https://team.example.com DATA=/srv/my-shop npm start
```

`DATA` is the folder it keeps everything in (`./data` if you leave it out). Let your machine start it again after a restart: with systemd, or with the `Dockerfile` that comes with your app.

From now on, say the same `DATA` with every command below. Without it they work on `./data`, which is another business. A new link needs `ADDRESS` too, or it only opens on this machine:

```sh
ADDRESS=https://team.example.com DATA=/srv/my-shop npm start link ann@example.com
```

**3. Keep copies.** `backup` writes the whole business into one file while people go on working, `check` reads that file through and says what is in it, and `back` goes back to it: stop the app first.

```sh
DATA=/srv/my-shop npm start backup monday.db
DATA=/srv/my-shop npm start check monday.db
DATA=/srv/my-shop npm start back monday.db
```

Make a copy every night and keep it on another machine, together with `seal.key` from the data folder: no copy holds that key.

**4. Update.** Stop the app and make a copy. Run `git pull` in this repository, then in the folder of your app `node ../agency-os/bos/bin/update.mjs .` (with `--look` it only shows what would change) and `npm install && npm run build`.
Start it as in step 2. What you wrote in `own/` stays as it is, and `AGENTS.md` in your app says how to undo an update.

For encrypted copies on another server that are restored by themselves to prove they work, follow [the backup guide](../workspace/ops/restore/README.md). For a Linux server of its own with signed updates and alarms, follow [the machine guide](../workspace/ops/machine/README.md). Both come with your app, under `ops/`, and its own `AGENTS.md` says the rest under "A server".
