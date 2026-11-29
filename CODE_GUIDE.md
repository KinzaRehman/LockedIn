# Locked In code guide

This guide covers Phases 1–8 of the EJS migration. Use it from the root of the repository on `ejs-migration`.

## What changed by phase

| Phase | What to look for |
| --- | --- |
| 1. Audit | The React source showed working account and recovery flows, plus member page scaffolds and an unsaved questionnaire. The migration uses the route → controller → model/view pattern from Binary Upload Boom. |
| 2. Express foundation | The root server starts Express, opens the MongoDB connection, serves public files, and provides `GET /api/health`. |
| 3. Landing and layout | EJS renders the original landing page, and shared partials supply its header, navigation, brand, and footer. The original styles and illustrations carry over. |
| 4. Accounts and profiles | HTML forms submit to Express. Passport checks credentials and uses MongoDB sessions. Users can recover their account and edit their own profile. |
| 5. Challenges and questionnaire | Members can browse and create challenges. Owners can edit and delete theirs. Each member can save and update one private questionnaire. |
| 6. Participation and check-ins | Members can join, leave, and log KPI results. The dashboard shows active challenges and the check-in page calculates daily completion. |
| 7. Leaderboards | Each challenge ranks its participants using check-ins and their prorated weekly commitments. |
| 8. Messaging | The Encouragement inbox opens private threads and challenge discussions with moderation controls. |

The original `client/` and `server/` directories are still in the repository during migration. Root `npm start` runs the EJS app.

## Start locally

1. Install dependencies from the root with `npm install`.
2. Use the root `.env` with the development Atlas URI for `locked-in-ejs-dev` and a long random `SESSION_SECRET`. See [.env.example](.env.example) for the setting names. Git ignores the real `.env`.
3. Run `npm start` and open [http://localhost:5000](http://localhost:5000). Use `/api/health` to check that the server responds. Startup waits for MongoDB and model initialization before listening.

## Find the code

| File or folder | What it does |
| --- | --- |
| [server.js](server.js) | Loads environment settings, starts Express, initializes models, serves `public/`, parses HTML form bodies, configures sessions, and mounts the router. |
| [config/database.js](config/database.js) | Opens the Mongoose connection using `MONGO_URI`. |
| [config/passport.js](config/passport.js) | Defines password verification and how to save and reload an authenticated user for a session. |
| [routes/main.js](routes/main.js) | Connects public, auth, profile, and member URLs to controllers. Mounts the challenge, questionnaire, and messaging routers at their URL prefixes. |
| [routes/challenges.js](routes/challenges.js) | Maps browse, mine, detail, create, edit, delete, join, leave, check-in, and leaderboard requests to the challenge controller. Places fixed paths such as `/mine` before the `/:id` route. |
| [routes/questionnaire.js](routes/questionnaire.js) | Maps the protected questionnaire GET and POST to load and save handlers. |
| [routes/messages.js](routes/messages.js) | Maps inbox, conversation, send, block, report, and delete requests. |
| [controllers/home.js](controllers/home.js) | Supplies landing page content, the health response, and active challenges for the dashboard. |
| [controllers/auth.js](controllers/auth.js) | Handles signup, login, logout, and password reset forms and responses. |
| [controllers/profile.js](controllers/profile.js) | Loads and updates the current account. Changing the recovery email requires the current password. |
| [controllers/challenges.js](controllers/challenges.js) | Validates challenge input, checks ownership, calculates duration, and reads or writes challenges. |
| [controllers/questionnaire.js](controllers/questionnaire.js) | Finds or saves the response for the signed-in user. |
| [controllers/participation.js](controllers/participation.js) | Handles screening, joining, leaving, and the joined list with days logged. |
| [controllers/checkIns.js](controllers/checkIns.js) | Validates and saves today's results and calculates the displayed score. |
| [controllers/leaderboard.js](controllers/leaderboard.js) | Loads challenge records, calculates weekly scores, and prepares ranked rows. |
| [controllers/messages.js](controllers/messages.js) | Finds authorized conversations, pages through history, and handles sends and moderation actions. |
| [models/User.js](models/User.js) | Defines the account fields, including the bcrypt password hash, private reset fields, and private block list. |
| [models/Challenge.js](models/Challenge.js) | Defines challenges and embeds KPI and screening-question rows with their own IDs. |
| [models/QuestionnaireResponse.js](models/QuestionnaireResponse.js) | Defines the five answers and enforces one document per user with a unique index. |
| [models/Participation.js](models/Participation.js), [models/CheckIn.js](models/CheckIn.js) | Store membership and daily results, with compound indexes to prevent duplicates. |
| [models/Message.js](models/Message.js) | Stores private messages and challenge posts with sender, destination, timestamps, and moderation fields. |
| [utils/appDate.js](utils/appDate.js) | Returns the New York calendar date as `YYYY-MM-DD` using the built-in `Intl` formatter. |
| [middleware/auth.js](middleware/auth.js) | Provides `ensureAuth` and `ensureGuest` to control who can reach a route. |
| [middleware/csrf.js](middleware/csrf.js) | Puts a random token in the session, makes it available to forms, and checks it on protected POST requests. |
| [middleware/recoveryRateLimit.js](middleware/recoveryRateLimit.js) | Limits password recovery submissions per IP and renders an error when the limit is reached. |
| [middleware/messageRateLimit.js](middleware/messageRateLimit.js) | Limits inbox searches, sends, and reports per signed-in account. |
| [services/findUserByEmail.js](services/findUserByEmail.js) | Looks up an account by normalized email, including older accounts with mixed case or surrounding spaces. |
| [services/passwordResetEmail.js](services/passwordResetEmail.js) | Delivers reset links through Resend when configured and prints them to the server terminal for local development without email settings. |
| [scripts/seedChallenges.js](scripts/seedChallenges.js) | Optionally inserts six samples into the Atlas development database using a synthetic owner. `npm run seed:challenges` runs it explicitly. |
| [package.json](package.json), [package-lock.json](package-lock.json) | Define commands and dependencies and record exact installed versions. |
| [.gitignore](.gitignore), [.env.example](.env.example), [render.yaml](render.yaml) | Keep local secrets out of Git, show configuration placeholders, and hold deployment settings. Render still uses the original app configuration at this stage. |

### Views and browser files

| Files | Responsibility |
| --- | --- |
| [views/index.ejs](views/index.ejs) | Renders the landing sections from the original page. |
| [views/login.ejs](views/login.ejs), [views/signup.ejs](views/signup.ejs) | Render account forms and submit to `/login` and `/signup`. |
| [views/forgot-password.ejs](views/forgot-password.ejs), [views/reset-password.ejs](views/reset-password.ejs) | Request a reset link and submit a new password with the token from the link. |
| [views/profile.ejs](views/profile.ejs), [views/questionnaire.ejs](views/questionnaire.ejs) | Render the current user's editable profile and private questionnaire. |
| [views/challenges.ejs](views/challenges.ejs), [views/challenge.ejs](views/challenge.ejs), [views/challenge-form.ejs](views/challenge-form.ejs) | Render the two challenge lists, individual details, and shared create/edit form. |
| [views/dashboard.ejs](views/dashboard.ejs), [views/joined-challenges.ejs](views/joined-challenges.ejs) | Show active dashboard challenges and a member's full joined list with days logged. |
| [views/join-challenge.ejs](views/join-challenge.ejs), [views/check-in.ejs](views/check-in.ejs) | Render screening answers and today's KPI results as HTML forms. |
| [views/leaderboard.ejs](views/leaderboard.ejs), [views/challenge-leaderboard.ejs](views/challenge-leaderboard.ejs) | List available leaderboards and render one challenge's rankings. |
| [views/inbox.ejs](views/inbox.ejs), [views/conversation.ejs](views/conversation.ejs) | Render the Encouragement inbox and a shared private or group thread. |
| `views/partials/` | `header.ejs` starts the page and loads assets. `footer.ejs` closes it. `brand.ejs` shares the logo. `navbar.ejs` and `member-navbar.ejs` show public and member links. `alerts.ejs` renders messages. `csrf.ejs` provides the hidden token. `kpi-fields.ejs` and `screening-fields.ejs` render repeatable challenge rows. |
| [public/css/style.css](public/css/style.css), `public/imgs/` | Supply layout, theme colors, responsiveness, favicon, and the focus illustration. |
| [public/js/theme.js](public/js/theme.js), [public/js/challenge-form.js](public/js/challenge-form.js) | Set and save the browser theme and add or remove challenge form rows. The server still validates everything submitted. |

## Follow a request through Express

A route pairs a method and path with functions. In `routes/main.js`, `router.use('/challenges', challengeRoutes)` gives the challenge router its prefix. Then `router.get('/mine', addToken, challenges.getMyChallenges)` handles `GET /challenges/mine`. The router's `ensureAuth` runs first. The controller asks Mongoose for matching documents:

```js
const challenges = await Challenge.find({ createdBy: req.user.id })
  .sort({ createdAt: -1, _id: -1 }).lean();
```

`Challenge` is the model imported from [models/Challenge.js](models/Challenge.js). Mongoose translates the filter to a MongoDB query. `lean()` returns plain objects for rendering. The controller sends those objects to EJS with `res.render('challenges', ...)`. The template loops over the list and displays the name with `<%= challenge.name %>`. That tag escapes HTML. The `<%- include(...) %>` tag inserts trusted partial markup.

A standard HTML form uses `method="post"` and an `action` URL. Each input's `name` becomes a key in `req.body` after `express.urlencoded` parses it. For example, `name="daysPerWeek"` arrives as text. The controller validates it, then converts it to a number. Repeated input names give the challenge form its lists of values. After a successful write, a `303` response tells the browser to open a GET page, so refreshing the result does not resubmit the form.

## Request lifecycles

```mermaid
flowchart LR
    A["GET /"] --> B["routes/main.js"]
    B --> C["home.getIndex"]
    C --> D["index.ejs and shared partials"]
    D --> E["Browser loads CSS and theme script"]
```

```mermaid
flowchart LR
    A["POST /login"] --> B["Express fills req.body"]
    B --> C["Route checks guest status and CSRF token"]
    C --> D["auth.postLogin calls Passport Local"]
    D --> E["User lookup and bcrypt comparison"]
    E --> F["req.logIn and serializeUser"]
    F --> G["MongoDB session plus signed browser cookie"]
    G --> H["GET /dashboard with cookie"]
    H --> I["deserializeUser loads req.user"]
    I --> J["ensureAuth allows dashboard.ejs"]
```

`LocalStrategy` is the function Passport calls to check the submitted email and password. `bcrypt.compare` checks a password against the existing hash. Signup uses `bcrypt.hash` before saving the password. `serializeUser` saves a small account ID and version in the session. The cookie identifies that session. On the next request, `deserializeUser` reloads the account and puts it on `req.user` if the version still matches. `ensureAuth` then permits access to a member page. Logout destroys the session and clears the cookie.

```mermaid
flowchart LR
    A["POST /signup"] --> B["auth.postSignup checks fields and duplicates"]
    B --> C["bcrypt hashes the password"]
    C --> D["User.create saves the account"]
    D --> E["req.logIn saves a session"]
    E --> F["GET /questionnaire"]
```

```mermaid
flowchart LR
    A["POST /forgot-password"] --> B["Rate limit and account lookup"]
    B --> C["Store hashed token and expiry for known account"]
    C --> D["Deliver raw token in reset link"]
    D --> E["POST /reset-password"]
    E --> F["Replace password and consume valid token"]
    F --> G["Increment sessionVersion so old logins expire"]
```

The reset token expires in 30 minutes. The database stores its SHA-256 hash. A single MongoDB update checks the token and expiry, replaces the password hash, and removes the token. The recovery request displays the same result message for known and unknown emails.

```mermaid
flowchart LR
    A["GET /profile"] --> B["ensureAuth loads the protected route"]
    B --> C["profile.getProfile renders req.user"]
    C --> D["POST /profile with edited fields"]
    D --> E["CSRF check and profile.postProfile"]
    E --> F["Update only the User matching req.user.id"]
    F --> G["Redirect to profile"]
```

An email change checks the current password and clears reset links for the old address. The profile controller accepts username, email, and motivation as account fields.

```mermaid
flowchart LR
    A["Browse or open a challenge"] --> B["Challenge router and ensureAuth"]
    B --> C["Controller queries Challenge and calculates duration"]
    C --> D["EJS renders list or detail"]
    E["Submit create, edit, or delete form"] --> F["Session and CSRF checks"]
    F --> G["Controller validates fields or checks ownership"]
    G --> H["Challenge write in MongoDB"]
    H --> I["Browser follows redirect"]
```

`calendarDate` checks that each date exists on the calendar. `withDuration` divides the number of milliseconds between UTC midnights by the length of a day and adds one. A challenge with matching start and end dates lasts one day. Dates are stored as `YYYY-MM-DD`. An edit keeps the IDs of submitted existing rows and Mongoose creates IDs for new rows. The form's version and optimistic concurrency check protect against a stale edit overwriting a newer save.

```mermaid
flowchart LR
    A["GET /questionnaire"] --> B["ensureAuth"]
    B --> C["Find response by req.user.id"]
    C --> D["questionnaire.ejs fills the fields"]
    D --> E["POST /questionnaire with partial or full answers"]
    E --> F["Check CSRF and validate answers"]
    F --> G["Update or insert one response for req.user.id"]
    G --> H["Redirect to /challenges"]
```

`updateOne` with `upsert: true` inserts a document on the first save and updates it on later saves. The unique index on `user` protects the one-response rule. Both reads and writes are scoped to the account in the session.

## Database relationships

```mermaid
erDiagram
    USER ||--o{ CHALLENGE : creates
    USER ||--o| QUESTIONNAIRE_RESPONSE : saves
    CHALLENGE ||--|{ DAILY_KPI : embeds
    CHALLENGE ||--o{ SCREENING_QUESTION : embeds
    USER {
      ObjectId _id
      string username
      string email
      string motivation
    }
    CHALLENGE {
      ObjectId _id
      ObjectId createdBy
      string name
      string category
      string startDate
      string endDate
      number daysPerWeek
    }
    QUESTIONNAIRE_RESPONSE {
      ObjectId _id
      ObjectId user
      string goal
      string motivation
      number commitmentDays
      string obstacle
      string action
    }
```

`createdBy` and `user` reference a document in `users`. In `getChallenge`, `populate('createdBy', 'username')` looks up the creator's username for display. KPI and screening rows live inside the challenge document. The `sessions` collection is managed by the Express session store and holds login state.

## Inspect development records in Atlas

1. Save a challenge and a questionnaire from a development account in the app.
2. In the Atlas project that hosts the development cluster, open **Data Explorer** and expand **locked-in-ejs-dev**.
3. In **challenges → Documents**, filter by a known name, such as `{ "name": "Reading practice" }`. Expand `dailyKpis` and `screeningQuestions` to see each row's `_id`. Duration is derived when the app renders the challenge.
4. For your own questionnaire, find your development account in **users** by `username` and copy its `_id`. Open **questionnaireresponses → Documents** and use `{ "user": ObjectId("your-24-character-user-id") }`, replacing the example with that ID. The same ID can filter challenges via `createdBy`.
5. Use **Find** to apply each filter. If the results are empty, check the selected database, exact filter value, and whether the form save completed. Use Data Explorer for inspection when learning how the app writes these records.

[Atlas document browser](https://www.mongodb.com/docs/atlas/atlas-ui/documents/) · [Atlas filter syntax](https://www.mongodb.com/docs/atlas/atlas-ui/query/filter/)

## Practice questions

1. Why is `/mine` registered before `/:id`? What does `req.params.id` contain on a detail request?
2. When does a controller read `req.body`, and when does it read `req.user`?
3. What travels in the session cookie? What lives in MongoDB? What changes when someone resets their password?
4. Why do both challenge update and delete check ownership on the server? What happens if a user manually submits the form URL?
5. How can you find a challenge creator in Atlas from `createdBy`? Why does deleting a KPI row differ from editing its label?
6. Why does a second save update a questionnaire? Why is its motivation answer separate from the profile field?

## Small coding exercises

Try these in a disposable copy with `locked-in-ejs-dev`, then revert the exercise changes.

1. **Trace a form field.** Follow `daysPerWeek` through the form, controller, model, and details view. Temporarily change the detail label, then verify a stored record is unaffected.
2. **Check date math.** Create a same-day challenge and a seven-day challenge. Compare dates in Atlas with the duration on each detail page. Try an end date before the start date and locate the controller error.
3. **Watch a stable ID.** Copy a KPI's `_id` from Atlas. Edit its target in the app and check the ID again. Add a new KPI and compare the two IDs.
4. **Test privacy.** Sign in to two development accounts in separate browser profiles. Save different questionnaire goals. Check that each browser shows only its account's answers and trace the query filter that makes that happen.
5. **Debug a route.** Temporarily log `req.method` and `req.path` inside `getMyChallenges`, then request `/challenges/mine`. Remove the log after observing the output. Use request metadata for debugging and keep passwords, session cookies, and reset tokens out of logs.

## Phase 6 — Participation and check-ins

### References and compound indexes

```mermaid
erDiagram
    USER ||--o{ PARTICIPATION : joins
    CHALLENGE ||--o{ PARTICIPATION : accepts
    PARTICIPATION ||--o{ CHECK_IN : records
```

An `ObjectId` is MongoDB's document identifier. `Participation.user` and `Participation.challenge` store the IDs of two separate documents. `CheckIn.participation` points to the membership that owns the result. The screening entries store question IDs from the challenge, and the result entries store KPI IDs from that same challenge. The app uses those IDs to match submitted values to the right question or KPI.

A compound index covers multiple fields together. The index on `{ user: 1, challenge: 1 }` lets the same member join different challenges while preventing two records for the same member and challenge. The index on `{ participation: 1, date: 1 }` lets the user log different dates while enforcing one record per day for that membership. MongoDB enforces uniqueness even when two requests arrive together. [Participation model](models/Participation.js) · [CheckIn model](models/CheckIn.js)

### Join, leave, and list your challenges

```mermaid
flowchart LR
    A["POST /challenges/:id/join"] --> B["Session and CSRF checks"]
    B --> C["Validate screening answers and form version"]
    C --> D["Transaction sets firstJoinedAt and creates participation"]
    D --> E["Redirect to challenge details"]
    F["POST /challenges/:id/leave"] --> G["Find active participation for req.user.id"]
    G --> H["Set leftAt and keep history"]
    H --> I["Redirect to Joined challenges"]
```

The transaction in `participation.join` commits the first membership and the challenge lock together. It also increments the challenge version. A creator's open edit form carries the previous version, so it cannot overwrite requirements after that join. If the edit commits first, the join form carries an old version and the member must review the updated requirements. The delete query checks `firstJoinedAt` in the database write itself. If deletion wins before anyone joins, the join has no challenge to save against. [Participation controller](controllers/participation.js) · [Challenge controller](controllers/challenges.js)

The joined list starts with `Participation.find({ user: req.user.id })`. Mongoose's `populate` fills in the referenced challenge name and dates. The controller loads check-in membership IDs in one query and counts them in JavaScript. The dashboard applies date filters to the populated challenges and shows those underway today for memberships with no `leftAt`. [Participation controller](controllers/participation.js) · [Dashboard controller](controllers/home.js)

### Submit or edit today's results

```mermaid
flowchart LR
    A["GET today's check-in"] --> B["Load the signed-in member and challenge"]
    B --> C["Load today's CheckIn and prefill the form"]
    C --> D["POST one result per KPI"]
    D --> E["Validate membership, New York date, and values"]
    E --> F["Transaction updates membership and upserts today's CheckIn"]
    F --> G["Redirect and calculate the displayed score"]
```

The controller uses `req.user.id` to find the membership and takes today's New York date from `appDate()`. A form left open past midnight must be reopened. The transaction updates the membership version before upserting the check-in. This means a concurrent leave and check-in write contend on the same membership document. If the leave wins, a retried check-in sees `leftAt` and is rejected. If the check-in wins, the later leave preserves it. `CheckIn.updateOne(..., { upsert: true })` inserts today's record on the first save and updates that record on later saves. [Check-in controller](controllers/checkIns.js) · [Application date helper](utils/appDate.js)

For a minimum target, the shared scoring method on `CheckIn` divides the actual result by the target and caps the result at 100%. For a maximum, it gives 100% when the actual value is at or below the target, and 0% otherwise. A 45-minute result against 60 minutes earns 75%. A result of zero against a maximum of zero earns 100%. Together they average 87.5%, displayed as 88%. MongoDB stores the actual numbers. The controller rounds only when preparing the displayed percentage. A day with no record has no score. Weekly commitments stay flexible. Phase 7 applies the weekly consistency calculation below. [Check-in model](models/CheckIn.js) · [Check-in controller](controllers/checkIns.js)

### Five practice questions

1. Why can one user have several `Participation` records while being prevented from joining the same challenge twice?
2. How does a saved `kpiId` tell the controller which target to use, even when two KPIs have similar labels?
3. What could happen if saving `firstJoinedAt` and creating the first participation were separate writes?
4. Why does the check-in transaction also update the participation document?
5. What score does a check-in earn for 30 against a minimum of 60 and 3 against a maximum of 2? What changes if the second result is 2?

### Independent exercise

In a disposable copy using `locked-in-ejs-dev`, add a line below the daily percentage that says how many KPIs met their targets. Calculate the count in the controller using today's saved results and pass it into the EJS view. Test it with one minimum and one maximum KPI. Keep the saved check-in document and percentage formula as they are.

## Phase 7 — Challenge leaderboard

### Which files and queries are involved?

[Challenge details](views/challenge.ejs) and the [leaderboard index](views/leaderboard.ejs) link to `GET /challenges/:id/leaderboard`. [The challenge router](routes/challenges.js) checks the session with `ensureAuth`, validates the challenge ID, and calls `getChallengeLeaderboard`.

The [leaderboard controller](controllers/leaderboard.js) uses three model queries:

1. `Challenge.findById(req.params.id)` loads the challenge name, date range, weekly commitment, and KPI targets.
2. `Participation.find({ challenge: challenge._id })` loads participation IDs, join and leave timestamps, and user IDs. `populate('user', 'username')` resolves each user ID to a username.
3. `CheckIn.find({ participation: { $in: ... }, date: ... })` loads relevant check-ins from the challenge start through today or its last day. `$in` means the participation ID must match one of the IDs from the preceding query.

The controller groups check-ins by participation ID in a JavaScript `Map` and passes only ranks, usernames, days logged, displayed percentages, and the You and Left flags as table rows. The controller calculates results each time the page opens. The database has no leaderboard collection or saved leaderboard score.

```mermaid
flowchart LR
    A["GET /challenges/:id/leaderboard"] --> B["ensureAuth and challenge ID validation"]
    B --> C["Leaderboard controller"]
    C --> D["Read Challenge, Participation, and CheckIn"]
    D --> E["Calculate weekly and overall scores"]
    E --> F["Sort rows and assign shared ranks"]
    F --> G["EJS renders the table"]
```

### Read the scoring code line by line

The eligible range starts on the later of the challenge start or the member's join date. It ends on the earliest of today's date, the challenge end, or the member's leave date. Both endpoints count, and `appDate` converts timestamps to New York calendar dates. The controller filters check-ins to that range. If none are eligible, it returns zero days logged and a null score, which the view shows as **Unranked**.

The controller maps each logged date to the raw daily percentage from `CheckIn.calculateDailyPercentage`. The same method serves the daily check-in page. It gives each KPI an equal weight and returns the average before rounding. [Check-in model](models/CheckIn.js) · [Leaderboard controller](controllers/leaderboard.js)

Inside `scoreParticipation`, the loop handles one Monday–Sunday week or partial week at a time:

| Line in the calculation | What it does |
| --- | --- |
| `const mondayOffset = (new Date(day).getUTCDay() + 6) % 7;` | Turns the date's weekday into a position from 0 for Monday to 6 for Sunday. UTC here is a way to do date-only arithmetic safely after the New York dates have been selected. |
| `const eligibleDays = Math.min(7 - mondayOffset, (lastDay - day) / millisecondsPerDay + 1);` | Counts the days remaining in that week or until the member's last eligible day, whichever comes first. |
| `const expectedDays = challenge.daysPerWeek * eligibleDays / 7;` | Prorates the weekly commitment. The loop runs only when at least one day is eligible, so this value is positive. |
| `for (let offset = 0; offset < eligibleDays; offset++)` | Walks the eligible dates and adds each saved daily percentage to `totalDailyScore`. Each saved date also increments `daysLogged`. |
| `const performance = daysLogged ? totalDailyScore / daysLogged : 0;` | Averages the daily KPI scores, with zero performance for a week without check-ins. |
| `const consistency = Math.min(daysLogged / expectedDays, 1);` | Gives full consistency credit once the commitment is met. The cap keeps extra check-ins in one week from filling misses in another. |
| `const weeklyScore = performance * consistency;` | Combines quality of effort with how often the member checked in. |
| `weightedScore += weeklyScore * expectedDays;` | Adds the week's weighted contribution. A full week carries more weight than a partial week. |
| `totalExpectedDays += expectedDays;` | Keeps the denominator for the weighted average. |
| `day += eligibleDays * millisecondsPerDay;` | Moves to the next week or finishes the loop. |
| `const score = totalExpectedDays ? weightedScore / totalExpectedDays : null;` | Calculates the overall average and has a guard for a zero denominator. |

The controller formats the final score with `toFixed(1)`. It sorts by that displayed number and alphabetizes ties by username. Thus two rows showing 80.0% share a rank, and a third ranked row gets rank 3. A logged day can produce a ranked 0.0%. Weeks without any check-in count toward consistency for members who have logged elsewhere. Personal to-dos stay outside the score.

### Numerical examples

| Situation | Performance, consistency, and result |
| --- | --- |
| One perfect check-in in a full week with a four-day commitment | 100% performance × 1/4 consistency = **25.0%**. |
| Four check-ins averaging 80% in that same week | 80% performance × full consistency = **80.0%**. |
| A late join leaves three eligible days in a four-day commitment week. The member logs one 90% day. | Expected days are 4 × 3/7. The result is 90% × 1/(4 × 3/7) = **52.5%**. |
| A five-day commitment week is underway through Wednesday. Two check-ins average 90%. | Expected days are 5 × 3/7. The result is **84.0%**. |
| A four-day commitment across two full weeks. Five perfect days in week one and no logs in week two. | Weekly scores are 100% and 0%. The weights are both four, for **50.0%** overall. |
| A member leaves after six eligible days in a seven-day commitment week. Three logs average 80%. | 80% × 3/6 = **40.0%**. Their date range stops on the day they left. |

### Five practice questions

1. Which three collections does the controller read, and how do their IDs connect?
2. Why is expected commitment 4 × 3/7 when a member joins with three days remaining in a four-day commitment week?
3. What is the difference between an unranked row and a ranked 0.0% row?
4. Can a perfect fifth check-in in one four-day commitment week make up for an empty second week? Which line enforces the rule?
5. Which date keeps a former participant's score from changing as the challenge continues? Why do two displayed 80.0% scores share a rank?

### Independent exercise

In a disposable copy, pass each row's total expected days into the view and display it in a new table column. Round that column to one decimal only for display. Confirm a full-week commitment of four displays 4.0, and a three-day eligible window displays 1.7. Verify that the existing ranks are unchanged.

## Phase 8 — Messaging

### Schema and relationships

[Message.js](models/Message.js) uses one collection for private messages and challenge posts. The `kind` field tells the model which destination it should expect.

| Field | Meaning |
| --- | --- |
| `kind` | `private` means the message has a `recipient`. `challenge` means it has a `challenge`. |
| `sender` | ObjectId of the user who posted. The controller always uses `req.user.id`. |
| `recipient` or `challenge` | ObjectId of the receiving user or the group challenge. Each message uses one destination. |
| `body` and `createdAt` | The submitted plain text, capped at 2,000 characters, and the server timestamp. |
| `deletedAt` and `deletedBody` | When the sender removed the message and the original text retained for authorized review. Deletion removes the text from `body`. |
| `reports` | Private entries storing the reporter's user ID, reason, and time. |

[User.js](models/User.js) adds `blockedUsers`, an array of user ObjectIds. Mongoose excludes it from ordinary user queries through `select: false`. The same option protects `deletedBody` and `reports` on messages. No usernames, emails, or challenge names are copied into message records. Mongoose looks up the display names using the saved references.

```mermaid
erDiagram
    USER ||--o{ MESSAGE : sends
    USER o|--o{ MESSAGE : receives_privately
    CHALLENGE o|--o{ MESSAGE : contains_group_posts
    USER ||--o{ PARTICIPATION : joins
    CHALLENGE ||--o{ PARTICIPATION : grants_group_access
    USER }o--o{ USER : blocks
    MESSAGE ||--o{ REPORT : embeds
    USER ||--o{ REPORT : submits
```

The recipient and challenge relationships are optional individually. Model validation makes them mutually exclusive and requires the correct destination for the message kind.

### Private threads and pagination

```mermaid
flowchart LR
    A["Open inbox or submit exact username"] --> B["Inbox router checks session and CSRF on POST"]
    B --> C["Controller looks up the other user or lists conversations"]
    C --> D["Private thread finds messages between the two IDs"]
    D --> E["EJS renders escaped text and timestamps"]
    F["POST a reply"] --> G["Check form, rate limit, and both block lists"]
    G --> H["Save Message and redirect to private thread"]
```

In [messages.js](controllers/messages.js), `getInbox` finds private messages where the signed-in user is the sender **or** recipient. It selects participants and timestamps. The controller sorts most recent first and keeps the first message it sees for each other user. A separate membership query supplies the group discussion links. `startPrivate` uses `User.findOne({ username })` for exact lookup and selects only the destination ID.

`privateThread` uses an `$or` filter with two cases. One matches messages from the viewer to the other member, and the other matches messages in the reverse direction. The viewer is always the signed-in member. A request for another user's ID therefore opens the viewer's own thread with that user.

`renderConversation` sorts by `createdAt` and then `_id`, newest first. It requests 51 messages, renders at most 50 in reading order, and uses the extra record to decide whether to show **Older messages**. When a cursor is present, the controller first looks up that message with the same conversation filter. The next query asks for earlier timestamps, with lower IDs breaking ties at the same timestamp. A cursor from a different conversation returns a generic 404. Timestamps are formatted in New York time.

### Group discussions

```mermaid
flowchart LR
    A["GET or POST challenge discussion"] --> B["Inbox router checks session and CSRF on POST"]
    B --> C["Find Participation by viewer, challenge, and leftAt null"]
    C --> D["GET reads challenge history and renders EJS"]
    C --> E["POST checks the challenge end date"]
    E --> F["Save Message with challenge ID and redirect"]
```

`activeMembership` calls `Participation.findOne({ user, challenge, leftAt: null })` and populates the challenge name and end date. The same check applies to creators. Members can read and post before the start date and through the end date. After that, they can read and report, and posting and deletion are disabled. Leaving removes access and leaves earlier posts available to eligible members.

### Blocking, reports, and deletion

- **Block and unblock.** The controller uses MongoDB's `$addToSet` to add an ID once and `$pull` to remove it from the signed-in user's list. A private send checks both account documents in one transaction. It touches both documents so that a simultaneous block and send are ordered. If either account has blocked the other, the transaction saves no message. Existing private history stays readable and group access still follows participation.
- **Report.** The controller verifies conversation access and checks that the viewer did not send the message and that it is still visible. The `updateOne` filter checks `'reports.reporter': { $ne: req.user.id }` before appending. MongoDB checks that filter when writing, so two concurrent requests from the same reporter still produce one report. Reports are for authorized review in Atlas.
- **Delete.** The controller verifies both thread access and sender ID. A single MongoDB update sets `deletedAt`, moves `body` into private `deletedBody`, and unsets `body`. The conversation projection selects only ordinary fields and the view displays **Message deleted.**
- **Validate every POST.** Forms use the existing CSRF partial, and Express checks the token before the controller runs. The inbox limits each account to 10 username lookups, 15 sends across all threads, and 10 reports per minute in the current server process. EJS uses escaped `<%= ... %>` output for message text and usernames.
- **Order group posts and leaves.** A group post touches the membership inside the message transaction. If a leave wins first, the post sees that the membership ended. If the post wins first, it remains in the discussion after the member leaves.

### Inspect development messages in Atlas

1. Send a message using a development account. In Atlas, open **Data Explorer → locked-in-ejs-dev → messages → Documents**.
2. For private history, find the relevant account IDs in `users` and filter by `kind: "private"` and the corresponding `sender` and `recipient` ObjectIds. Swap the two IDs to inspect the opposite direction.
3. For a group, copy the challenge's `_id` and filter with `{ "kind": "challenge", "challenge": ObjectId("YOUR_CHALLENGE_ID") }`.
4. Check `createdAt` on a new message. In an authorized development review, check that deleting a message moves its original content to `deletedBody` and adds `deletedAt`. Reports appear under `reports`. Keep these moderation fields private.

[Atlas document browser](https://www.mongodb.com/docs/atlas/atlas-ui/documents/) · [Atlas filter syntax](https://www.mongodb.com/docs/atlas/atlas-ui/query/filter/)

### Five practice questions

1. How can you tell whether a saved message is private or belongs to a challenge?
2. Why does a private thread query include both sender and recipient directions?
3. Why must the controller verify that a pagination cursor belongs to the current thread?
4. What happens to a challenge discussion when a member leaves, and what happens when the challenge ends?
5. How do `$addToSet`, the report filter, and the deletion update each protect data when requests are retried?

### Independent exercise

In a disposable copy, add a small **Messages loaded** line above the conversation history. Pass the count from the controller to EJS. Open a thread with more than 50 messages and confirm the count matches the visible page, including the final page and any deleted placeholders.

## Final deployment checks to carry forward

- Verify Resend password recovery with an approved test account and production email configuration.
- Verify the session cookie has the `Secure` attribute over HTTPS through the deployed proxy.
- Agree on a formal retention and privacy policy before public deployment, including who can view original deleted text and reports, how long they are kept, and how to purge them. There is no automatic purge in Phase 8.
