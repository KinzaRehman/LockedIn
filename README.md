# Locked In

Locked In is a community challenge tracker. Choose a starter challenge or create your own, log daily check-ins, and compare progress with your group.

[Visit Locked In](https://agrainofsalt.onrender.com)

## Features

- Six starter challenges, plus custom challenges and shared start-date groups.
- Daily KPI tracking, progress, and challenge leaderboards.
- A private goal questionnaire and editable profile.
- Private messages and challenge discussions.

## Tech stack

Node.js, Express, EJS, MongoDB Atlas, and Mongoose. Passport and Express sessions handle sign-in. The browser uses HTML, CSS, and vanilla JavaScript.

## Run locally

1. Install Node.js 22.12 or later and run `npm ci`.
2. Create a root `.env` file. Set `MONGO_URI` to your Atlas development database and `SESSION_SECRET` to a random value of at least 32 characters.
3. Set `APP_URL` to your local origin for password reset links, then run `npm start`.
4. Open [http://localhost:5000](http://localhost:5000).

Local password reset links appear in the server terminal when email delivery is unset.
