import "dotenv/config"
import crypto from "crypto"
import mongoose from "mongoose"
import { DB_NAME } from "./constants.js"
import { User } from "./models/user.model.js"
import { Video } from "./models/video.model.js"

// Sample creator channels so seeded videos belong to multiple creators (not your own account)
const DEMO_CREATORS = [
  {
    username: "coastal_lens",
    fullName: "Coastal Lens",
    email: "coastal_lens@sample.invalid",
    avatar: "/thumbnails/bigger-escapes.svg",
  },
  {
    username: "wild_frames",
    fullName: "Wild Frames",
    email: "wild_frames@sample.invalid",
    avatar: "/thumbnails/elephants-dream.svg",
  },
  {
    username: "speed_lab",
    fullName: "Speed Lab",
    email: "speed_lab@sample.invalid",
    avatar: "/thumbnails/tears-of-steel.svg",
  },
  {
    username: "trail_studio",
    fullName: "Trail Studio",
    email: "trail_studio@sample.invalid",
    avatar: "/thumbnails/road-trip.svg",
  },
]

const CLD_DEMO = "https://res.cloudinary.com/demo/video/upload"

function cldCandidates(publicId) {
  return [
    `${CLD_DEMO}/so_0,du_30,c_limit,w_854,q_auto:good,f_webm/${publicId}.webm`,
    `${CLD_DEMO}/du_30,q_auto/${publicId}.webm`,
    `${CLD_DEMO}/${publicId}.webm`,
    `${CLD_DEMO}/so_0,du_30,c_limit,w_854,q_auto:good/${publicId}.mp4`,
    `${CLD_DEMO}/${publicId}.mp4`,
  ]
}

function cldThumb(publicId, fallbackThumb) {
  return {
    candidates: [
      `${CLD_DEMO}/so_2,c_fill,w_640,h_360,f_jpg,q_auto/${publicId}.jpg`,
      `${CLD_DEMO}/so_0,c_fill,w_640,h_360,f_jpg/${publicId}.jpg`,
    ],
    fallbackThumb,
  }
}

// 14 candidates -> script verifies reachability and seeds up to 12 playable short (<= 30s) videos
const CATALOG = [
  {
    title: "Coastal Beach Drone Glide (Short Demo)",
    description: "Aerial coastal shoreline demo clip trimmed to max 30 seconds for fast playback.",
    videoCandidates: cldCandidates("glide-over-coastal-beach"),
    thumb: cldThumb("glide-over-coastal-beach", "/thumbnails/bigger-escapes.svg"),
    duration: 30,
    views: 14820,
  },
  {
    title: "Playful Dog Running Outdoors (Short Demo)",
    description: "Short HD sample video of a dog running — great for testing likes, comments, and playlists.",
    videoCandidates: cldCandidates("dog"),
    thumb: cldThumb("dog", "/thumbnails/bigger-fun.svg"),
    duration: 15,
    views: 21350,
  },
  {
    title: "Elephants Walking Together (Short Demo)",
    description: "Wildlife sample video capped at 30 seconds for testing search and view-count sorting.",
    videoCandidates: cldCandidates("elephants"),
    thumb: cldThumb("elephants", "/thumbnails/elephants-dream.svg"),
    duration: 30,
    views: 18940,
  },
  {
    title: "Blue Sports Car Showcase (Short Demo)",
    description: "Smooth automotive sample clip for testing 16:9 playback and publish status toggles.",
    videoCandidates: cldCandidates("blue_sports_car"),
    thumb: cldThumb("blue_sports_car", "/thumbnails/tears-of-steel.svg"),
    duration: 15,
    views: 11200,
  },
  {
    title: "Whitewater Rafting Adventure (Short Demo)",
    description: "Action rafting demo video trimmed to 30 seconds for quick browser streaming.",
    videoCandidates: cldCandidates("rafting"),
    thumb: cldThumb("rafting", "/thumbnails/bigger-blazes.svg"),
    duration: 30,
    views: 9640,
  },
  {
    title: "Forest Mountain Bike Trail (Short Demo)",
    description: "Outdoor forest biking sample clip ideal for testing comments and watch history.",
    videoCandidates: cldCandidates("forest_bike"),
    thumb: cldThumb("forest_bike", "/thumbnails/road-trip.svg"),
    duration: 30,
    views: 13410,
  },
  {
    title: "Horses Running in the Snow (Short Demo)",
    description: "Scenic winter wildlife short clip capped at 30 seconds.",
    videoCandidates: cldCandidates("snow_horses"),
    thumb: cldThumb("snow_horses", "/thumbnails/sintel.svg"),
    duration: 30,
    views: 16780,
  },
  {
    title: "Mountain Marmots Close-Up (Short Demo)",
    description: "Short nature clip showcasing crisp streaming thumbnails and video metadata.",
    videoCandidates: cldCandidates("marmots"),
    thumb: cldThumb("marmots", "/thumbnails/big-buck-bunny.svg"),
    duration: 30,
    views: 7450,
  },
  {
    title: "Highway Road Race Car (Short Demo)",
    description: "Fast-paced road car demo video capped at 30 seconds for VideoTube testing.",
    videoCandidates: cldCandidates("race_road_car"),
    thumb: cldThumb("race_road_car", "/thumbnails/tears-of-steel.svg"),
    duration: 30,
    views: 25100,
  },
  {
    title: "Cloudinary Sample Reel (Short Demo)",
    description: "Short sample video clip for testing playlists, likes, and dashboard stats.",
    videoCandidates: cldCandidates("samples/cld-sample-video"),
    thumb: cldThumb("samples/cld-sample-video", "/thumbnails/bigger-fun.svg"),
    duration: 30,
    views: 10390,
  },
  {
    title: "Classic Sample Showcase (Short Demo)",
    description: "Lightweight demo clip for rapid testing of delete, update, and toggle actions.",
    videoCandidates: cldCandidates("sample"),
    thumb: cldThumb("sample", "/thumbnails/bigger-escapes.svg"),
    duration: 30,
    views: 6820,
  },
  {
    title: "Baseball Stadium Highlight (Short Demo)",
    description: "Short sports highlight clip trimmed to max 30 seconds.",
    videoCandidates: cldCandidates("MLB_Vid"),
    thumb: cldThumb("MLB_Vid", "/thumbnails/bigger-blazes.svg"),
    duration: 30,
    views: 19450,
  },
  {
    title: "Big Buck Bunny — 10s WebM Clip",
    description: "Short 10-second WebM VP9 open movie test clip compatible with VS Code and browsers.",
    videoCandidates: [
      "https://test-videos.co.uk/vids/bigbuckbunny/webm/vp9/360/Big_Buck_Bunny_360_10s_1MB.webm",
      "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4",
    ],
    thumb: { candidates: [], fallbackThumb: "/thumbnails/big-buck-bunny.svg" },
    duration: 10,
    views: 8910,
  },
  {
    title: "Sintel Trailer — Short WebM",
    description: "Open-source animated trailer in WebM format hosted by W3C.",
    videoCandidates: [
      "https://media.w3.org/2010/05/sintel/trailer.webm",
      "https://media.w3.org/2010/05/sintel/trailer.mp4",
    ],
    thumb: {
      candidates: ["https://media.w3.org/2010/05/sintel/poster.png"],
      fallbackThumb: "/thumbnails/sintel.svg",
    },
    duration: 30,
    views: 12050,
  },
]

async function isReachable(url) {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 7000)
    let res = await fetch(url, { method: "HEAD", signal: controller.signal })
    if (res.status === 405 || res.status === 403) {
      res = await fetch(url, {
        method: "GET",
        headers: { Range: "bytes=0-1024" },
        signal: controller.signal,
      })
    }
    clearTimeout(timer)
    return res.ok || res.status === 206
  } catch {
    return false
  }
}

async function pickFirstWorking(urls) {
  for (const url of urls) {
    if (await isReachable(url)) return url
  }
  return null
}

async function ensureDemoCreators() {
  const creators = []
  for (const profile of DEMO_CREATORS) {
    let user = await User.findOne({ username: profile.username })
    if (!user) {
      user = await User.create({
        username: profile.username,
        fullName: profile.fullName,
        email: profile.email,
        avatar: profile.avatar,
        password: crypto.randomBytes(24).toString("hex"),
      })
      console.log(`CREATED creator channel: @${user.username} (${user.fullName})`)
    }
    creators.push(user)
  }
  return creators
}

async function seedVideos() {
  if (!process.env.MONGODB_URI) {
    console.error("Missing MONGODB_URI in .env")
    process.exit(1)
  }

  await mongoose.connect(`${process.env.MONGODB_URI}/${DB_NAME}`)
  console.log("MongoDB connected for seeding...")

  const creators = await ensureDemoCreators()

  // Remove previous long/unplayable Google sample bucket entries
  const removed = await Video.deleteMany({
    videoFile: /commondatastorage\.googleapis\.com\/gtv-videos-bucket\/sample\//,
  })
  if (removed.deletedCount > 0) {
    console.log(`Removed ${removed.deletedCount} old Google sample video(s).`)
  }

  const TARGET_COUNT = 12
  let inserted = 0
  let reassigned = 0
  let skipped = 0
  let readyCount = 0

  for (let i = 0; i < CATALOG.length; i++) {
    if (readyCount >= TARGET_COUNT) break

    const item = CATALOG[i]
    const creator = creators[readyCount % creators.length]
    const existing = await Video.findOne({ title: item.title })

    if (existing) {
      if (existing.owner?.toString() !== creator._id.toString()) {
        existing.owner = creator._id
        await existing.save()
        console.log(`REASSIGNED [@${creator.username}]: ${item.title}`)
        reassigned++
      } else {
        skipped++
      }
      readyCount++
      continue
    }

    const workingVideo = await pickFirstWorking(item.videoCandidates)
    if (!workingVideo) {
      console.log(`SKIP (unreachable): ${item.title}`)
      continue
    }

    const workingThumb =
      (await pickFirstWorking(item.thumb.candidates)) || item.thumb.fallbackThumb

    await Video.create({
      title: item.title,
      description: item.description,
      videoFile: workingVideo,
      thumbnail: workingThumb,
      duration: item.duration,
      views: item.views,
      isPublished: true,
      owner: creator._id,
    })

    const format = workingVideo.includes(".webm") ? "WebM" : "MP4"
    console.log(`ADDED [${format} | @${creator.username}]: ${item.title}`)
    inserted++
    readyCount++
  }

  console.log(
    `Done! ${inserted} added, ${reassigned} reassigned to demo creators, ${skipped} already up to date (${readyCount} total across ${creators.length} creators).`
  )
  await mongoose.disconnect()
}

seedVideos().catch(async (err) => {
  console.error("SEED FAILED:", err)
  await mongoose.disconnect().catch(() => {})
  process.exit(1)
})
