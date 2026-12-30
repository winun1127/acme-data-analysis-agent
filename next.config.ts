import type { NextConfig } from "next";

const config: NextConfig = {
  // 데이터와 지식베이스는 런타임에 파일로 읽으므로 서버 번들에 함께 실어야 한다.
  outputFileTracingIncludes: { "/**": ["./data/**/*", "./knowledge/**/*"] },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};
export default config;
