import {Video} from "../models/video.model.js"
import {ApiError} from "../utils/ApiError.js"
import {ApiResponse} from "../utils/ApiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"
import {uploadOnCloudinary} from "../utils/cloudinary.js"
import {assertValidId, cleanupTempFiles, getMissingFields, getPaginationOptions} from "../utils/helpers.js"


const getAllVideos = asyncHandler(async (req, res) => {
    const { query, sortBy, sortType, userId } = req.query
    const filter = { isPublished: true }

    if (query?.trim()) {
        filter.$or = [
            { title: { $regex: query.trim(), $options: "i" } },
            { description: { $regex: query.trim(), $options: "i" } }
        ]
    }
    if (userId) {
        assertValidId(userId, "user")
        filter.owner = userId
    }

    const { page, limit, skip } = getPaginationOptions(req.query)
    const allowedSortFields = ["createdAt", "views", "title", "duration"]
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : "createdAt"
    const sortDirection = sortType === "asc" ? 1 : -1

    const [videos, totalVideos] = await Promise.all([
        Video.find(filter)
            .populate("owner", "fullName username avatar")
            .sort({ [sortField]: sortDirection })
            .skip(skip)
            .limit(limit),
        Video.countDocuments(filter)
    ])

    return res.status(200).json(new ApiResponse(200, {
        videos,
        pagination: {
            page,
            limit,
            totalVideos,
            totalPages: Math.ceil(totalVideos / limit)
        }
    }, "Videos fetched successfully"))
})

const publishAVideo = asyncHandler(async (req, res) => {
    const { title, description } = req.body || {}
    const videoLocalPath = req.files?.videoFile?.[0]?.path
    const thumbnailLocalPath = req.files?.thumbnail?.[0]?.path

    const missingFields = getMissingFields(req.body, ["title", "description"])
    if (missingFields.length) {
        cleanupTempFiles(videoLocalPath, thumbnailLocalPath)
        throw new ApiError(400, `Missing required fields: ${missingFields.join(", ")}`)
    }
    if (!videoLocalPath || !thumbnailLocalPath) {
        cleanupTempFiles(videoLocalPath, thumbnailLocalPath)
        throw new ApiError(400, "Video file and thumbnail are required")
    }

    const videoFile = await uploadOnCloudinary(videoLocalPath)
    const thumbnail = await uploadOnCloudinary(thumbnailLocalPath)

    if (!videoFile?.url || !thumbnail?.url) {
        throw new ApiError(400, "Error while uploading video or thumbnail")
    }

    const video = await Video.create({
        videoFile: videoFile.url,
        thumbnail: thumbnail.url,
        title: title.trim(),
        description: description.trim(),
        duration: videoFile.duration || 0,
        owner: req.user._id
    })

    return res
        .status(201)
        .json(new ApiResponse(201, video, "Video published successfully"))
})

const getVideoById = asyncHandler(async (req, res) => {
    const { videoId } = req.params
    assertValidId(videoId, "video")

    const video = await Video.findByIdAndUpdate(
        videoId,
        { $inc: { views: 1 } },
        { new: true }
    ).populate("owner", "fullName username avatar")

    if (!video) {
        throw new ApiError(404, "Video not found")
    }

    return res
        .status(200)
        .json(new ApiResponse(200, video, "Video fetched successfully"))
})

const updateVideo = asyncHandler(async (req, res) => {
    const { videoId } = req.params
    const { title, description } = req.body || {}
    const thumbnailLocalPath = req.file?.path

    assertValidId(videoId, "video")
    if (!title?.trim() && !description?.trim() && !thumbnailLocalPath) {
        throw new ApiError(400, "Provide title, description, or thumbnail")
    }

    const updates = {}
    if (title?.trim()) updates.title = title.trim()
    if (description?.trim()) updates.description = description.trim()
    if (thumbnailLocalPath) {
        const thumbnail = await uploadOnCloudinary(thumbnailLocalPath)
        if (!thumbnail?.url) {
            throw new ApiError(400, "Error while uploading thumbnail")
        }
        updates.thumbnail = thumbnail.url
    }

    const video = await Video.findOneAndUpdate(
        { _id: videoId, owner: req.user._id },
        { $set: updates },
        { new: true, runValidators: true }
    )

    if (!video) {
        throw new ApiError(404, "Video not found")
    }

    return res
        .status(200)
        .json(new ApiResponse(200, video, "Video updated successfully"))
})

const deleteVideo = asyncHandler(async (req, res) => {
    const { videoId } = req.params
    assertValidId(videoId, "video")

    const video = await Video.findOneAndDelete({
        _id: videoId,
        owner: req.user._id
    })

    if (!video) {
        throw new ApiError(404, "Video not found")
    }

    return res
        .status(200)
        .json(new ApiResponse(200, {}, "Video deleted successfully"))
})

const togglePublishStatus = asyncHandler(async (req, res) => {
    const { videoId } = req.params
    assertValidId(videoId, "video")

    const video = await Video.findOne({
        _id: videoId,
        owner: req.user._id
    })

    if (!video) {
        throw new ApiError(404, "Video not found")
    }

    video.isPublished = !video.isPublished
    await video.save()

    return res
        .status(200)
        .json(new ApiResponse(200, video, "Publish status updated successfully"))
})

export {
    getAllVideos,
    publishAVideo,
    getVideoById,
    updateVideo,
    deleteVideo,
    togglePublishStatus
}