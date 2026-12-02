const { withDangerousMod } = require("@expo/config-plugins");
const fs = require("node:fs/promises");
const path = require("node:path");

const WORK_MANAGER_RULES = [
  "# Keep WorkManager classes instantiated through reflection in R8 release builds.",
  "-keep class androidx.work.impl.WorkDatabase_Impl { public <init>(); }",
  "-keep class * extends androidx.work.InputMerger { public <init>(); }",
].join("\n");

module.exports = function withWorkManagerKeepRules(config) {
  return withDangerousMod(config, [
    "android",
    async (config) => {
      const rulesPath = path.join(
        config.modRequest.platformProjectRoot,
        "app",
        "proguard-rules.pro"
      );
      const currentRules = await fs.readFile(rulesPath, "utf8");

      if (!currentRules.includes("androidx.work.impl.WorkDatabase_Impl")) {
        await fs.writeFile(
          rulesPath,
          `${currentRules.trimEnd()}\n\n${WORK_MANAGER_RULES}\n`,
          "utf8"
        );
      }

      return config;
    },
  ]);
};
