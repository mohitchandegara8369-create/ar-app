// ===== Sample houses for the Room Planner (all sizes in meters) =====
// rooms: [name, x, z, width, depth, floorType]   floorType: wood | wood2 | tile | carpet | grass
// walls: from [x, z] to [x, z]; kind: "ext" (outside wall), "int" (inside wall) or "fence"
//   open: openings along the wall: at = distance from the start (center of opening), w = width
//         type: door | window | high (small high window) | glass (glass door) | gap (opening, no lintel)
// furniture: starting layout: [objectId, x, z, rotationDegrees]

export const houses = [
  {
    id: "apartment",
    name: "2-Bedroom Apartment",
    rooms: [
      ["Living & Dining", 0, 0, 6, 5, "wood"],
      ["Kitchen", 6, 0, 4, 3, "tile"],
      ["Hall", 6, 3, 4, 2, "wood"],
      ["Master Bedroom", 0, 5, 5, 3, "carpet"],
      ["Bedroom 2", 5, 5, 3, 3, "wood2"],
      ["Bath", 8, 5, 2, 3, "tile"],
    ],
    walls: [
      { from: [0, 0], to: [10, 0], kind: "ext", open: [{ at: 2, w: 1.6, type: "window" }, { at: 8, w: 1.2, type: "window" }] },
      { from: [10, 0], to: [10, 8], kind: "ext", open: [{ at: 1.5, w: 1.0, type: "window" }, { at: 4, w: 1.0, type: "door" }, { at: 6.5, w: 0.6, type: "high" }] },
      { from: [0, 8], to: [10, 8], kind: "ext", open: [{ at: 2.5, w: 1.6, type: "window" }, { at: 6.5, w: 1.2, type: "window" }] },
      { from: [0, 0], to: [0, 8], kind: "ext", open: [{ at: 2.5, w: 1.6, type: "window" }, { at: 6.5, w: 1.0, type: "window" }] },
      { from: [6, 0], to: [6, 3], kind: "int", open: [{ at: 1.5, w: 1.2, type: "gap" }] },
      { from: [6, 3], to: [10, 3], kind: "int", open: [{ at: 2, w: 0.9, type: "door" }] },
      { from: [0, 5], to: [10, 5], kind: "int", open: [{ at: 4.2, w: 0.9, type: "door" }, { at: 6.6, w: 0.9, type: "door" }, { at: 9, w: 0.8, type: "door" }] },
      { from: [5, 5], to: [5, 8], kind: "int" },
      { from: [8, 5], to: [8, 8], kind: "int" },
    ],
    furniture: [
      ["king-bed", 2.5, 6.8, 180],
      ["gaming-desk", 6.5, 7.1, 180],
      ["table-tennis", 3.2, 3.4, 0],
      ["sofa-chair", 0.9, 0.9, 35],
      ["fancy-chair", 2.1, 0.8, -15],
      ["lantern", 5.6, 0.45, 0],
    ],
  },
  {
    id: "villa",
    name: "Villa with Garden",
    rooms: [
      ["Living Room", 0, 0, 6, 6, "wood"],
      ["Kitchen", 6, 0, 3, 4, "tile"],
      ["Hall", 6, 4, 3, 2, "wood"],
      ["Games Room", 0, 6, 5, 6, "carpet"],
      ["Master Bedroom", 5, 6, 4, 4, "wood2"],
      ["Bath", 5, 10, 4, 2, "tile"],
      ["Garden", 9, 0, 7, 12, "grass"],
    ],
    walls: [
      { from: [0, 0], to: [9, 0], kind: "ext", open: [{ at: 3, w: 2.0, type: "window" }, { at: 7.5, w: 1.2, type: "window" }] },
      { from: [0, 0], to: [0, 12], kind: "ext", open: [{ at: 3, w: 1.6, type: "window" }, { at: 9, w: 1.6, type: "window" }] },
      { from: [0, 12], to: [9, 12], kind: "ext", open: [{ at: 2.5, w: 1.6, type: "window" }, { at: 7, w: 0.8, type: "high" }] },
      { from: [9, 0], to: [9, 12], kind: "ext", open: [{ at: 2, w: 1.0, type: "window" }, { at: 5, w: 1.6, type: "glass" }, { at: 8, w: 2.0, type: "glass" }] },
      { from: [6, 0], to: [6, 4], kind: "int", open: [{ at: 2, w: 1.2, type: "gap" }] },
      { from: [6, 4], to: [9, 4], kind: "int", open: [{ at: 1.5, w: 0.9, type: "door" }] },
      { from: [0, 6], to: [9, 6], kind: "int", open: [{ at: 2.5, w: 1.2, type: "door" }, { at: 5.7, w: 0.9, type: "door" }] },
      { from: [5, 6], to: [5, 12], kind: "int" },
      { from: [5, 10], to: [9, 10], kind: "int", open: [{ at: 2.5, w: 0.8, type: "door" }] },
      { from: [9, 0], to: [16, 0], kind: "fence", open: [{ at: 3.5, w: 1.2, type: "gap" }] },
      { from: [16, 0], to: [16, 12], kind: "fence" },
      { from: [9, 12], to: [16, 12], kind: "fence" },
    ],
    furniture: [
      ["king-bed", 7.3, 7.25, 0],
      ["snooker", 2.5, 9.0, 90],
      ["arcade", 4.35, 11.45, 180],
      ["arcade", 3.45, 11.45, 180],
      ["pool", 12.6, 6.3, 90],
      ["table-tennis", 3.0, 3.3, 0],
      ["sofa-chair", 0.9, 0.9, 35],
    ],
  },
];
