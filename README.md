# Locked In

Locked In is a community challenge tracker. Choose a starter challenge or create your own, log daily check-ins, and compare progress with your group.

[Visit Locked In](https://agrainofsalt.onrender.com)

## Features

- Discover six starter challenges and community challenges, or create your own.
- Use the dashboard to log or update today's KPIs, see your score and progress, and manage upcoming, active, and past challenges.
- Compare scores on the overall and challenge leaderboards.
- Save a private questionnaire and update your profile.
- Send private messages and join challenge discussions. Deleted messages disappear from the conversation.

## Tech stack

Node.js, Express, EJS, MongoDB Atlas, and Mongoose. Passport and Express sessions handle sign-in. The browser uses HTML, CSS, and vanilla JavaScript.

## Run locally

1. Install Node.js 22.12 or later and run `npm ci`.
2. Create a root `.env` file. Set `MONGO_URI` to your Atlas connection string for `locked-in-ejs-dev` and `SESSION_SECRET` to a random value of at least 32 characters.
3. Set `PORT=3030` and `APP_URL=http://localhost:3030` so password reset links point to your local app.
4. Run `npm start` and open [http://localhost:3030](http://localhost:3030).

If `PORT` is unset, the server uses port 5000. Local password reset links appear in the server terminal when email delivery is unset.
