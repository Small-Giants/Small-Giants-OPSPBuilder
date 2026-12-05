/**
 * Email needs a verified Resend domain, which only client deployments have.
 * Keep in step with EMAIL_NOTIFICATIONS in the functions .env file.
 */
export const EMAIL_NOTIFICATIONS_ENABLED = process.env.NEXT_PUBLIC_EMAIL_NOTIFICATIONS === "true";
