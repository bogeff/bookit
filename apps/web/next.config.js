/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@bookit/ui", "@bookit/types", "@bookit/utils", "@bookit/config"],
};

module.exports = nextConfig;
