# Bulk Mail

A full-stack bulk email application built with the **MERN stack** (MongoDB, Express, React, Node.js). An admin logs in, writes one message, sends it to many recipients at once, and reviews every send in a history page. The interface is responsive on phones, tablets and desktops.

**Live demo:** https://bulk-mailer-version-2.vercel.app
**API:** https://bulk-mailer-version-2.onrender.com

> The API runs on a free Render instance, so the first request after a period of inactivity can take around a minute while it wakes up.

---

## Features

- Admin login with JWT authentication
- Compose form with subject, message and multiple recipients
- Recipients can be separated by commas, spaces or new lines, with a live count and invalid-address detection
- Duplicate addresses are removed automatically
- Each recipient is mailed individually, and the result is recorded per recipient
- Send status of `sent`, `partial` or `failed`, with clear success and failure messages
- Email history page showing subject, message preview, date, status and per-recipient results
- Responsive layout for phone, iPad and desktop
- Server-side validation, error handling and logging

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, plain CSS |
| Backend | Node.js, Express |
| Database | MongoDB with Mongoose (MongoDB Atlas in production) |
| Email | Nodemailer (SMTP) locally, Brevo HTTP API in production |
| Auth | JSON Web Tokens |
| Hosting | Vercel (frontend), Render (backend), MongoDB Atlas (database) |

## Project structure

```
bulk-mail/
├── client/                 # React frontend
│   ├── src/
│   │   ├── App.jsx         # Login, Compose and History
│   │   ├── main.jsx
│   │   └── styles.css      # Responsive styles
│   ├── index.html
│   └── vite.config.js      # Dev proxy to the API
├── server/                 # Express backend
│   ├── index.js            # Routes, model, mail sending
│   ├── package.json
│   └── .env.example
└── README.md
```

## Run locally

### Prerequisites
- Node.js (LTS)
- MongoDB running locally, or a MongoDB Atlas connection string
- A Gmail account with an App Password (for local sending), or a Brevo API key

### 1. Clone the repository
```bash
git clone https://github.com/theja1212-hub/Bulk-Mailer-version-2.git
cd Bulk-Mailer-version-2
```

### 2. Start the backend
```bash
cd server
cp .env.example .env      # on Windows: copy .env.example .env
npm install
npm run dev
```
Fill in `.env` (see the table below). You should see `API running on port 5000`.

### 3. Start the frontend
Open a second terminal:
```bash
cd client
npm install
npm run dev
```
Open http://localhost:5173 and log in with the admin email and password from your `.env`.

## Environment variables (server)

| Variable | Description |
|---|---|
| `PORT` | Server port (default 5000) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Long random string used to sign tokens |
| `ADMIN_EMAIL` | Admin login email |
| `ADMIN_PASSWORD` | Admin login password |
| `CLIENT_URL` | Frontend URL allowed by CORS, with no trailing slash |
| `SMTP_SERVICE`, `SMTP_USER`, `SMTP_PASS` | Gmail SMTP settings for local sending (use an App Password) |
| `BREVO_API_KEY`, `BREVO_SENDER` | Brevo API key and verified sender, used in production |

When `BREVO_API_KEY` is set, mail is sent through Brevo's HTTP API. Otherwise it falls back to SMTP through Nodemailer.

### Environment variable (client)

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend URL in production, with no trailing slash. Leave empty locally. |

## API reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/login` | No | Body: `{ email, password }`. Returns `{ token }`. |
| POST | `/api/mail/send` | Bearer token | Body: `{ subject, body, recipients[] }`. Sends and saves the record. |
| GET | `/api/mail/history` | Bearer token | Returns the latest 100 sent mails. |

### Mail record (MongoDB)
```js
{
  subject: String,
  body: String,
  recipients: [String],
  results: [{ email, ok, error }],
  status: "sent" | "partial" | "failed",
  createdAt, updatedAt
}
```

## Deployment

- **Database:** MongoDB Atlas, with network access allowing the hosting provider.
- **Backend:** Render web service with root directory `server`, build command `npm install`, start command `npm start`.
- **Frontend:** Vercel project with root directory `client` and the `VITE_API_URL` variable set.
- **Email:** Render's free tier blocks outbound SMTP ports (25, 465, 587), so production uses Brevo's HTTP API over HTTPS instead of Gmail SMTP.

## Possible improvements

- Import recipients from a CSV file
- Resend to failed recipients only
- Delete entries from history
- HTML email bodies and templates
- Rate limiting and a sending queue for large lists

## Author

**Theja** — [github.com/theja1212-hub](https://github.com/theja1212-hub)
