import next from "eslint-config-next/core-web-vitals";
const config = [
  ...next,
  {
    ignores: [
      ".next/**",
      "public/sw.js",
      "scripts/sw.template.js",
      "next-env.d.ts",
      "test-results/**",
    ],
  },
];

export default config;
