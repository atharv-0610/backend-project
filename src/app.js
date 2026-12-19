import express from "express"
import cors from "cors"
import cookieParser from "cookie-parser"
import path from "path"
import { fileURLToPath } from "url"
import { errorHandler } from "./middlewares/error.middleware.js"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const publicDir = path.resolve(__dirname, "../public")

const app = express()
const apiBase = process.env.API_BASE || "/api/v1"
const bodyLimit = process.env.BODY_LIMIT || "16kb"
const allowedOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean)
    : []

app.use(cors({
    origin: allowedOrigins.length ? allowedOrigins : true,
    credentials: true
}))

app.use(express.json({ limit: bodyLimit }))
app.use(express.urlencoded({ extended: true, limit: bodyLimit }))
app.use(express.static(publicDir))
app.use(cookieParser())

// routes import
import userRouter from "./routes/user.routes.js"
import healthcheckRouter from "./routes/healthcheck.routes.js"
import tweetRouter from "./routes/tweet.routes.js"
import subscriptionRouter from "./routes/subscription.routes.js"
import videoRouter from "./routes/video.routes.js"
import commentRouter from "./routes/comment.routes.js"
import likeRouter from "./routes/like.routes.js"
import playlistRouter from "./routes/playlist.routes.js"
import dashboardRouter from "./routes/dashboard.routes.js"

// Dynamic route registration from one config list
const apiRoutes = [
    ["/healthcheck", healthcheckRouter],
    ["/users", userRouter],
    ["/tweets", tweetRouter],
    ["/subscriptions", subscriptionRouter],
    ["/videos", videoRouter],
    ["/comments", commentRouter],
    ["/likes", likeRouter],
    ["/playlist", playlistRouter],
    ["/dashboard", dashboardRouter]
]

for (const [routePath, router] of apiRoutes) {
    app.use(`${apiBase}${routePath}`, router)
}

app.use((req, res) => {
    res.status(404).json({
        success: false,
        statusCode: 404,
        message: `Route ${req.originalUrl} not found`
    })
})

app.use(errorHandler)

export { app }