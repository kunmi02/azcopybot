# Deploying CopyBot on Contabo + Coolify

## Recommended V1 layout

One VPS is enough for the two-user private deployment:

- Coolify
- Postgres
- `copybot-backend`
- `copybot-web`

The trading backend is long-lived. Disable scale-to-zero/sleep and use an `unless-stopped`/always restart policy.

## 1. Server

Provision the VPS, install Docker and Coolify, then point a domain at the server. Suggested domains:

```text
thegoodaccessoriescollections.com       -> Next.js web (port 3000)
www.thegoodaccessoriescollections.com   -> same web service
api.thegoodaccessoriescollections.com   -> backend API (port 8080)
```

Paths on the web app:

- `/` and `/bookings` — apartment listing + booking form (root rewrites to the bookings page)  
- `/bookings/admin` — reservation back office  
- `/copybot` — CopyBot dashboard  

## 2. Postgres

Create a persistent Postgres 16 service in Coolify. Keep it private to the Docker network. Create a database and set the resulting private connection string as `DATABASE_URL` on the backend.

Configure an off-server backup target (S3-compatible storage is fine). At minimum retain daily backups. The database contains open positions, durable dedupe state, trader mappings and user configs.

## 3. Backend service

Repository root build context, Dockerfile:

```text
apps/backend/Dockerfile
```

Expose port `8080` and bind the API domain.

Set all backend environment variables from `.env.example`.

Important secrets:

- `TELEGRAM_BOT_TOKEN`
- `FOMOSCAN_API_KEY`
- `TRITON_GRPC_XTOKEN`
- `TRADING_WALLET_<SIGNER_REF>_PRIVATE_KEY`

Never put signing keys in Postgres or the web service.

### Apartment booking emails (Resend)

Host and guest emails are sent **only from the backend** when a booking is created. The web app does not call Resend.

On the **backend** service, set:

```env
RESEND_API_KEY=re_...
RESEND_FROM=Bookings <notify@thegoodaccessoriescollections.com>
BOOKINGS_ADMIN_PASSWORD=...
```

Host notification addresses are **hardcoded** in `apps/backend/src/booking-hosts.ts` (edit in git and redeploy the backend to change them).

1. Create an API key at [Resend](https://resend.com).
2. Add and verify the domain `thegoodaccessoriescollections.com` in Resend (DNS records Resend shows you).
3. Use a **From** address on that verified domain (`RESEND_FROM`). Until the domain is verified, Resend rejects sends that use your custom address.
4. Redeploy the **backend** after changing these variables. Local `.env` does not affect production until Coolify has the same values.

After deploy, backend logs show `booking_email_not_ready` on startup if anything is missing. Sign in at `/bookings/admin` to see an email-config warning banner. Submit a test booking; the success message now reports Resend errors when a send fails.

## 4. Web service

Repository root build context, Dockerfile:

```text
apps/web/Dockerfile
```

Build argument / environment (must match your live API host):

```env
NEXT_PUBLIC_API_URL=https://api.thegoodaccessoriescollections.com
```

On the **backend**:

```env
PUBLIC_APP_URL=https://thegoodaccessoriescollections.com,https://www.thegoodaccessoriescollections.com
```

`PUBLIC_APP_URL` controls CORS for the **CopyBot** dashboard (`/copybot`), which calls `https://api.thegoodaccessoriescollections.com` directly. **Bookings** use same-origin `/api/bookings/...` on the web app (Next.js proxies to the API).

**Rebuild and redeploy the web service** after changing `NEXT_PUBLIC_API_URL` (rewrites are compiled at build time).

## 5. Telegram

Create one BotFather bot. Both private users talk to that same bot from their personal Telegram accounts. Put both numeric Telegram user IDs in:

```env
ALLOWED_TELEGRAM_USER_IDS=111111111,222222222
```

The bot scopes every config/position to the user's Telegram identity.

## 6. Copy wallets

Bind each allowlisted Telegram user to a dedicated Solana copy wallet through `BOOTSTRAP_USERS_JSON`, and provide each private key as its own backend-only environment variable.

Start with paper mode. Do not enable live mode just because the deployment is healthy.

## 7. Health / operations

Backend health endpoint:

```text
GET /health
```

Add uptime monitoring for the API and alerts for backend restarts. The app logs:

- watcher reconfiguration;
- stream errors/end/close;
- position evaluation failures;
- failed copy execution.

Before meaningful funds are used, add structured error reporting and external Postgres backups.
