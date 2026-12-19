# Chai aur Backend Study Notes

Revision notes mapped to the [Chai aur Javascript Backend playlist](https://youtube.com/playlist?list=PLu71SKxNbfoBGh_8p_NS-ZAh6v7HhYqHW&si=Z_NBvgNktHrshXng) and tied directly to the files in this repository.

## 1. Foundations, Setup, and HTTP

### ES Modules and Startup Flow

`package.json` sets `"type": "module"`, so the project uses `import` and `export` instead of `require()`.

Startup order in `src/index.js`:

1. `import "dotenv/config"` runs first so `process.env` is populated before any other module reads environment variables.
2. `connectDB()` connects to MongoDB using `MONGODB_URI` and `DB_NAME` (`"videotube"` in `src/constants.js`).
3. Only after MongoDB connects does `app.listen(process.env.PORT || 8000)` start accepting HTTP requests.

### Middleware Pipeline (`src/app.js`)

Express runs middleware in the order you register it with `app.use(...)`:

1. `cors({ origin: process.env.CORS_ORIGIN, credentials: true })` controls which browser origins can call the API.
2. `express.json({ limit: "16kb" })` parses JSON request bodies when `Content-Type` is `application/json`.
3. `express.urlencoded({ extended: true, limit: "16kb" })` parses URL-encoded form bodies.
4. `express.static(publicDir)` serves `public/index.html`, CSS, JS, and thumbnails directly from `/`.
5. `cookieParser()` populates `req.cookies`.
6. Routers mounted under `/api/v1/*` handle API traffic.
7. A 404 handler catches unknown routes.
8. `errorHandler` (`src/middlewares/error.middleware.js`) must be registered last to catch thrown or forwarded errors.

### HTTP Basics Cheat Sheet

| Concept | Meaning in this project |
| --- | --- |
| `GET` | Read data (feed, current user, watch history, comments, stats). |
| `POST` | Create data or trigger an action (register, login, publish video, toggle like). |
| `PATCH` | Partially update an existing record (account details, avatar, video metadata, publish toggle). |
| `DELETE` | Remove a record (video, comment, tweet, playlist). |
| `200` / `201` | Success (`201` is used when creating a new resource such as a user, video, comment, tweet, or playlist). |
| `400` | Client sent invalid or missing data. |
| `401` | Missing, expired, or invalid credentials or JWT token. |
| `404` | Resource or route does not exist. |
| `409` | Conflict, such as registering a duplicate username or email. |
| `500` | Unexpected server error. |

## 2. Database Connection and Data Modeling

`src/db/index.js` connects via Mongoose:

```js
await mongoose.connect(`${process.env.MONGODB_URI}/${DB_NAME}`)
```

Do not put a trailing `/` or database name inside `MONGODB_URI`, or the final URI will contain a double slash or wrong database name.

### Entity Relationship Diagram

```mermaid
erDiagram
  USER ||--o{ VIDEO : owns
  USER ||--o{ COMMENT : writes
  USER ||--o{ TWEET : posts
  USER ||--o{ PLAYLIST : creates
  USER ||--o{ LIKE : gives
  USER ||--o{ SUBSCRIPTION : subscribes
  VIDEO ||--o{ COMMENT : has
  VIDEO ||--o{ LIKE : receives
  COMMENT ||--o{ LIKE : receives
  TWEET ||--o{ LIKE : receives
  PLAYLIST }o--o{ VIDEO : contains
```

### Models in `src/models/`

| Model | File | Key fields |
| --- | --- | --- |
| `User` | `src/models/user.model.js` | `username`, `email`, `fullName`, `avatar`, `coverImage`, `watchHistory[]`, `password`, `refreshToken` |
| `Video` | `src/models/video.model.js` | `videoFile`, `thumbnail`, `title`, `description`, `duration`, `views`, `isPublished`, `owner` |
| `Comment` | `src/models/comment.model.js` | `content`, `video`, `owner` (uses `mongoose-aggregate-paginate-v2`) |
| `Like` | `src/models/like.model.js` | `video`, `comment`, `tweet`, `likedBy` |
| `Playlist` | `src/models/playlist.model.js` | `name`, `description`, `videos[]`, `owner` |
| `Subscription` | `src/models/subscription.model.js` | `subscriber` (the viewer), `channel` (the creator) |
| `Tweet` | `src/models/tweet.model.js` | `content`, `owner` |

### Why Subscription Uses a Separate Collection

Storing subscribers as an array inside `User` would grow without bound on large channels. Storing each follow as its own document (`{ subscriber, channel }`) keeps documents small and lets MongoDB count or join subscribers efficiently with `$lookup`.

## 3. Utilities, Error Handling, and File Uploads

### Standard Helpers (`src/utils/`)

- `ApiError`: extends `Error` with `statusCode`, `message`, `errors`, and `success: false`.
- `ApiResponse`: wraps successful responses with `statusCode`, `data`, `message`, and `success: statusCode < 400`.
- `asyncHandler`: wraps async route handlers in `Promise.resolve(...).catch((err) => next(err))` so rejected promises automatically reach `errorHandler` instead of hanging or crashing the process.

### File Upload Flow (Multer + Cloudinary)

1. A client sends `multipart/form-data` (for example `avatar` on `/api/v1/users/register`, or `videoFile` and `thumbnail` on `/api/v1/videos`).
2. `src/middlewares/multer.middleware.js` writes the incoming file to `public/temp/` and attaches paths to `req.file` or `req.files`.
3. `uploadOnCloudinary(localFilePath)` in `src/utils/cloudinary.js` configures Cloudinary from `process.env`, uploads the file with `resource_type: "auto"`, and deletes the temporary local file afterward.
4. The controller saves the returned Cloudinary URL in MongoDB.

## 4. Authentication and Tokens

### Password Hashing (`src/models/user.model.js`)

The Mongoose `pre("save")` hook runs before saving a user:

```js
userSchema.pre("save", async function () {
    if (!this.isModified("password")) return;
    this.password = await bcrypt.hash(this.password, 10)
})
```

The `isModified("password")` guard is required. Without it, updating `refreshToken` or another field would re-hash an already hashed password and lock the user out.

In Mongoose 9, async `pre("save")` hooks return directly instead of calling `next()`.

### Access Token vs Refresh Token

| Token | Lifetime | Where it lives | Purpose |
| --- | --- | --- | --- |
| Access token | Short (for example `1d`) | Client header/cookie | Proves identity on every protected API call. |
| Refresh token | Longer (for example `10d`) | Client + database (`user.refreshToken`) | Issues a new access token when the old one expires. |

### Request Auth Flow (`verifyJWT`)

```mermaid
sequenceDiagram
  participant C as Client
  participant M as verifyJWT
  participant DB as MongoDB
  participant H as Controller
  C->>M: Request with Cookie or Bearer token
  M->>M: jwt.verify(token, ACCESS_TOKEN_SECRET)
  M->>DB: User.findById(decoded._id).select("-password -refreshToken")
  DB-->>M: User document
  M->>H: Attach req.user and call next()
  H-->>C: JSON ApiResponse
```

## 5. Controllers and MongoDB Aggregation Pipelines

Simple reads use `find()`, `findById()`, or `findOneAndUpdate()`. Complex reads that join multiple collections use aggregation pipelines.

| Stage | What it does | Example in this repo |
| --- | --- | --- |
| `$match` | Filters documents (like SQL `WHERE`). | Matching a username in `getUserChannelProfile` (`src/controllers/user.controller.js`). |
| `$lookup` | Joins documents from another collection (like SQL `LEFT JOIN`). | Joining `subscriptions` onto `users` for subscriber counts (`user.controller.js`). |
| `$addFields` | Adds computed fields without removing existing ones. | Adding `subscribersCount`, `channelsSubscribedToCount`, and `isSubscribed` (`user.controller.js`). |
| `$unwind` | Flattens a single-item array field into an object. | Flattening `owner` in `getVideoComments` (`comment.controller.js`) and `video` in `getChannelStats` (`dashboard.controller.js`). |
| `$group` | Aggregates numbers across documents. | Summing `totalVideos` and `totalViews` in `getChannelStats` (`dashboard.controller.js`). |
| `$project` | Keeps only listed fields (like SQL `SELECT`). | Returning public owner info (`fullName`, `username`, `avatar`). |
| `$replaceRoot` | Promotes a nested object to the top level. | Returning liked video objects directly in `getLikedVideos` (`like.controller.js`). |

Notice that MongoDB collection names inside `from` are lowercase and plural (for example `"subscriptions"`, `"videos"`, `"users"`), even though the Mongoose model names are singular and capitalized (`"Subscription"`, `"Video"`, `"User"`).

### Pagination

`src/controllers/comment.controller.js` uses `Comment.aggregatePaginate(aggregate, options)` from `mongoose-aggregate-paginate-v2` to return `{ docs, totalDocs, page, limit, totalPages }`.

`src/controllers/video.controller.js` uses `skip()` and `limit()` with `Promise.all([Video.find(...), Video.countDocuments(...)])` for `GET /api/v1/videos`.

## 6. Testing, Frontend Integration, and Common Mistakes

### Express 5 Gotcha

In Express 5, `req.body` is `undefined` when no body parser matches the request `Content-Type`. Always guard destructuring with `req.body || {}` (done in `user.controller.js`).

### Postman Debugging Checklist

1. **Routes with file uploads** (`/register`, `/avatar`, `/cover-image`, `POST /videos`, `PATCH /videos/:videoId`): use `Body -> form-data`, switch file keys from `Text` to `File`, and verify every row is checked.
2. **JSON routes** (`/login`, `/change-password`, `/update-account`, comments, tweets, playlists): use `Body -> raw -> JSON` so Postman sends `Content-Type: application/json`. If left as `Text`, Express sends `text/plain` and `req.body` stays empty.
3. **Field names are case-sensitive:** use `fullName` (capital `N`), `coverImage` (capital `I`), `videoFile` (capital `F`).
4. **Cookies on localhost HTTP:** `loginUser` sets `secure: true` on cookies. When testing on `http://localhost:8000`, pass `Authorization: Bearer <accessToken>` in Postman.
5. **Stale server process:** if a code change does not appear in responses, check for an older Node process still holding port `8000`, stop it, and restart `npm run dev`.
6. **VS Code Simple Browser video playback:** VS Code's built-in preview may not decode H.264 `.mp4` streams. Open `http://localhost:8000` in Chrome, Edge, or Firefox, or use WebM streams.

### Git Safety Checklist (Public Repos)

1. Run `git add` and `git commit` only from inside the project directory (`proect2`), never from a parent folder.
2. Keep `.env`, `.env.*` (except `.env.sample`), `node_modules/`, and `public/temp/*` inside `.gitignore`.
3. Never paste real MongoDB URIs, Cloudinary secrets, or production JWT tokens into public repos or shared logs.
4. Inspect `git status` before every commit.

## Revision Checklist

- [ ] Explain why `import "dotenv/config"` runs before importing `app.js`.
- [ ] Trace a `POST /api/v1/users/register` request from Postman through Multer, Cloudinary, Mongoose `pre("save")`, and `ApiResponse`.
- [ ] Explain the difference between `accessToken` and `refreshToken`.
- [ ] Read `getUserChannelProfile` in `src/controllers/user.controller.js` and explain each aggregation stage.
- [ ] Call `GET /api/v1/videos` with `query`, `sortBy`, and `sortType` parameters.
- [ ] Create a playlist, add a video ID to it, post a comment, and inspect the response in the browser API Response Log drawer.
