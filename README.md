# Locked In

Locked In is a community challenge tracker. Choose a starter challenge, log daily check-ins, and compare progress with your group.

[Visit Locked In](https://lockin-4ky0.onrender.com)

## Completed MVP features

- Public landing page, registration, login, logout, and account recovery.
- Member profile and private onboarding questionnaire.
- Browse six predefined challenges and choose a start date to join a group.
- Log or update daily KPIs and track progress on the dashboard.
- Compare scores on the overall and challenge leaderboards.

## Planned features

- Custom challenge creation. The Create Challenge page shows a coming-soon message.
- Challenge discussion. Members can comment on the challenge page and see recent activity in the Inbox. Direct messages are in progress.

## Tech stack

Node.js, Express, EJS, MongoDB Atlas, and Mongoose. Passport and Express sessions handle sign-in. The browser uses HTML, CSS, and vanilla JavaScript.

## MVC request flow

When you select **Save progress** on the dashboard, Express checks your session and form token. The controller validates the check-in, saves it through Mongoose, and redirects you back to the dashboard. The next request loads the saved data and renders the updated page.

```mermaid
sequenceDiagram
    participant B as Browser
    participant R as Express routes and middleware
    participant C as Controller · controllers/checkIns.js
    participant M as Models · Mongoose
    participant D as MongoDB Atlas
    participant V as View · views/dashboard.ejs

    B->>R: POST /challenges/:id/check-in
    R->>R: Check session and CSRF token
    R->>C: saveCheckIn
    C->>M: Check membership and save today's KPI results
    M->>D: Read participation and update or insert the check-in
    D-->>M: Confirm the write
    M-->>C: Save complete
    C-->>B: 303 redirect to the dashboard
    B->>R: GET /dashboard
    R->>C: getDashboard after session check
    C->>M: Load challenges and check-ins
    M->>D: Read saved data
    D-->>M: Return records
    M-->>C: Return challenge and check-in data
    C-->>V: Render updated progress and today's score
    V-->>B: Return dashboard HTML
```

## Run locally

1. Install Node.js 22.12 or later and run `npm ci`.
2. Create a root `.env` file. Set `MONGO_URI` to your Atlas connection string for `locked-in-ejs-dev` and `SESSION_SECRET` to a random value of at least 32 characters.
3. Set `PORT=3030` and `APP_URL=http://localhost:3030` so password reset links point to your local app.
4. Run `npm start` and open [http://localhost:3030](http://localhost:3030).

If `PORT` is unset, the server uses port 5000. Local password reset links appear in the server terminal when email delivery is unset.

For password reset email on Render, set `RESEND_API_KEY` and `EMAIL_FROM` in the service's environment. Use a sender address on a [domain verified in Resend](https://resend.com/docs/dashboard/domains/introduction). Reset links use `APP_URL` when set and otherwise use Render's public service URL. If Resend rejects a request, check the HTTP status in the Render logs and the corresponding request in Resend Logs.
