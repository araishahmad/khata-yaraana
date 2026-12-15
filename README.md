# KhataYaarana

KhataYaarana is a shared expense tracker for friends, roommates, trips and office teams. Record who paid for what, split costs equally or by custom amounts, and see at a glance who owes whom. When someone pays back, record the settlement and the balances update.

## Features

- **Groups** for every hostel room, trip or team, with members who don't need their own accounts.
- **Expenses** with a category and date, split equally or by custom amounts. Splits are calculated to the paisa, so they always add up.
- **Balances and settle up.** KhataYaarana suggests the fewest payments that clear every debt, and you can record (or undo) each settlement.
- **Payment details.** Required: anyone without any is asked for them right after signing in, before the rest of the app opens. People can save up to 5 bank accounts (account number or IBAN) and mobile wallets (JazzCash, Easypaisa or another) in their profile, with one preferred. Next to **Settle up**, whoever owes them sees where to send the money, can copy the number and amount, and can mark it as paid. Only people who share a group with them can see the details, and only they can change them. IBANs are checked for typos.
- **Sharing.** Every group has its own invite link and 8-character code (like `K7QM-4XRP`). Anyone you send it to signs in, picks which member they are (or adds themselves), and the group then appears in their account. Everyone in a group can add expenses and record settlements. Only the owner can edit or delete the group, reset the invite link, or remove people. Groups refresh when you come back to the tab, so you see what others added.
- **Analytics.** Spending by category, over time, by group and by member (paid vs. fair share).
- **Accounts** with email and password, profile and password changes, and a "Forgot password?" reset that emails a 6-digit code (see [Password reset](#password-reset)).

## Project structure

```
backend/    Express 5 + MongoDB (Mongoose) REST API
  config/      environment and database connection
  lib/         ledger maths, validation and response serializers
  middleware/  authentication and error handling
  models/      User, Group, Expense and Settlement schemas
  routes/      /api/auth (incl. password reset and payment details), /api/groups, /api/expenses, /api/settlements, /api/analytics, /api/invites
  seed.js      demo data
frontend/   React 18 + TypeScript + Vite + Tailwind CSS v4 single-page app
  src/components/  buttons, forms, dialogs, charts and other UI building blocks
  src/views/       sign in, dashboard, group, analytics and profile screens
  src/lib/         API client, data store, ledger maths and formatting
```

## Getting started

You need Node.js 20.19 or newer (22 or 24 LTS recommended; Mongoose 9 requires 20.19+) and a running MongoDB instance (local or Atlas).

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env    # then edit MONGODB_URI and JWT_SECRET
npm run dev             # API on http://localhost:5000
```

`JWT_SECRET` signs login sessions and the server won't start without a strong one. Generate a value with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Changing the secret signs everyone out.

`npm run seed` adds a demo account (`demo@example.com` / `password123`) with sample groups. It only replaces the demo account's own data. `npm run seed -- --reset` wipes **all** data first.

### Password reset

On the sign-in screen, **Forgot password?** asks for your email, sends a 6-digit code, then asks for the code and a new password. Codes expire after 10 minutes, work once, and are stored only as a hash. A code is locked after 5 wrong tries, and each account can request a new one at most once a minute and 5 times an hour. Each IP address is also limited to 20 failed sign-ins, and 20 sign-up and password-reset requests, per 15 minutes.

The code is sent through any SMTP account (the `SMTP_*` variables below). With Gmail, turn on 2-Step Verification, create an [App Password](https://myaccount.google.com/apppasswords) and use that as `SMTP_PASS`, not your normal password.

If `SMTP_*` is left blank while developing, nothing is emailed and the code is printed in the backend console (`[dev] Password reset code for ...`), so you can try the flow without setting up email. In production (`NODE_ENV=production`) the feature reports "not available" until SMTP is configured.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev             # app on http://localhost:5173
```

The Vite dev server forwards `/api` requests to `http://localhost:5000`. Set `VITE_PROXY_TARGET` to use a different API address.

### Production

```bash
cd frontend && npm run build    # creates frontend/dist
cd ../backend && npm start      # serves the API and the built app on one port
```

On a server, set `NODE_ENV=production` and keep `HOST=127.0.0.1` (the default) so the app is reachable only through a reverse proxy such as nginx, which handles HTTPS. Behind a proxy on the same machine, the default `TRUST_PROXY=loopback` lets the sign-in rate limits see each visitor's real IP. Don't run `npm run seed` on a live server: it creates a demo account with a public password, and `--reset` deletes all data.

The server sends security headers (Content-Security-Policy, HSTS and others). If you add scripts, fonts or images from another site, allow that site in the policy in `backend/server.js`.

If the frontend is hosted separately, build it with `VITE_API_URL=https://your-api.example.com/api`.

Invite links are built from the address the app is opened at (for example `https://your-domain.com/#/join/K7QM4XRP`), so they work on your live domain with no extra settings. The app uses `#/` routes, so the host needs no rewrite rules for them. Serve the site over HTTPS: the "Copy" buttons and the phone's share sheet need it (copying still works over plain HTTP through a fallback).

Existing groups get an invite code automatically the first time the server starts.

## Environment variables (backend)

| Variable         | Default                               | Notes                                    |
| ---------------- | ------------------------------------- | ---------------------------------------- |
| `MONGODB_URI`    | `mongodb://localhost:27017/khatayaarana` | Data from the old `splitwise` database can be copied over with `npm run db:rename`. |
| `JWT_SECRET`     | none                                  | **Required.** Random, at least 32 characters. |
| `JWT_EXPIRES_IN` | `7d`                                  | Session length.                          |
| `PORT`           | `5000`                                |                                          |
| `HOST`           | `127.0.0.1`                           | Listen address. Only this machine can connect; use `0.0.0.0` to accept connections from other machines. |
| `NODE_ENV`       | none                                  | `production` on a live server.           |
| `TRUST_PROXY`    | `loopback`                            | Proxies trusted to report the visitor's IP: `loopback`, `false`, a hop count or a subnet. |
| `CORS_ORIGIN`    | none                                  | Comma-separated origins allowed to call the API from another site. Not needed when the API serves the frontend. |
| `SMTP_HOST`      | none                                  | Mail server for password-reset codes, e.g. `smtp.gmail.com`. |
| `SMTP_PORT`      | `587`                                 | Use `465` with `SMTP_SECURE=true` for implicit TLS. |
| `SMTP_SECURE`    | `false`                               | `true` for port 465.                     |
| `SMTP_USER`      | none                                  | SMTP login, usually the sending address. |
| `SMTP_PASS`      | none                                  | SMTP password (an App Password for Gmail). |
| `MAIL_FROM`      | `KhataYaarana <SMTP_USER>`            | Optional "From" header.                  |
