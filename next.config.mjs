/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["@prisma/client", "nodemailer"],
  experimental: {
    // Job photos are uploaded through server actions (each photo ≤ 10 MB, a few at a time).
    serverActions: { bodySizeLimit: "40mb" },
  },
};

export default nextConfig;
