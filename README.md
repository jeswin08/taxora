# Automated Property Tax Appeal Tool

An evidence-led property assessment review prototype. It provides authentication, role-based
administration, owned property records, CSV dataset imports, comparable matching, and
deterministic assessed-value screening calculations.

This prototype does not provide legal advice, certified valuation, real municipal data, or
guaranteed appeal outcomes.

## Local setup

```bash
cp .env.example .env
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
npm install
npm run dev
```

- Frontend: http://127.0.0.1:5173
- API: http://127.0.0.1:8000
- OpenAPI: http://127.0.0.1:8000/docs

## Vercel deployment

The root `vercel.json` configures `backend` and `frontend` as Vercel services.
Requests under `/api/` are routed to the backend; all other paths are routed to
the frontend. The frontend calls the API using same-origin `/api/...` paths.

SQLite is the default local database. Set `DATABASE_URL` to a PostgreSQL connection string
for a PostgreSQL deployment.

To create an initial Super Admin, set `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` in
`.env` before the backend starts. Otherwise, elevated roles must be provisioned directly
through the database or by an existing Super Admin.

## Tests

```bash
npm run test
npm run build --workspace frontend
```

The focused backend suite currently covers registration/login, cross-user property isolation,
admin authorization, CSV preview/import, and comparable valuation analysis.
