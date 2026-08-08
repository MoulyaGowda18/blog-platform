# Dispatch — a blog platform with comments

A full-stack blogging platform: user registration/login (JWT auth), creating/editing/deleting
posts, and a comment section — backed by a REST API and a SQLite database.

```
blog-platform/
├── backend/          Express REST API + SQLite database
│   ├── db/            database.js (schema) + blog.sqlite3 (created on first run)
│   ├── middleware/     auth.js (JWT verification)
│   ├── routes/         auth.js, posts.js, comments.js
│   └── server.js       app entrypoint (also serves the frontend)
└── frontend/         Static single-page app (vanilla JS, no build step)
    ├── index.html
    ├── style.css
    └── app.js
```

## 1. Requirements

- [Node.js](https://nodejs.org) 18 or newer (tested on Node 22)
- npm (comes with Node)

No separate database server is needed — it uses SQLite, stored as a single file on disk.

## 2. Setup

```bash
cd backend
npm install
cp .env.example .env      # optional — edit PORT / JWT_SECRET if you like
npm start
```

You should see:

```
Blog platform server running at http://localhost:3000
```

Open **http://localhost:3000** in your browser. The Express server serves both the API
(under `/api/...`) and the frontend, so that's the only URL you need.

For development with auto-restart on file changes:

```bash
npm run dev
```

The database file is created automatically on first run at `backend/db/blog.sqlite3` — nothing
else to configure.

## 3. Using the app

1. **Register** an account (username, email, password).
2. You're logged in immediately and can **write a post** ("New post" in the nav).
3. Anyone (logged in or not) can browse and read posts and search by keyword.
4. Logged-in users can **comment** on any post.
5. Post authors can **edit** or **delete** their own posts; comment authors (or the post's
   author) can remove a comment.
6. Auth persists across reloads via a JWT stored in `localStorage` (7-day expiry).

## 4. REST API reference

All endpoints are prefixed with `/api`. Authenticated endpoints expect
`Authorization: Bearer <token>`.

| Method | Endpoint                    | Auth | Description                          |
|--------|------------------------------|------|---------------------------------------|
| POST   | `/auth/register`             | –    | Create an account, returns a token    |
| POST   | `/auth/login`                | –    | Log in, returns a token               |
| GET    | `/auth/me`                   | ✔    | Current user's profile                |
| GET    | `/posts?page=&limit=&search=`| –    | List posts (paginated, searchable)    |
| GET    | `/posts/:id`                 | –    | Get one post                          |
| POST   | `/posts`                     | ✔    | Create a post                         |
| PUT    | `/posts/:id`                 | ✔*   | Edit your own post                    |
| DELETE | `/posts/:id`                 | ✔*   | Delete your own post                  |
| GET    | `/posts/:id/comments`        | –    | List comments on a post               |
| POST   | `/posts/:id/comments`        | ✔    | Add a comment                         |
| DELETE | `/comments/:id`              | ✔*   | Delete your own comment (or the post author can remove any comment on their post) |

`✔*` = requires auth **and** ownership; otherwise the API returns `403 Forbidden`.

### Example: register + create a post

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","email":"alice@example.com","password":"password123"}'
# → { "token": "...", "user": { "id": 1, "username": "alice", ... } }

curl -X POST http://localhost:3000/api/posts \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token from above>" \
  -d '{"title":"Hello world","content":"My first post!"}'
```

## 5. How it works (for learning)

- **Auth**: passwords are hashed with `bcryptjs`; login issues a signed JWT (`jsonwebtoken`)
  containing the user id, verified on every protected route by `middleware/auth.js`.
- **Database**: `better-sqlite3` gives synchronous, simple SQL access — no ORM, so the raw
  queries in `routes/*.js` are easy to read end to end. Foreign keys cascade deletes (deleting
  a post removes its comments).
- **REST API**: standard resource routes under `/api`, JSON in and out, proper HTTP status
  codes (400 validation, 401 unauthenticated, 403 forbidden, 404 not found).
- **Frontend**: a small hash-router (`#/`, `#/post/:id`, `#/new`, `#/edit/:id`, `#/login`,
  `#/register`) with no build tooling — open `app.js` and every view function is readable
  top to bottom. The token/user are kept in `localStorage` so a refresh stays logged in.

## 6. Ideas to extend it

- Pagination-aware comment threads, or reply-to-comment nesting
- Rich text / Markdown rendering for post content
- Post tags/categories and filtering
- Password reset via email
- Rate limiting on auth endpoints
- Move from SQLite to Postgres for production (swap `db/database.js`)
