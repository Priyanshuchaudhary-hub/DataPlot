/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  async rewrites() {
    // `next dev` run on its own (outside `vercel dev`) needs /api forwarded to
    // the local FastAPI server. Production relies on the platform routing.
    if (process.env.NODE_ENV === "production") return [];
    const backend = process.env.BACKEND_DEV_ORIGIN || "http://127.0.0.1:8000";
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
