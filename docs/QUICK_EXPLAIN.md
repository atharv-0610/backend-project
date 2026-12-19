# Quick Project Explanation (1 to 2 Line Notes)

Short, plain-English notes so you can explain every file and function in an interview or viva.

## 30-Second Overview

This is a YouTube-style backend API built with Node.js, Express, MongoDB, JWT, and Cloudinary, with a simple browser UI in `public/`.
Users can sign up, upload images and videos, like, comment, tweet, subscribe, create playlists, and view channel stats.

## Request Flow (How It Works)

1. A client (browser UI or Postman) sends an HTTP request to `/api/v1/...`.
2. Express runs middlewares (`cors`, `express.json`, `cookieParser`, `verifyJWT`, `upload`).
3. The matching router sends the request to a controller function.
4. The controller reads/writes MongoDB (and Cloudinary for files) and returns `ApiResponse` JSON.
5. Any error goes through `asyncHandler` to `errorHandler`, which returns clean JSON.

## Core Files

| File | Function / Export | 1 to 2 Line Explanation |
| --- | --- | --- |
| `src/index.js` | entry point | Loads `.env`, calls `connectDB()`, and starts the server on `PORT` (default `8000`) only after MongoDB connects. |
| `src/db/index.js` | `connectDB()` | Connects Mongoose to `MONGODB_URI/videotube` and stops the app if the connection fails. |
| `src/constants.js` | `DB_NAME` | Stores the MongoDB database name (`"videotube"`) in one place. |
| `src/app.js` | `app` | Configures Express middlewares, serves `public/`, mounts all 9 API routers, and attaches the 404 and error handlers. |
| `src/seedVideos.js` | `seedVideos()` | Checks reachable short (30s or less) sample video URLs and inserts them into MongoDB so the Videos tab is not empty. |

## Utilities (`src/utils/`)

| File | Function / Class | 1 to 2 Line Explanation |
| --- | --- | --- |
| `ApiError.js` | `ApiError` | Creates a standard error object with `statusCode`, `message`, `errors`, and `success: false`. |
| `ApiResponse.js` | `ApiResponse` | Wraps every successful API reply in one format: `statusCode`, `data`, `message`, `success`. |
| `asyncHandler.js` | `asyncHandler()` | Wraps async controllers so any error is automatically passed to `errorHandler` instead of crashing the app. |
| `cloudinary.js` | `uploadOnCloudinary()` | Uploads a temp file from `public/temp/` to Cloudinary, then deletes the local temp file. |
| `helpers.js` | `assertValidId()`, `getMissingFields()`, `getPaginationOptions()`, `getCookieOptions()`, `cleanupTempFiles()` | Shared dynamic helper functions reused across controllers so validation, pagination, cookies, and temp file cleanup are written only once. |

## Middlewares (`src/middlewares/`)

| File | Function | Where Used | 1 to 2 Line Explanation |
| --- | --- | --- | --- |
| `multer.middleware.js` | `upload` | `user.routes.js`, `video.routes.js` | Saves uploaded image/video files temporarily in `public/temp/` and attaches paths to `req.file` or `req.files`. |
| `auth.middleware.js` | `verifyJWT` | Protected routes across all routers | Reads the JWT from cookies or `Authorization: Bearer <token>`, finds the user in MongoDB, and attaches `req.user`. |
| `error.middleware.js` | `errorHandler` | End of `src/app.js` | Catches all errors (including Mongoose and Multer errors) and returns clean JSON with the right status code. |

## Database Models (`src/models/`)

| Model | File | Special Methods / Plugins | 1 to 2 Line Explanation |
| --- | --- | --- | --- |
| `User` | `user.model.js` | `pre("save")`, `isPasswordCorrect()`, `generateAccessToken()`, `generateRefreshToken()` | Stores account info, hashes passwords with `bcrypt` on save, checks passwords on login, and creates JWT tokens. |
| `Video` | `video.model.js` | `mongooseAggregatePaginate` | Stores video URL, thumbnail URL, title, description, duration, views, `isPublished`, and `owner`. |
| `Comment` | `comment.model.js` | `mongooseAggregatePaginate` | Stores comment text linked to a `video` and `owner`, with pagination support. |
| `Like` | `like.model.js` | none | Tracks which user (`likedBy`) liked a `video`, `comment`, or `tweet`. |
| `Playlist` | `playlist.model.js` | none | Stores a playlist's `name`, `description`, `owner`, and array of video IDs. |
| `Subscription` | `subscription.model.js` | none | Stores each follow as `{ subscriber, channel }` so subscriber counts stay fast and separate from `User`. |
| `Tweet` | `tweet.model.js` | none | Stores short text posts linked to an `owner`. |

## Controllers and Functions (`src/controllers/`)

### Users (`user.controller.js` -> `/api/v1/users`)

- `registerUser()`: Validates fields, checks duplicates, uploads `avatar` (and optional `coverImage`) to Cloudinary, and creates the user.
- `loginUser()`: Finds user by email or username, checks password with `isPasswordCorrect()`, saves refresh token, and returns both JWTs.
- `logoutUser()`: Removes `refreshToken` from the user document and clears auth cookies.
- `refreshAccessToken()`: Verifies the refresh token against MongoDB and issues a new access and refresh token pair.
- `changeCurrentPassword()`: Checks `oldPassword`, sets `newPassword`, and saves (the `pre("save")` hook hashes it).
- `getCurrentUser()`: Returns `req.user` attached by `verifyJWT`.
- `updateAccountDetails()`: Updates `fullName` and `email` for the logged-in user.
- `updateUserAvatar()` / `updateUserCoverImage()`: Uploads the new image via Multer + Cloudinary and saves the URL on the user.
- `getUserChannelProfile()`: Uses MongoDB aggregation (`$match`, `$lookup`, `$addFields`, `$project`) to return subscriber count, following count, and `isSubscribed`.
- `getWatchHistory()`: Uses `$lookup` to return videos from `user.watchHistory` along with each video's owner info.

### Videos (`video.controller.js` -> `/api/v1/videos`)

- `getAllVideos()`: Returns published videos with search (`query`), filtering (`userId`), sorting (`sortBy`, `sortType`), and pagination (`page`, `limit`).
- `publishAVideo()`: Uploads `videoFile` and `thumbnail` to Cloudinary and creates a new video document.
- `getVideoById()`: Fetches a single video by ID, populates `owner`, and increments `views` by 1.
- `updateVideo()`: Updates title, description, or thumbnail (only if the logged-in user owns the video).
- `deleteVideo()`: Deletes a video owned by the logged-in user.
- `togglePublishStatus()`: Flips `isPublished` between `true` and `false` (owner only).

### Comments (`comment.controller.js` -> `/api/v1/comments`)

- `getVideoComments()`: Uses aggregation + `Comment.aggregatePaginate()` to return paginated comments with owner info.
- `addComment()`: Creates a new comment on a video.
- `updateComment()` / `deleteComment()`: Edits or deletes a comment only if the logged-in user owns it.

### Likes (`like.controller.js` -> `/api/v1/likes`)

- `createLikeToggler()`: One dynamic factory function that creates `toggleVideoLike()`, `toggleCommentLike()`, and `toggleTweetLike()` instead of repeating the same code 3 times.
- `toggleVideoLike()` / `toggleCommentLike()` / `toggleTweetLike()`: Adds a like if missing, or removes it if it already exists.
- `getLikedVideos()`: Uses aggregation (`$lookup`, `$unwind`, `$replaceRoot`) to return all videos liked by the current user.

### Tweets (`tweet.controller.js` -> `/api/v1/tweets`)

- `createTweet()` / `getUserTweets()`: Creates a tweet or lists all tweets for a given user ID.
- `updateTweet()` / `deleteTweet()`: Updates or deletes a tweet only if the logged-in user owns it.

### Playlists (`playlist.controller.js` -> `/api/v1/playlist`)

- `createPlaylist()` / `getUserPlaylists()` / `getPlaylistById()`: Creates a playlist, lists a user's playlists, or fetches one playlist with populated videos.
- `updatePlaylist()` / `deletePlaylist()`: Edits or deletes a playlist (owner only).
- `addVideoToPlaylist()` / `removeVideoFromPlaylist()`: Adds (`$addToSet`, avoids duplicates) or removes (`$pull`) a video ID from a playlist.

### Subscriptions (`subscription.controller.js` -> `/api/v1/subscriptions`)

- `toggleSubscription()`: Subscribes or unsubscribes the current user from a channel (blocks subscribing to yourself).
- `getUserChannelSubscribers()`: Lists users following a channel.
- `getSubscribedChannels()`: Lists channels a user is following.

### Dashboard & Healthcheck (`dashboard.controller.js`, `healthcheck.controller.js`)

- `getChannelStats()`: Uses MongoDB aggregation to return `totalVideos`, `totalViews`, `totalSubscribers`, and `totalLikes`.
- `getChannelVideos()`: Returns all videos uploaded by the current user, including unpublished drafts.
- `healthcheck()`: Returns HTTP `200` with `"Service is healthy"` to verify the server is alive.

## Frontend (`public/app.js`)

- `api()`: Sends every request to `/api/v1/*` with `Authorization: Bearer <token>` and logs the response in the API Response Log drawer.
- `el()` / `safeUrl()`: Builds HTML safely with `textContent` (prevents XSS) and only allows `http:` or `https:` URLs.
- `loadVideos()` / `openVideoDetail()`: Loads the YouTube-style feed, opens the video player with WebM/MP4 fallback, and loads comments.
- `loadDashboard()` / `loadTweets()` / `loadPlaylists()`: Connects the remaining tabs to their backend routes.

## Quick Answer for "What Is Hardest / Most Important Here?"

- **Auth:** `bcrypt` hashes passwords, `accessToken` authenticates requests (short life), and `refreshToken` gets a new `accessToken` (stored in DB).
- **Uploads:** Files go client -> Multer (`public/temp/`) -> Cloudinary -> URL saved in MongoDB -> temp file deleted.
- **Aggregation:** `$lookup` joins collections (like SQL `JOIN`), used in channel profiles, comments, liked videos, and dashboard stats.
