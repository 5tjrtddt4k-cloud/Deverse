import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Transpile the workspace contracts package (shipped as raw TS).
  transpilePackages: ["@deverse/contracts"],
};

export default nextConfig;
