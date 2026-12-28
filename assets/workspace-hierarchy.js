// Coordinates are normalized to the image. Include centers on a shared edge.
function containsCenter(parent, child) {
  const x = child.x + child.w / 2, y = child.y + child.h / 2;
  const epsilon = 1e-10;
  return x >= parent.x - epsilon && x <= parent.x + parent.w + epsilon &&
    y >= parent.y - epsilon && y <= parent.y + parent.h + epsilon;
}

function accepts(kind, parent, child) {
  if (kind === "message") return child.type === "element" && parent.type === "line";
  return (child.type === "element" && (parent.type === "pair" || parent.type === "section") ||
    child.type === "pair" && parent.type === "section") && containsCenter(parent, child);
}

export function workspaceHierarchy(kind, boxes, locked) {
  const byId = new Map(boxes.map(box => [box.id, box]));
  // Moving a branch would also move its locked descendants.
  const fixed = new Set(locked);
  for (const id of fixed) {
    const parent = byId.get(id)?.parent;
    if (parent) fixed.add(parent);
  }
  function canMove(ids, target) {
    const parent = byId.get(target);
    if (!ids.size || target && (!parent || locked.has(target))) return false;
    for (const id of ids) {
      const box = byId.get(id);
      if (!box || fixed.has(id) || !["element", "pair"].includes(box.type) ||
          target && !accepts(kind, parent, box)) return false;
    }
    return true;
  }

  // A stable sort breaks equal-area ties in document order.
  const containers = boxes.filter(b => b.type === "pair" || b.type === "section")
    .sort((a,b) => a.w * a.h - b.w * b.h);
  function assign(changed) {
    const edited = changed && containers.filter(p => changed.has(p.id));
    return boxes.map(box => {
      if (fixed.has(box.id) || !["element", "pair"].includes(box.type)) return box;
      const current = byId.get(box.parent);
      const valid = current && accepts(kind, current, box);
      const type = box.type === "element" ? "pair" : "section";
      if (changed) {
        // Drawing and resizing should not undo a manual move or explicit detachment.
        if (valid || box.parent === "") return box;
        if (!changed.has(box.id) && !changed.has(box.parent) &&
            !edited.some(p => p.type === type && containsCenter(p, box))) return box;
      }
      const match = containers.find(p => p.type === type && !locked.has(p.id) && containsCenter(p, box));
      // Direct membership in a section remains available for standalone elements.
      if (!match && (valid || !box.parent)) return box;
      const parent = match?.id;
      return box.parent === parent ? box : {...box, parent};
    });
  }
  return {canMove, assign};
}

// Supabase reserves an element's parent field for a pair or line. Keep direct
// section membership in the annotation JSON without creating artificial pairs.
export function storeHierarchy(boxes) {
  const sections = new Set(boxes.filter(b => b.type === "section").map(b => b.id));
  return boxes.map(box => box.type === "element" && sections.has(box.parent)
    ? {...box, sectionParent:box.parent, parent:""} : box);
}

export function loadHierarchy(boxes) {
  const sections = new Set(boxes.filter(b => b.type === "section").map(b => b.id));
  return boxes.map(box => {
    if (!Object.hasOwn(box, "sectionParent")) return box;
    const {sectionParent, ...rest} = box;
    if (rest.type === "element" && !rest.parent && sections.has(sectionParent)) rest.parent = sectionParent;
    return rest;
  });
}
