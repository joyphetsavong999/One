import { readdirSync } from "node:fs";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// ── ກົດການ import ລະຫວ່າງຊັ້ນ (ເບິ່ງ docs/adr/0001-module-structure.md) ──
// ທິດທາງ: app → modules → core.  components ໃຊ້ໄດ້ແຕ່ core.
const NO_APP = {
  group: ["@/app/*"],
  message: "ຫ້າມ import ຈາກ src/app (routing). ຍ້າຍໂຄດທີ່ໃຊ້ຮ່ວມໄປ module ຫຼື core.",
};
const NO_MODULES = {
  group: ["@/modules/*"],
  message: "core ແລະ components ຫ້າມ import modules (ທິດທາງ: app → modules → core).",
};

const modules = readdirSync(new URL("./src/modules", import.meta.url), {
  withFileTypes: true,
})
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

// module ໜຶ່ງ ໃຊ້ module ອື່ນໄດ້ຜ່ານ 3 ທາງເທົ່ານັ້ນ:
//   @/modules/x          → index.ts  (client-safe: type, ຟັງຊັນລ້ວນ)
//   @/modules/x/server   → server.ts (API ຝັ່ງ server ເຊັ່ນ moveStock, postJournal)
//   @/modules/x/actions/… → server actions
const moduleBoundaries = modules.map((name) => ({
  files: [`src/modules/${name}/**/*.{ts,tsx}`],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          NO_APP,
          {
            regex: `^@/modules/(?!${name}/)[^/]+/(?!actions/|server$)`,
            message:
              "ໃຊ້ module ອື່ນຜ່ານ index.ts, server.ts ຫຼື actions/ ຂອງມັນເທົ່ານັ້ນ (ຫ້າມເຂົ້າ lib/, components/, queries/ ຂອງ module ອື່ນ).",
          },
        ],
      },
    ],
  },
}));

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/core/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}", "src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [NO_APP, NO_MODULES] }],
    },
  },
  ...moduleBoundaries,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // api (NestJS): build output + webpack config ແບບ CommonJS
    "api/dist/**",
    "api/webpack.config.js",
    "packages/domain/src/generated/**",
  ]),
]);

export default eslintConfig;
