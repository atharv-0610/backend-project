import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const tempDir = path.resolve(__dirname, "../../public/temp");

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
      fs.mkdirSync(tempDir, { recursive: true });
      cb(null, tempDir)
    },
    filename: function (req, file, cb) {
      cb(null, `${Date.now()}-${file.originalname}`)
    }
  })
  
export const upload = multer({ 
    storage, 
})