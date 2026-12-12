import type { UserDocument } from "../models/index.js";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: UserDocument;
    }
  }
}

export {};
