import { Router } from "express";
import express from "express";
import { getSessionConfiguration, receiveFeatures } from "../controllers/telemetry.controller.js";
import { receiveVideoFrame } from "../controllers/video.controller.js";
import { authenticateCvService } from "../middleware/authenticateCvService.js";
import { rateLimit } from "express-rate-limit";

const router = Router();
const ingressLimiter = rateLimit({
  windowMs: 60_000,
  limit: 360,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_request, response) => response.status(429).json({
    error: { code: "RATE_LIMITED", message: "CV service request rate is too high." },
  }),
});

router.post("/features", ingressLimiter, authenticateCvService, receiveFeatures);
router.get("/session-config", ingressLimiter, authenticateCvService, getSessionConfiguration);
router.post(
  "/video/frame",
  ingressLimiter,
  authenticateCvService,
  express.raw({ type: "image/jpeg", limit: "2mb" }),
  receiveVideoFrame,
);

export default router;
