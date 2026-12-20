const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
  { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=()" },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The floating Next.js dev badge covers the sidebar's account footer; errors still show in the overlay.
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", "nodemailer"],
  headers: async () => [
    { source: "/:path*", headers: securityHeaders },
    { source: "/brand/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
  ],
  experimental: {
    // Job photos are uploaded through server actions (each photo ≤ 10 MB, a few at a time).
    serverActions: { bodySizeLimit: "40mb" },
  },
};

export default nextConfig;
