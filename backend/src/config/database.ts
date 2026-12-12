import mongoose from "mongoose";
import { getConfig } from "./env.js";

export async function connectDatabase(uri = getConfig().mongodbUri): Promise<void> {
  if (!uri) {
    throw new Error("MONGODB_URI is not configured. Set it in backend/.env before starting the API.");
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.info("Connected to MongoDB");
  } catch {
    console.error("Could not connect to MongoDB. Verify MONGODB_URI, network access, and database availability.");
    throw new Error("MongoDB connection failed. Check the backend configuration and MongoDB availability.");
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
