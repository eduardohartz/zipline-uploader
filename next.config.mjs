/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: process.env.MAX_UPLOAD_BYTES ?? "524288000",
    },
  },
};

export default nextConfig;
