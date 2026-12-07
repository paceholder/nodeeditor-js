/**
 * The built-in tools in router precedence order (D3). Resize precedes connect, so a
 * press on the resize handle never starts a connection; connect precedes route-edit,
 * reconnect and select/move so ports win; a route handle of a selected connection precedes
 * reconnect, so dragging a handle edits the route and any other press near an end of a
 * connection pulls that end off; reconnect precedes select/move, so nothing moves a node; the group frame tool takes
 * a click on a lock icon and a double-click on a title before select/move sees them;
 * empty-canvas pan
 * takes plain drags that nothing claimed, before the marquee.
 *
 * Each call makes fresh route-edit and group frame tools, which remember the last click
 * for double-click detection.
 */
import { connectTool } from "./connect-tool.js";
import { emptyPanTool } from "./empty-pan-tool.js";
import { createGroupFrameTool } from "./group-frame-tool.js";
import { marqueeTool } from "./marquee-tool.js";
import { panTool } from "./pan-tool.js";
import { reconnectTool } from "./reconnect-tool.js";
import { resizeTool } from "./resize-tool.js";
import { createRouteEditTool } from "./route-edit-tool.js";
import { selectMoveTool } from "./select-move-tool.js";
import { type ToolSlot, toolSlot } from "./tool-router.js";

export function defaultToolSlots(): ToolSlot[] {
  return [
    toolSlot(panTool),
    toolSlot(resizeTool),
    toolSlot(connectTool),
    toolSlot(createRouteEditTool()),
    toolSlot(reconnectTool),
    toolSlot(createGroupFrameTool()),
    toolSlot(selectMoveTool),
    toolSlot(emptyPanTool),
    toolSlot(marqueeTool),
  ];
}
