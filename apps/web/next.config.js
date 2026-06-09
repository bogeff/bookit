/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@bookit/ui", "@bookit/types", "@bookit/utils", "@bookit/config"],
  webpack: (config) => {
    // Workspace packages use `.js` extensions in their barrel imports (ESM-compatible
    // TypeScript convention). Tell webpack to also try `.ts` / `.tsx` when it sees a
    // `.js` extension so transpilePackages can resolve the source files correctly.
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

module.exports = nextConfig;
