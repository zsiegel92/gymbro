import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  outputFileTracingIncludes: {
    "/api/mcp": [
      "./public/muscles/*.png",
      "./fixtures/gym/images/**/*",
      "./fixtures/gym/exercises/**/*",
    ],
  },
};
export default config;
