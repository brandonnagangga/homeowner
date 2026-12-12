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
