# Publishing Tidybase on Render

`render.yaml` describes everything the live site needs: a web server, a private PostgreSQL database and a
permanent disk for photos and files. The live site starts empty. Your PC keeps its own separate database.

## First publication

1. Create an account at https://render.com (signing up with GitHub is easiest) and add a payment method.
2. In the Render dashboard choose **New → Blueprint** and connect the `tidybase` repository.
3. Render reads `render.yaml`, shows the price and asks for the settings below. All may stay empty for now.
4. Click **Apply**. The first build takes several minutes. The site's address is on the `tidybase` service page.
5. **Save the encryption key**: service → Environment → `DATA_ENCRYPTION_KEY`. Keep a copy in a password
   manager. Without it, saved home-access codes can never be read again, even from a backup.
6. Open the site, create your owner account and finish the short setup.

## Settings (service → Environment)

| Setting | Needed for | Value |
|---|---|---|
| `MAPBOX_TOKEN` | Address suggestions | A token from https://account.mapbox.com. Without it, addresses are typed by hand |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | All emails, including "Forgot your password?" (hidden until set) | From your email provider. `SMTP_FROM` must be an address that provider lets you send from |
| `APP_URL` | Your own domain | `https://app.yourdomain.com`, after adding the domain under service → Settings → Custom Domains. Until then Render's own address is used |
| `ANTHROPIC_API_KEY` | AI quotes, route review, message translation | Not in `render.yaml`; add it by hand when wanted |
| `DEMO_ENABLED` | The public demo | Leave unset: demo sign-in stays off |
| `CLIENT_IP_HEADER` | Sign-in and sign-up rate limits | **Required.** `render.yaml` sets it to `cf-connecting-ip` (a header Render's edge sets and visitors can't forge). Check it is present before each deploy. If it is missing, the server logs a warning at startup and the limits fall back to a header visitors can fake, so one person could get around them or lock everyone out. On another host, name the header that host sets to the visitor's IP |

Online card payments are not implemented. Payments are recorded by hand.

Mapbox: the app stores the coordinates of chosen addresses. Check in Mapbox's terms whether your use needs
its "permanent" geocoding before relying on it commercially.

## Updating the live site

Every push to `main` builds and publishes automatically. If the build or the database migration fails, the old
version stays online. Because of the disk, each update causes a short interruption.

After changing `prisma/schema.prisma`:

1. `npx prisma db push` updates your PC's database.
2. `npm run db:migration -- short-name` writes the PostgreSQL migration. Read the SQL, above all any `DROP`.
3. Commit both. The build stops if step 2 was forgotten.

## Backups

- Database: paid Render databases have point-in-time recovery (3 days on the Hobby workspace, 7 on Pro).
- Files: Render snapshots the disk every 24 hours and keeps snapshots for 7 days.
- Also download *Settings → Data → backup* regularly and keep it somewhere else.

## Limits

Run one server only: files are on its disk, and rate limits are in its memory. To run several, move
`src/lib/storage.ts` to object storage and `src/lib/rate-limit.ts` to a shared store first.
