// Which node is in which group, for the panel's State section. Membership is a field of
// each node (`group`), so the readout is read from the model after every change, and the
// line about the last join or leave is read from the committed patch: a node update whose
// `group` field changed.
import type {
  GraphReader,
  GroupId,
  NodeRecord,
  Patch,
} from "@paceholder/nodeeditor-js";

const titles = (nodes: readonly NodeRecord[]) =>
  nodes.map((n) => n.title ?? n.type).join(", ");

/** Every group with its state and members, in document order, then the free nodes. */
export function renderMembership(list: HTMLElement, reader: GraphReader): void {
  const rows: HTMLElement[] = [];
  const row = (term: string, value: string) => {
    const dt = document.createElement("dt");
    dt.textContent = term;
    const dd = document.createElement("dd");
    dd.textContent = value;
    rows.push(dt, dd);
  };
  for (const group of reader.groups()) {
    const flags = [
      group.locked ? "locked" : undefined,
      group.pinned ? "pinned" : undefined,
    ].filter((f) => f !== undefined);
    row(
      flags.length > 0 ? `${group.title} (${flags.join(", ")})` : group.title,
      titles(reader.groupMembers(group.id)),
    );
  }
  const free = reader.nodes().filter((n) => n.group === undefined);
  row("Free", free.length > 0 ? titles(free) : "none");
  list.replaceChildren(...rows);
}

/**
 * "Monitor joined Processing", "Filter left Processing and joined Intake", or undefined
 * when the change moved nobody between groups. Titles of groups the change removed come
 * from the patch, the others from the reader.
 */
export function describeMembership(
  patch: Patch,
  reader: GraphReader,
): string | undefined {
  const removed = new Map<GroupId, string>();
  for (const op of patch.ops)
    if (op.op === "remove" && op.entity === "group")
      removed.set(op.record.id, op.record.title);
  const groupTitle = (id: GroupId) =>
    removed.get(id) ?? reader.getGroup(id)?.title ?? "a group";

  const lines: string[] = [];
  for (const op of patch.ops) {
    if (op.op !== "update" || op.entity !== "node" || !op.fields.group)
      continue;
    const node = reader.getNode(op.id);
    const name = node?.title ?? node?.type ?? "a node";
    const { old: from, new: to } = op.fields.group;
    const parts = [
      from !== undefined ? `left ${groupTitle(from)}` : undefined,
      to !== undefined ? `joined ${groupTitle(to)}` : undefined,
    ].filter((p) => p !== undefined);
    if (parts.length > 0) lines.push(`${name} ${parts.join(" and ")}`);
  }
  if (lines.length === 0) return undefined;
  if (lines.length > 3)
    return `${lines.slice(0, 2).join("; ")}; and ${lines.length - 2} more`;
  return lines.join("; ");
}
