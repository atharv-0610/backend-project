# backend-project

A REST API and browser frontend for a YouTube-style video hosting platform built with Node.js, Express 5, MongoDB, Mongoose, JWT, and Cloudinary.

This repository follows the [Chai aur Javascript Backend playlist](https://youtube.com/playlist?list=PLu71SKxNbfoBGh_8p_NS-ZAh6v7HhYqHW&si=Z_NBvgNktHrshXng) and extends it with centralized error handling, completed controllers across all routes, a local browser UI served from `public/`, and a sample video seed script.

## Features

- User registration, login, logout, password changes, profile updates, and avatar or cover image uploads via Multer and Cloudinary.
- Access token and refresh token authentication with `bcrypt` password hashing and `verifyJWT` route protection.
- Video publishing, search, sorting, pagination, view counter updates, publish status toggling, updates, and deletion.
- Comments with pagination, likes on videos, comments, and tweets, playlists with add or remove video actions, tweets, and channel subscriptions.
- Channel profile aggregation (subscriber count, following count, subscription state) and dashboard analytics (total videos, views, subscribers, likes).
- Zero-dependency browser interface at `http://localhost:8000` with tabs for Auth, Profile, Videos, Tweets, Playlists, Dashboard, and a collapsible raw API response log.
- Centralized JSON error handler in `src/middlewares/error.middleware.js` for `ApiError`, Mongoose validation and cast errors, duplicate keys, bad JSON, and Multer limits.

## Architecture

```mermaid
flowchart LR
  Client["Browser UI / Postman"] --> Express["Express 5 App (src/app.js)"]
  Express --> Static["Static Files (public/)"]
  Express --> MW["CORS, JSON, Cookies, verifyJWT, Multer"]
  MW --> Routes["Routes (src/routes/*)"]
  Routes --> Controllers["Controllers (src/controllers/*)"]
  Controllers --> Mongo["MongoDB (videotube)"]
  Controllers --> Cloud["Cloudinary Media Storage"]
  Controllers --> Err["Error Handler (error.middleware.js)"]
```

## Requirements

- Node.js 18 or newer (required for global `fetch` in `src/seedVideos.js`).
- A MongoDB Atlas cluster or local MongoDB instance.
- A Cloudinary account (`cloud_name`, `api_key`, `api_secret`) for image and video uploads.

## Installation

```bash
git clone https://github.com/atharv-0610/backend-project.git
cd backend-project
npm install
```

Create a `.env` file by copying `.env.sample` and filling in your own credentials:

```powershell
Copy-Item .env.sample .env
```

On macOS or Linux:

```bash
cp .env.sample .env
```

## Configuration

See [.env.sample](.env.sample) for the template. Never commit `.env` to Git.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `8000` | HTTP port the Express server listens on. |
| `CORS_ORIGIN` | No | none | Allowed browser origin for cross-origin requests with credentials. |
| `MONGODB_URI` | Yes | none | MongoDB connection URI without a trailing slash or database name (`src/db/index.js` appends `/videotube`). |
| `ACCESS_TOKEN_SECRET` | Yes | none | Secret used to sign and verify JWT access tokens. |
| `ACCESS_TOKEN_EXPIRY` | Yes | none | Lifetime for access tokens (for example `1d`). |
| `REFRESH_TOKEN_SECRET` | Yes | none | Secret used to sign and verify JWT refresh tokens. |
| `REFRESH_TOKEN_EXPIRY` | Yes | none | Lifetime for refresh tokens (for example `10d`). |
| `CLOUDINARY_CLOUD_NAME` | Yes | none | Cloudinary cloud name for media uploads. |
| `CLOUDINARY_API_KEY` | Yes | none | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | Yes | none | Cloudinary API secret. |

## Usage

Start the development server with auto-reload:

```bash
npm run dev
```

Expected output when connected:

```text
MongoDB connected !! DB HOST: <your-cluster-host>
Server is running at port : 8000
```

Open `http://localhost:8000` in Chrome, Edge, or Firefox to use the built-in frontend.

### Seed sample videos

After registering at least one user, populate up to 12 short (30 seconds or less) reachable sample videos:

```bash
npm run seed <username>
```

The script checks each stream URL before inserting, skips titles that already exist, and removes older `commondatastorage.googleapis.com` sample entries.

### Quick API check

```bash
curl http://localhost:8000/api/v1/healthcheck
```

Expected response:

```json
{
  "statusCode": 200,
  "data": {},
  "message": "Service is healthy",
  "success": true
}
```

## API Reference

All routes are mounted under `/api/v1`. Protected routes accept either an `accessToken` cookie or an `Authorization: Bearer <accessToken>` header.

<details>
<summary>Expand all endpoints</summary>

### Healthcheck (`/api/v1/healthcheck`)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/` | No | Returns service health status. |

### Users (`/api/v1/users`)

| Method | Path | Auth | Body / Notes |
| --- | --- | --- | --- |
| `POST` | `/register` | No | `multipart/form-data`: `fullName`, `email`, `username`, `password`, file `avatar` (required), file `coverImage` (optional). |
| `POST` | `/login` | No | JSON: `email` or `username`, plus `password`. |
| `POST` | `/logout` | Yes | Clears stored refresh token and cookies. |
| `POST` | `/refresh-token` | No | Refresh token cookie or JSON `{ "refreshToken": "..." }`. |
| `POST` | `/change-password` | Yes | JSON: `{ "oldPassword": "...", "newPassword": "..." }`. |
| `GET` | `/current-user` | Yes | Returns the authenticated user profile. |
| `PATCH` | `/update-account` | Yes | JSON: `{ "fullName": "...", "email": "..." }`. |
| `PATCH` | `/avatar` | Yes | `multipart/form-data`: file `avatar`. |
| `PATCH` | `/cover-image` | Yes | `multipart/form-data`: file `coverImage`. |
| `GET` | `/c/:username` | Yes | Returns channel profile with subscriber counts and subscription state. |
| `GET` | `/history` | Yes | Returns watch history with populated video owners. |

### Videos (`/api/v1/videos`)

| Method | Path | Auth | Body / Notes |
| --- | --- | --- | --- |
| `GET` | `/` | Yes | Query params: `page`, `limit`, `query`, `sortBy`, `sortType`, `userId`. |
| `POST` | `/` | Yes | `multipart/form-data`: `title`, `description`, files `videoFile` and `thumbnail`. |
| `GET` | `/:videoId` | Yes | Returns a video and increments its `views` count. |
| `PATCH` | `/:videoId` | Yes | `multipart/form-data`: optional `title`, `description`, file `thumbnail`. |
| `DELETE` | `/:videoId` | Yes | Deletes a video owned by the current user. |
| `PATCH` | `/toggle/publish/:videoId` | Yes | Flips `isPublished` on a video owned by the current user. |

### Comments (`/api/v1/comments`)

| Method | Path | Auth | Body / Notes |
| --- | --- | --- | --- |
| `GET` | `/:videoId` | Yes | Paginated comments (`page`, `limit`). |
| `POST` | `/:videoId` | Yes | JSON: `{ "content": "..." }`. |
| `PATCH` | `/c/:commentId` | Yes | JSON: `{ "content": "..." }` (owner only). |
| `DELETE` | `/c/:commentId` | Yes | Deletes comment (owner only). |

### Likes (`/api/v1/likes`)

| Method | Path | Auth | Body / Notes |
| --- | --- | --- | --- |
| `POST` | `/toggle/v/:videoId` | Yes | Toggles like on a video. |
| `POST` | `/toggle/c/:commentId` | Yes | Toggles like on a comment. |
| `POST` | `/toggle/t/:tweetId` | Yes | Toggles like on a tweet. |
| `GET` | `/videos` | Yes | Returns videos liked by the current user. |

### Tweets (`/api/v1/tweets`)

| Method | Path | Auth | Body / Notes |
| --- | --- | --- | --- |
| `POST` | `/` | Yes | JSON: `{ "content": "..." }`. |
| `GET` | `/user/:userId` | Yes | Returns tweets by `userId`. |
| `PATCH` | `/:tweetId` | Yes | JSON: `{ "content": "..." }` (owner only). |
| `DELETE` | `/:tweetId` | Yes | Deletes tweet (owner only). |

### Playlists (`/api/v1/playlist`)

| Method | Path | Auth | Body / Notes |
| --- | --- | --- | --- |
| `POST` | `/` | Yes | JSON: `{ "name": "...", "description": "..." }`. |
| `GET` | `/user/:userId` | Yes | Returns playlists owned by `userId`. |
| `GET` | `/:playlistId` | Yes | Returns a playlist with populated owner and videos. |
| `PATCH` | `/:playlistId` | Yes | JSON: `{ "name": "...", "description": "..." }` (owner only). |
| `DELETE` | `/:playlistId` | Yes | Deletes playlist (owner only). |
| `POST` | `/:playlistId/video/:videoId` | Yes | Adds a video to a playlist (owner only). |
| `DELETE` | `/:playlistId/video/:videoId` | Yes | Removes a video from a playlist (owner only). |

### Subscriptions (`/api/v1/subscriptions`)

| Method | Path | Auth | Body / Notes |
| --- | --- | --- | --- |
| `GET` | `/c/:channelId` | Yes | Lists subscribers of `channelId`. |
| `POST` | `/c/:channelId` | Yes | Toggles subscription for the current user. |
| `GET` | `/u/:subscriberId` | Yes | Lists channels followed by `subscriberId`. |

### Dashboard (`/api/v1/dashboard`)

| Method | Path | Auth | Body / Notes |
| --- | --- | --- | --- |
| `GET` | `/stats` | Yes | Returns `totalVideos`, `totalViews`, `totalSubscribers`, and `totalLikes`. |
| `GET` | `/videos` | Yes | Lists all videos uploaded by the current user, including unpublished drafts. |

</details>

## Project Structure

```text
.
├── docs/
│   ├── QUICK_EXPLAIN.md     # 1 to 2 line viva/interview notes for every function
│   └── STUDY_NOTES.md       # Playlist-aligned study guide and revision notes
├── public/
│   ├── index.html           # Browser frontend markup
│   ├── styles.css           # Dark studio UI styles
│   ├── app.js               # Frontend API client and DOM rendering
│   ├── thumbnails/          # Local SVG fallback thumbnails
│   └── temp/                # Temporary Multer upload directory (.gitkeep only)
├── src/
│   ├── controllers/         # Request handlers for all 9 resource groups
│   ├── db/index.js          # MongoDB connection setup
│   ├── middlewares/         # auth, error, and multer middlewares
│   ├── models/              # Mongoose schemas and models
│   ├── routes/              # Express routers mounted under /api/v1
│   ├── utils/               # ApiError, ApiResponse, asyncHandler, cloudinary
│   ├── app.js               # Express app, middleware stack, static serving
│   ├── constants.js         # Database name constant (videotube)
│   ├── index.js             # Entry point (loads dotenv, connects DB, starts server)
│   └── seedVideos.js        # CLI script to seed sample videos
├── .env.sample              # Environment variable template
├── .gitignore               # Ignores node_modules, .env files, and temp uploads
└── package.json             # Dependencies and npm scripts
```

## Study Notes and Learning Material

Structured learning notes aligned with the [Chai aur Javascript Backend playlist](https://youtube.com/playlist?list=PLu71SKxNbfoBGh_8p_NS-ZAh6v7HhYqHW&si=Z_NBvgNktHrshXng) and mapped directly to files in this repo are in [docs/STUDY_NOTES.md](docs/STUDY_NOTES.md).

For short 1 to 2 line interview and viva notes listing every function and where it is used, see [docs/QUICK_EXPLAIN.md](docs/QUICK_EXPLAIN.md).

Topics covered in the study notes:

- Node.js setup, ES modules, HTTP methods, headers, and status codes.
- MongoDB connection flow and Mongoose data modeling with an entity relationship diagram.
- `ApiError`, `ApiResponse`, `asyncHandler`, centralized error middleware, Multer, and Cloudinary uploads.
- Password hashing with `bcrypt`, JWT access and refresh tokens, and the `verifyJWT` middleware.
- MongoDB aggregation pipelines (`$match`, `$lookup`, `$addFields`, `$project`, `$unwind`, `aggregatePaginate`).
- Postman debugging checklist and common mistakes encountered while building this project.

## Reference Links

- [Video playlist (Chai aur Backend)](https://youtube.com/playlist?list=PLu71SKxNbfoBGh_8p_NS-ZAh6v7HhYqHW&si=Z_NBvgNktHrshXng)
- [Data model diagram (Eraser)](https://app.eraser.io/workspace/YtPqZ1VogxGy1jzIDkzj?origin=share)

## Known Limitations

- There are no automated unit or integration tests yet.
- Auth cookies are set with `secure: true` in `src/controllers/user.controller.js`. Over plain `http://localhost`, clients such as Postman or the browser UI should send `Authorization: Bearer <accessToken>` (the built-in frontend already does this).
- Deleting a user's avatar, cover image, or video does not yet delete the old asset from Cloudinary.
- `src/seedVideos.js` streams sample videos from external CDNs (Cloudinary demo cloud, W3C, and test-videos.co.uk) rather than storing video binaries locally.
- The `package.json` manifest specifies `ISC`, and there is no `LICENSE` file in the repository root yet.

## License

`package.json` declares the `ISC` license. No separate `LICENSE` file is included in this repository yet.
