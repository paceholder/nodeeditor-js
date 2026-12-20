/** The style of one port by its ID, so a mark drawn at a port has that port's shape and size. */
import type { GraphReader, PortId } from "../../../../core/index.js";
import {
  type ResolvedStyle,
  resolvePortStyle,
} from "../../theme/resolve-style.js";
import type { ThemeTokens } from "../../theme/tokens.js";

export type PortReader = Pick<GraphReader, "getPort" | "getNode">;

/** Undefined once the port is gone. */
export function styleOfPort(
  theme: ThemeTokens,
  reader: PortReader,
  id: PortId,
): ResolvedStyle | undefined {
  const port = reader.getPort(id);
  return port && resolvePortStyle(theme, port, reader.getNode(port.node));
}
