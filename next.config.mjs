export default {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: [
    "pg",
    "pdfkit",
    "write-excel-file",
    "nodemailer",
    "@aws-sdk/client-s3",
  ],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: Object.entries({
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Referrer-Policy": "no-referrer",
          "Permissions-Policy": "camera=(),microphone=(),geolocation=()",
          ...(process.env.APP_ORIGIN?.startsWith("https://")
            ? {
                "Strict-Transport-Security":
                  "max-age=31536000; includeSubDomains",
              }
            : {}),
          "Content-Security-Policy":
            "default-src 'self'; script-src 'self' 'unsafe-inline'" +
            (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "") +
            "; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src " +
            new URL(process.env.GAME_ORIGIN || "http://localhost:3079").origin +
            "; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
        }).map(([key, value]) => ({ key, value })),
      },
    ];
  },
};
