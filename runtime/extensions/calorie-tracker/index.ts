import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";

export default definePluginEntry({
  id: "calorie-tracker",
  name: "SnapCal Calorie Tracker",
  description: "Indian food calorie tracking with vision analysis and nutrition lookup",
  register(api) {
    api.logger.info("calorie-tracker: plugin registered (stub)");
  },
});
