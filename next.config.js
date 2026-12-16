/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // One folder with everything the server needs (used by the Dockerfile).
  output: "standalone",
  poweredByHeader: false,
  images: {
    domains: [],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
