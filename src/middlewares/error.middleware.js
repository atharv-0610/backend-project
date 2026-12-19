import { ApiError } from "../utils/ApiError.js"

const errorHandler = (err, req, res, next) => {
    let error = err

    if (err.name === "CastError") {
        error = new ApiError(400, "Invalid resource id")
    } else if (err.name === "ValidationError") {
        error = new ApiError(400, err.message)
    } else if (err.code === 11000) {
        error = new ApiError(409, "Duplicate value")
    } else if (err.type === "entity.parse.failed") {
        error = new ApiError(400, "Invalid JSON body")
    } else if (err.code === "LIMIT_UNEXPECTED_FILE" || err.code === "LIMIT_FILE_COUNT") {
        error = new ApiError(400, "Unexpected file upload")
    }

    if (!(error instanceof ApiError)) {
        const statusCode = error.statusCode || error.status || 500
        const message = error.message || "Something went wrong"
        error = new ApiError(statusCode, message, error.errors || [], err.stack)
    }

    return res.status(error.statusCode).json({
        success: false,
        statusCode: error.statusCode,
        message: error.message,
        errors: error.errors
    })
}

export { errorHandler }
