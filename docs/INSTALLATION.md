# Installation Guide

## Prerequisites

Install the following software before you start:

- Node.js 22 or newer
- npm 10 or newer
- A Supabase project for PostgreSQL and Auth

## Setup Steps

1. Clone or open the repository directory.
2. Install project packages:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local`.
4. Set `NEXT_PUBLIC_SUPABASE_URL` to your Supabase project URL.
5. Set `NEXT_PUBLIC_SUPABASE_ANON_KEY` to your Supabase anon key.
6. Set `SUPABASE_SERVICE_ROLE_KEY` to your Supabase service role key.
7. Set `QR_HMAC_SECRET` and `EXPORT_SIGNING_SECRET` to random secret strings.
8. Verify the setup:
   ```bash
   npm run typecheck
   npm run lint
   npm run test
   npm run build
   ```
9. Start the development server:
   ```bash
   npm run dev
   ```

## Security Notice

Keep `SUPABASE_SERVICE_ROLE_KEY`, `QR_HMAC_SECRET`, and `EXPORT_SIGNING_SECRET` on the server only. Never commit `.env.local` to version control.
