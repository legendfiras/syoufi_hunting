# Syoufi Hunting Store

Online store with an admin panel, reward points and WhatsApp ordering, running on Cloudflare.

- Store: https://syoufi-hunting-store.syoufi-hunting-store.workers.dev
- Admin panel: https://syoufi-hunting-store.syoufi-hunting-store.workers.dev/admin

## How it's built

| Part | Cloudflare service | In this repo |
| --- | --- | --- |
| Pages, styles, scripts, admin panel | Workers static assets | `public/` |
| API (orders, accounts, points, admin) | Worker | `worker/index.js` |
| Products, settings, orders, customers, points | D1 database `syoufi-store` | `migrations/` |
| Uploaded product photos | R2 bucket `syoufi-uploads` | – |

Config is in `wrangler.jsonc`.

## Admin login

The username is `syoufi` (set in `wrangler.jsonc`). The first password comes from a secret you set once:

```
npx wrangler secret put ADMIN_PASSWORD
```

The first successful sign-in saves that account in the database. After that, change the username or password from **Admin account** in the panel. The secret is only used while no admin account exists yet.

The admin is signed out automatically when the admin page is closed or reloaded, and after 2 hours without activity. 5 wrong passwords lock sign-in for 10 minutes.

## Deploying changes

```
npm install
npm run deploy
```

If you add a file to `migrations/`, apply it to the live database first with `npm run db:migrate`.

## Local development

```
npm run db:migrate:local
npm run dev
```

Then open http://localhost:5214. Local data lives in `.wrangler/` and never touches the live store. Put a local admin password in `.dev.vars` as `ADMIN_PASSWORD=...` (this file is not committed or deployed).

## Backups

D1 keeps 30 days of automatic point-in-time history (Time Travel). To take a manual copy:

```
npx wrangler d1 export syoufi-store --remote --output backup.sql
```

## How reward points work

- Customers create an account from the person icon. New accounts get the welcome bonus.
- Each product earns points per $1 spent: its own rate, or the store default.
- Points are credited when the admin marks an order **Delivered**.
- Products with a redeem price can be bought with points instead of money. Points are taken when the order is placed and returned if it is cancelled.
- Cancelling a delivered order removes the points it earned.
