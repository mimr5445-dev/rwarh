import type { NextConfig } from "next";
const config: NextConfig = {
  allowedDevOrigins: [
    "localhost",
    "**.localhost",
    "127.0.0.1",
    "0.0.0.0",
    "**.scf.usercontent.goog",
    "**.usercontent.goog",
    "**.googleusercontent.com",
    "**.aistudio.google.com",
    "**.cloudworkstations.dev",
  ],
  async headers() {
    return [
      {
        source: "/releases/:file*.apk",
        headers: [
          {
            key: "Content-Type",
            value: "application/vnd.android.package-archive",
          },
          { key: "Content-Disposition", value: "attachment" },
        ],
      },
      {
        source: "/releases/:file*.zip",
        headers: [
          { key: "Content-Type", value: "application/zip" },
          { key: "Content-Disposition", value: "attachment" },
        ],
      },
    ];
  },
};
export default config;
