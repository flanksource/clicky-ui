import { isFailedOrWarn } from "./task-copy";
import type { TaskSnapshot } from "./TaskSnapshot";

export interface TaskGroupNode {
  group: TaskSnapshot;
  tasks: TaskSnapshot[];
  allTasks: TaskSnapshot[];
  children: TaskGroupNode[];
  /** Tasks in this subtree left out as echoes of their group (see isGroupEcho). */
  echoes: number;
}

// A managed run's own task carries its group's name, so as a row it repeats
// the group header and inflates the header's count. It stays visible once it
// fails or warns, because then its error is what the row is for.
function isGroupEcho(task: TaskSnapshot, group: TaskSnapshot): boolean {
  return task.name === group.name && !isFailedOrWarn(task);
}

export function taskGroupTree(snapshots: TaskSnapshot[]): TaskGroupNode[] {
  const groups = snapshots.filter((snapshot) => snapshot.type === "group");
  const nodes = new Map<string, TaskGroupNode>();
  for (const group of groups) {
    const id = group.groupId || group.id;
    if (nodes.has(id)) throw new Error(`Duplicate task group ${id}`);
    const members = snapshots.filter(
      (task) =>
        task.type === "task" &&
        (group.groupId ? task.groupId === id : task.group === id),
    );
    const tasks = members.filter((task) => !isGroupEcho(task, group));
    nodes.set(id, {
      group,
      tasks,
      allTasks: [...tasks],
      children: [],
      echoes: members.length - tasks.length,
    });
  }
  const roots: TaskGroupNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.group.parentGroupId
      ? nodes.get(node.group.parentGroupId)
      : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  let visited = 0;
  const aggregate = (node: TaskGroupNode) => {
    visited++;
    for (const child of node.children) {
      aggregate(child);
      node.allTasks.push(...child.allTasks);
      node.echoes += child.echoes;
    }
  };
  roots.forEach(aggregate);
  if (visited !== nodes.size)
    throw new Error("Task groups contain a parent cycle");
  return roots;
}
