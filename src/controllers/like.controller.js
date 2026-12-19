import mongoose from "mongoose"
import {Like} from "../models/like.model.js"
import {ApiResponse} from "../utils/ApiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"
import {assertValidId} from "../utils/helpers.js"

// One dynamic factory function replaces 3 copy-pasted like toggle handlers
const createLikeToggler = (fieldName, paramName, label) =>
    asyncHandler(async (req, res) => {
        const targetId = req.params[paramName]
        assertValidId(targetId, fieldName)

        const filter = {
            [fieldName]: targetId,
            likedBy: req.user._id
        }

        const existingLike = await Like.findOne(filter)
        if (existingLike) {
            await existingLike.deleteOne()
            return res
                .status(200)
                .json(new ApiResponse(200, { isLiked: false }, `${label} unliked`))
        }

        await Like.create(filter)
        return res
            .status(200)
            .json(new ApiResponse(200, { isLiked: true }, `${label} liked`))
    })

const toggleVideoLike = createLikeToggler("video", "videoId", "Video")
const toggleCommentLike = createLikeToggler("comment", "commentId", "Comment")
const toggleTweetLike = createLikeToggler("tweet", "tweetId", "Tweet")

const getLikedVideos = asyncHandler(async (req, res) => {
    const likedVideos = await Like.aggregate([
        { $match: { likedBy: new mongoose.Types.ObjectId(req.user._id) } },
        { $match: { video: { $exists: true, $ne: null } } },
        {
            $lookup: {
                from: "videos",
                localField: "video",
                foreignField: "_id",
                as: "video"
            }
        },
        { $unwind: "$video" },
        { $replaceRoot: { newRoot: "$video" } }
    ])

    return res
        .status(200)
        .json(new ApiResponse(200, likedVideos, "Liked videos fetched successfully"))
})

export {
    toggleCommentLike,
    toggleTweetLike,
    toggleVideoLike,
    getLikedVideos
}