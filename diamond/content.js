/**
 * Clickable nodes for each layer of the diamond.
 *
 * For every node:
 *   label     what the link and the node are called
 *   position  where it sits on that layer's diamond (see nodes.mjs):
 *             "table center", "table 1".."12", "crown 1".."12",
 *             "girdle 1".."12", "pavilion 1".."12", or "culet".
 *             Open the page with ?positions to see every position labelled.
 *   text      what opens when the node is clicked (leave "" until written)
 *   link      optional URL for a "Learn more" link
 *
 * Only facts Joseph has supplied go here. Empty text shows "Details coming soon."
 */
export const LAYER_NODES = {
  // Layer 01 · The core — Architectural Drafting & Civic Leadership
  1: [
    { label: "Certified Architectural Drafter", position: "crown 6", text: "", link: "" },
    { label: "Model Councilman", position: "crown 3", text: "", link: "" },
    { label: "Model Assemblyman", position: "crown 9", text: "", link: "" },
  ],
  // Layer 02 · Global Political Economy & Quantitative Analysis
  2: [],
  // Layer 03 · Aerospace & Defense
  3: [],
  // Layer 04 · Making, Prototyping & Entrepreneurship
  4: [],
  // Layer 05 · Medline & Systems Engineering
  5: [
    { label: "INCOSE Certified Systems Engineer", position: "crown 6", text: "", link: "" },
  ],
  // Layer 06 · Consulting & Sourcing Intelligence
  6: [],
  // Layer 07 · Glanbia, Performance Nutrition & Software Engineering
  7: [],
  // Layer 08 · RB Global & Procurement AI Leadership
  8: [],
};
