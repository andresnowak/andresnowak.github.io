/** @type {import('next').NextConfig} */
const isProd = process.env.NODE_ENV === "production";

const nextConfig = {
  reactStrictMode: true,
  ...(isProd ? { output: "export" } : {}),
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
  pageExtensions: isProd
    ? ["js", "jsx", "ts", "tsx"]
    : ["js", "jsx", "ts", "tsx", "dev.js"],
};

export default nextConfig;
