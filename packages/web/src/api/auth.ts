import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer, username } from "better-auth/plugins";
import { db } from "./database";
import { isValidLoginName, normalizeLoginName, tidyName } from "../shared/identity";

export const auth = betterAuth({
  basePath: "/api/auth",
  baseURL: process.env.WEBSITE_URL,
  database: drizzleAdapter(db, { provider: "sqlite" }),
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  secret: process.env.BETTER_AUTH_SECRET,
  session: { expiresIn: 60 * 60 * 24 * 30 },
  trustedOrigins: (request) => {
    const origin = request?.headers.get("origin");
    return origin ? [origin] : ["*"];
  },
  plugins: [
    bearer(),
    // Staff sign in with their full legal name (case/spacing-insensitive) + password.
    username({
      minUsernameLength: 3,
      maxUsernameLength: 80,
      usernameNormalization: normalizeLoginName,
      displayUsernameNormalization: tidyName,
      usernameValidator: isValidLoginName,
      validationOrder: { username: "pre-normalization" },
    }),
  ],
});
