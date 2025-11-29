import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  // Removed Turbopack experimental flag to ensure webpack is used for builds
  // Turbopack doesn't fully support webpack plugins needed to ignore problematic files
  // experimental: {
  //   turbopackFileSystemCacheForDev: true,
  // },
  // Externalize server-side packages that have problematic test files
  // Note: In Next.js 16, use serverExternalPackages instead
  serverExternalPackages: ["pino", "thread-stream"],
  webpack: (config, { webpack, isServer }) => {
    // Use webpack's IgnorePlugin to ignore problematic files
    config.plugins = config.plugins || [];
    
    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /^\.\/test\//,
        contextRegExp: /thread-stream/,
      })
    );

    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /\.(test|spec)\.(js|ts|mjs)$/,
        contextRegExp: /node_modules/,
      })
    );

    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /\.(md|txt|LICENSE|README)$/,
        contextRegExp: /node_modules/,
      })
    );

    // Ignore bench files
    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /bench\.js$/,
        contextRegExp: /node_modules/,
      })
    );

    // Ignore specific problematic imports
    config.resolve = config.resolve || {};
    config.resolve.alias = config.resolve.alias || {};
    
    // Ignore test directories and bench files
    config.resolve.alias["thread-stream/test"] = false;
    config.resolve.alias["thread-stream/bench"] = false;
    config.resolve.alias["thread-stream/bench.js"] = false;

    // Add fallbacks for missing test dependencies
    config.resolve.fallback = {
      ...config.resolve.fallback,
      "tap": false,
      "tape": false,
      "desm": false,
      "fastbench": false,
      "pino-elasticsearch": false,
      "why-is-node-running": false,
    };

    return config;
  },
};

export default nextConfig;
