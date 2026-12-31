# Agency OS

Agency OS is one place to run a whole business, on software you own: orders, stock, money, customers, calendar, chat, documents and your team. It speaks English and Vietnamese, it is open source, and nothing locks you in.

![The home page of Agency OS for a made-up café: what needs doing first, today's sales, this month, overdue debts, and what waits for a yes](.github/assets/hero.webp)

**[Open the demo of a shop](https://agency-os-main.siso-show.pages.dev/workspace)** or **[of an agency](https://agency-os-main.siso-show.pages.dev/workspace?as=agency)**: two made-up businesses to click through. They run in your browser, with nothing to install and no account.

## Start in three commands

You need [Node.js](https://nodejs.org) 22.13 or newer and a copy of this repository (`git clone https://github.com/siso-os/agency-os`). In its folder:

```sh
npm ci --ignore-scripts
node bos/bin/new-os.mjs ../my-shop --name "Luna Coffee" --as roastery --examples
cd ../my-shop && npm install && npm run dev
```

Open the address it prints: that is your own business, with example rows to click through. Change its name, look and pages in Settings.

It starts from one of 16 ready-made businesses and has 13 colour looks and 332 catalogued parts, built on 40 open-source UI and chart libraries.

## Where to go next

| You want to | Read |
|---|---|
| Use it for real, with your team | [Run it for real](bos/docs/RUN-IT.md): start it on a server, keep copies, update |
| Build on it, or let an AI agent do it | [For builders and agents](bos/docs/BUILD-ON-IT.md): what is in here, take a part, add one, check it |

## Contributing and security

- See [CONTRIBUTING.md](CONTRIBUTING.md) for local checks and pull request guidelines.
- See [SECURITY.md](SECURITY.md) to report a security issue privately.

## Licence

[MIT](LICENSE). Use it, change it, sell what you make with it. Open-source parts by others keep their own licences: see [CREDITS.md](CREDITS.md).
