import type { MetadataRoute } from "next";

/** Only the production site may be indexed, and only its public pages. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.APP_ENV !== "production")
    return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/dashboard", "/invite/", "/onboarding"],
    },
  };
}
