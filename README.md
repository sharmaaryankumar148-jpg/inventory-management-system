# Inventory Management System

A web app that replaces the paper stock register of a small retail shop. It tracks products, records every stock-in and stock-out, produces low-stock and valuation reports, and shows live analytics from the database.

**Live demo:** https://inventory-management-system-3fvd.onrender.com (the first visit can take a minute)

**Stack:** Node.js, Express 5, PostgreSQL, JWT, bcrypt, HTML, CSS, JavaScript, Chart.js

## Run it locally

You need [Node.js](https://nodejs.org) 20.12 or newer. You do not need to install PostgreSQL: a local copy comes with `npm install` and keeps its data in `backend/.pgdata`.

```powershell
cd backend
npm install
npm run setup
npm start
```

Open http://localhost:5000 and log in with the demo account (local sample data only):

| Username | Password |
|---|---|
| `demo` | `demo12345` |

Or choose **Create an account** to start with an empty inventory.

### Commands

Run these inside the `backend` folder.

| Command | What it does |
|---|---|
| `npm run setup` | Creates `.env`, starts PostgreSQL, creates tables, adds demo data. Safe to run again |
| `npm start` | Starts the app (and PostgreSQL if it is not running) |
| `npm run dev` | Same, and restarts when backend code changes |
| `npm test` | Runs the API tests on a separate `_test` database |
| `npm run seed` | Resets the demo user's data only |
| `npm run db:stop` | Stops the local PostgreSQL, which otherwise keeps running in the background |

### Use your own PostgreSQL

In `backend/.env`, set `LOCAL_POSTGRES=false` and change `DATABASE_URL`, for example `postgresql://postgres:yourpassword@localhost:5432/inventory_db`. Then run `npm run setup` again. The database is created if it does not exist.

## Deploy to Render

[render.yaml](render.yaml) describes the app and its PostgreSQL database, so Render creates both.

1. Log in to [Render](https://dashboard.render.com) with GitHub.
2. Choose **New > Blueprint** and pick this repository.
3. Check the list of resources, then choose **Deploy Blueprint**.

Good to know about the free plan:

- The app sleeps after 15 minutes without visitors. The next visit takes about a minute to load.
- **A free database expires after 30 days**, and Render deletes it 14 days later unless you upgrade. To keep data longer, set `DATABASE_URL` to a database from another provider.
- The demo account is public and is reset every time the app starts. Create your own account for real data.

## Features

- Register, log in and log out. Every user sees only their own inventory
- Add, view, edit, delete, search and filter products, with pagination
- Stock in and stock out, with a full movement history
- Low-stock and stock valuation reports, with CSV export
- Dashboard with six key numbers, four charts, low-stock alerts and recent transactions
- Reorder planner: estimates when each product will run out from the last 30 days of stock-outs, suggests how much to order, and shares the list on WhatsApp
- Quick search with `Ctrl+K`: find any product or page, or type `rice -5` to open a filled-in stock-out form
- CSV import for adding many products at once, with row-by-row errors
- Light and dark mode, on desktop, tablet and mobile

## How stock stays correct

- The quantity update and the history entry are saved in one database transaction, so one never exists without the other.
- The available quantity is checked inside the `UPDATE` itself, so two people selling the last item at the same moment cannot take stock below zero.
- A `CHECK (quantity >= 0)` constraint protects the table as well.
- Editing a product cannot change its quantity. Only stock-in and stock-out can.

Deleting a product also deletes its stock history. The app asks for confirmation first.

## Project structure

```
backend/
  config/        Environment settings and database connection pool
  controllers/   Read the request, call a service, send the response
  middleware/    JWT check and central error handling
  routes/        API URLs
  services/      Business logic and SQL
  database/      Schema, setup and sample data
  utils/         Validation, CSV, paging and error helpers
  tests/         API tests
  server.js
frontend/
  css/           Styles
  js/            API client, shared UI helpers and one file per page
  *.html         One file per page
render.yaml      Render deployment settings
docs/
  API.md              API reference
  HINGLISH_GUIDE.md   Every feature explained in Hinglish
```

## Documentation

- [API reference](docs/API.md)
- [Hinglish guide](docs/HINGLISH_GUIDE.md)

## Troubleshooting

| Problem | Fix |
|---|---|
| `Port 5000 is already in use` | Change `PORT` in `backend/.env` |
| `Local PostgreSQL did not start on port 5433` | Another program is using the port. Read `backend/postgres.log`, or change the port in `DATABASE_URL` |
| PowerShell says running scripts is disabled | Use `npm.cmd` instead of `npm`, or use a Command Prompt terminal |
