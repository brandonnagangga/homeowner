# Resident and Guest Check-In and Check-Out Monitoring System

## Overview

This web application replaces paper resident and guest logbooks. Administrators register residents before entry. Staff register guests and link each guest visit to a host resident. The system generates QR passes and verifies authorized locations during check-in and check-out.

Residents and guests do not need accounts, passwords, or mobile applications. The system stores text and structured database records only. It does not store photographs or supporting documents.

## Technology Stack

- Framework: Next.js (App Router)
- Frontend: React and TypeScript
- Database and Authentication: Supabase PostgreSQL and Supabase Auth
- Styling: Tailwind CSS, shadcn/ui, and Lucide React
- Testing: Vitest and Playwright
- Hosting Target: Vercel

## Project Structure

- `app/`: Next.js App Router pages, layouts, and API route handlers
- `components/`: Reusable UI primitives and shared components
- `features/`: Feature-specific UI modules
- `lib/`: Core utilities, environment helpers, and Supabase clients
- `services/`: Server-side business logic and data services
- `hooks/`: Reusable React hooks
- `types/`: Shared TypeScript definitions
- `validations/`: Zod validation schemas
- `supabase/`: Database migrations and configuration
- `tests/`: Vitest unit/integration tests and Playwright browser tests
- `docs/`: System documentation and guides

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local`.
3. Add your Supabase project URL, anon key, and service role key to `.env.local`.
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open `http://localhost:3000` in a browser.

## Verification Commands

- Run application tests: `npm run test`
- Run type checking: `npm run typecheck`
- Run lint checks: `npm run lint`
- Run the production build: `npm run build`
- Run browser tests: `npm run test:e2e`

## Check-in, check-out, and current occupants

- The server uses the saved tagged location and accepts a distance of 100 meters or less. The browser asks for location access at each transaction. A reading must be at most 30 seconds old and accurate to 50 meters or less.
- Guards use their own device during assisted transactions. The system records the device, time, accuracy, and distance. The guard's coordinates stay in the protected attendance record.
- Guards and administrators can open **Currently Inside** to find active residents and guests. Administrators see all buildings. When a guard has building assignments, the list is limited to those buildings. Guards without assignments retain site-wide access.
- For a guest entry, review the host's presence and follow the existing visitor admission policy. Check the **Logbook** for completed visits and their check-out times. Historical Excel imports do not add current occupants.
- Apply the presence migration before enabling this version of the application. If the migration reports duplicate active guest visits, review them before applying it. Use a disposable database to run `psql -v ON_ERROR_STOP=1 -f tests/presence-database.sql` after applying the migrations.
