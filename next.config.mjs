const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'" },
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
    // Uploads go through server actions: job photos (≤ 10 MB each, a few at a time) and training documents (≤ 20 MB).
    // Kept close to the largest single upload, because the limit also applies to unauthenticated actions.
    serverActions: { bodySizeLimit: "25mb" },
  },
};

export default nextConfig;
