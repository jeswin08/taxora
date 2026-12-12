import { randomUUID } from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { getConfig } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import authRoutes from "./routes/auth.js";
import dashboardRoutes from "./routes/dashboard.js";
import propertyRoutes from "./routes/properties.js";
import adminRoutes from "./routes/admin.js";
import analysisRoutes from "./routes/analyses.js";

const config = getConfig();
const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    callback(null, !origin || config.corsOrigins.includes(origin));
  },
}));
app.use((request, response, next) => {
  const suppliedId = request.header("x-request-id");
  const requestId = suppliedId && /^[a-zA-Z0-9._-]{1,128}$/.test(suppliedId) ? suppliedId : randomUUID();
  request.requestId = requestId;
  response.setHeader("x-request-id", requestId);
  next();
});
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(morgan(config.nodeEnv === "production" ? "combined" : "tiny"));

app.get("/api/v1/health", (_request, response) => response.json({ status: "ok" }));
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/properties", propertyRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/analyses", analysisRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
