import cors from "cors";
import express from "express";
import helmet from "helmet";
import { config } from "./config.js";
import authRouter from "./routes/auth.routes.js";
import patientRouter from "./routes/patient.routes.js";
import sessionRouter from "./routes/session.routes.js";
import telemetryRouter from "./routes/telemetry.routes.js";

export function createApp() {
  const app = express();

  if (config.trustProxyHops > 0) app.set("trust proxy", config.trustProxyHops);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: false,
      exposedHeaders: ["X-Frame-Received-At"],
    }),
  );
  app.use("/api/v1", (_request, response, next) => {
    response.set("Cache-Control", "no-store, private");
    response.set("Pragma", "no-cache");
    next();
  });
  app.use(express.json({ limit: "16kb" }));

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/patients", patientRouter);
  app.use("/api/v1", sessionRouter);
  app.use("/api/v1/face-eye", telemetryRouter);

  app.get("/api/v1/health", (_request, response) => {
    response.status(200).json({
      status: "ok",
      service: "face-eye-web-api",
      apiVersion: "v1",
      message:
        "The API process is available. This does not indicate Python pipeline or camera connectivity.",
    });
  });

  app.use("/api", (_request, response) => {
    response.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "API route not found.",
      },
    });
  });

  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);

    if (error?.type === "entity.too.large") {
      return response.status(413).json({
        error: { code: "REQUEST_TOO_LARGE", message: "Request body is too large." },
      });
    }
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
      return response.status(400).json({
        error: { code: "INVALID_JSON", message: "Request body must be valid JSON." },
      });
    }

    console.error(`[API] Request failed (${error?.name ?? "Error"}).`);
    return response.status(500).json({
      error: { code: "INTERNAL_ERROR", message: "The request could not be completed." },
    });
  });

  return app;
}
