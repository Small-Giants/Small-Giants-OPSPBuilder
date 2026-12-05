import { defineBoolean, defineSecret, defineString } from "firebase-functions/params";

/**
 * Credentials live in Secret Manager, never in Firestore. A Firestore document
 * is readable by anyone who can read the collection; a secret is readable only
 * by the service account the function runs as.
 *
 * Set them with:
 *   firebase functions:secrets:set CLICKUP_API_TOKEN
 *   firebase functions:secrets:set RESEND_API_KEY
 *
 * A function only receives a secret if it lists it in its `secrets` option.
 */
export const CLICKUP_API_TOKEN = defineSecret("CLICKUP_API_TOKEN");
export const RESEND_API_KEY = defineSecret("RESEND_API_KEY");

/** Non-secret configuration, overridable per environment in .env files. */
export const APP_BASE_URL = defineString("APP_BASE_URL", {
  default: "https://opsp.smallgiantsonline.com",
  description: "Base URL used to build deep links in emails and notifications.",
});

/**
 * Off for deployments without a verified Resend domain. Keep in step with
 * NEXT_PUBLIC_EMAIL_NOTIFICATIONS in the app, which hides the email option.
 */
export const EMAIL_NOTIFICATIONS = defineBoolean("EMAIL_NOTIFICATIONS", {
  default: false,
  description: "Send notification email through Resend.",
});

/**
 * Resend requires this address to sit on a domain verified in the Resend
 * dashboard, otherwise every send is rejected.
 */
export const EMAIL_FROM = defineString("EMAIL_FROM", {
  default: "opsp@smallgiantsonline.com",
  description: "From address for outbound notification email.",
});

export const EMAIL_FROM_NAME = defineString("EMAIL_FROM_NAME", {
  default: "Cascade",
  description: "Display name shown alongside the from address.",
});

/**
 * Vertex AI model that writes goal statements, called in the "global" location
 * as the functions' runtime account (which holds roles/aiplatform.user).
 * A plain env var rather than a param: params without a value in the project's
 * .env file block non-interactive deploys, even with a default.
 */
export const geminiModel = (): string => process.env.GEMINI_MODEL || "gemini-3.8-flash";

/** The app is single-tenant; every document path hangs off this company. */
export const DEFAULT_COMPANY_ID = "default-company";

export const REGION = "us-central1";
