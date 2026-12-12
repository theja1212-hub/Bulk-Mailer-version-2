# Bulk Mail (MERN)

React + Express + MongoDB + Nodemailer. Responsive for phone, iPad and desktop.

## Run
1. MongoDB running locally (or use an Atlas URI).
2. Backend:  `cd server && cp .env.example .env` (fill it in) `&& npm install && npm run dev`
3. Frontend: `cd client && npm install && npm run dev` then open http://localhost:5173
4. Log in with ADMIN_EMAIL / ADMIN_PASSWORD from `server/.env`.

Gmail needs an App Password (Google Account > Security > 2-Step Verification > App passwords).

## API
- POST /api/login            { email, password } -> { token }
- POST /api/mail/send        { subject, body, recipients[] }  (Bearer token)
- GET  /api/mail/history     (Bearer token)
