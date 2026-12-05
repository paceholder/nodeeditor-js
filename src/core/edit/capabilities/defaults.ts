/** The `capabilityDefaults` model option: checked once when the model is created. */
import { copyCapabilities } from "../../data/model/capability-overrides.js";
import type { CapabilityDefaults } from "./types.js";

/**
 * A checked copy of the option. An unknown key or a value that is not a boolean is
 * programmer misuse and throws, naming the option.
 */
export function copyCapabilityDefaults(
  value: CapabilityDefaults | undefined,
): CapabilityDefaults | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("capabilityDefaults must be an object of booleans");
  }
  const { create, ...actions } = value;
  if (create !== undefined && typeof create !== "boolean") {
    throw new TypeError("capabilityDefaults.create must be a boolean");
  }
  const copied = copyCapabilities(actions);
  if (!copied) {
    throw new TypeError(
      "capabilityDefaults takes only move, resize, rotate, mirror, edit, connect, " +
        "disconnect, delete and create, each a boolean",
    );
  }
  return create === undefined ? copied : { ...copied, create };
}
