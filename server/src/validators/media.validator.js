
import { z } from "zod";

const MAX_VIDEO_SIZE = 200 * 1024 * 1024;

export const createVideoUploadSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2000).optional().default(""),
  mimeType: z.enum(["video/mp4", "video/webm"]),
  sizeBytes: z.number().int().positive().max(MAX_VIDEO_SIZE),
});

export const updateVideoAccessSchema = z
  .object({
    accessPolicy: z.enum([
      "FREE",
      "SUBSCRIBERS_ONLY",
      "PURCHASE_ONLY",
    ]),
    priceKes: z.number().int().nonnegative(),
  })
  .superRefine((data, context) => {
    if (
      data.accessPolicy === "PURCHASE_ONLY" &&
      data.priceKes <= 0
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["priceKes"],
        message: "Enter a price greater than zero.",
      });
    }

    if (
      data.accessPolicy !== "PURCHASE_ONLY" &&
      data.priceKes !== 0
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["priceKes"],
        message: "Price must be zero for this access option.",
      });
    }
  });
