import fs from "fs"
import { isValidObjectId } from "mongoose"
import { ApiError } from "./ApiError.js"

// Check any MongoDB ObjectId dynamically (replaces repeated if (!isValidObjectId(...)) blocks)
const assertValidId = (id, label = "resource") => {
    if (!isValidObjectId(id)) {
        throw new ApiError(400, `Invalid ${label} id`)
    }
}

// Check any list of required text fields dynamically
const getMissingFields = (source = {}, requiredKeys = []) => {
    return requiredKeys.filter((key) => {
        const value = source[key]
        return typeof value !== "string" || !value.trim()
    })
}

// Parse page & limit from req.query safely with defaults and a max limit
const getPaginationOptions = (query = {}, { defaultPage = 1, defaultLimit = 10, maxLimit = 100 } = {}) => {
    const page = Math.max(Number(query.page) || defaultPage, 1)
    const rawLimit = Math.max(Number(query.limit) || defaultLimit, 1)
    const limit = Math.min(rawLimit, maxLimit)
    return {
        page,
        limit,
        skip: (page - 1) * limit
    }
}

// Dynamic cookie options (secure is true in production HTTPS, false on local HTTP)
const getCookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax"
})

// Delete temporary uploaded files safely if they exist on disk
const cleanupTempFiles = (...paths) => {
    for (const filePath of paths) {
        if (filePath && fs.existsSync(filePath)) {
            fs.unlinkSync(filePath)
        }
    }
}

export {
    assertValidId,
    getMissingFields,
    getPaginationOptions,
    getCookieOptions,
    cleanupTempFiles
}
