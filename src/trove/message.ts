import { ZodError } from "zod";

export const message = (error: unknown) =>
  error instanceof ZodError
    ? error.issues.map((issue) => issue.message).join(" ")
    : error instanceof Error
      ? error.message
      : "Something went wrong. Please try again.";
