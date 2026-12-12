# Taxora

Taxora is a property assessment review application with role-based workspaces, property records, CSV comparables imports, and deterministic assessment screening.

## Stack and structure

- Frontend: Next.js App Router, React, TypeScript.
- Backend: Node.js, Express, TypeScript, REST APIs.
- Database: MongoDB through Mongoose.
- Authentication: JWT access/refresh tokens and bcrypt password hashes.
- `frontend/src/app`: file-based routes; page views are grouped in `frontend/src/features`, with providers in `frontend/src/components`.
- `backend/src`: modular routes, controllers, services, middleware, models, configuration, and tests.

## Local setup

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
npm install
npm run dev
```

Set `MONGODB_URI` and a random `JWT_SECRET` of at least 32 characters in `backend/.env`. The API refuses to start without them. The frontend defaults to the API at `http://localhost:8000`; adjust `API_PROXY_TARGET` in `frontend/.env` only if needed. The frontend runs at http://localhost:3000 and the API at http://localhost:8000.

Set both `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` to provision an initial Super Admin. Public registration permits Property Owner and Consultant roles only.

## Build and tests

```bash
npm run build
npm run typecheck
npm run lint
npm test
```

Database-independent tests run without MongoDB. Integration tests require `MONGODB_TEST_URI` pointing to a dedicated database whose name contains `test`; they never use `MONGODB_URI`.

Existing `pbkdf2_sha256` password hashes are verified at login and upgraded to bcrypt after successful authentication. No existing database was connected to or migrated.

The root `vercel.json` is retained for the upcoming deployment migration. No Render configuration is currently present.
