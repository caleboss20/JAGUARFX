/**
 * How a pin on a chart looks: its shape and its colour, saved together as one short name
 * ("pushpinamber"). A name this version doesn't know gets the first look, never an error.
 * Green and red aren't in the list: on a chart they mean profit and loss.
 */
export const PIN_SHAPES = [
  { id: "pushpin", name: "Pushpin" },
  { id: "flag", name: "Flag" },
  { id: "marker", name: "Marker" },
] as const;
export type PinShape = (typeof PIN_SHAPES)[number]["id"];

/** `ink`: the words on it. White on amber always (the founder's rule). */
export const PIN_COLOURS = [
  { id: "amber", name: "Amber", fill: "#ffa31a", shade: "#d97f00", ink: "#ffffff" },
  { id: "violet", name: "Violet", fill: "#7a5af0", shade: "#5a3cc9", ink: "#ffffff" },
  { id: "blue", name: "Blue", fill: "#2f6bff", shade: "#1f4ec4", ink: "#ffffff" },
  { id: "pink", name: "Pink", fill: "#e6469c", shade: "#b92d78", ink: "#ffffff" },
  { id: "black", name: "Black", fill: "#17151f", shade: "#3a3747", ink: "#ffffff" },
] as const;
export type PinColour = (typeof PIN_COLOURS)[number]["id"];

export type PinLook = { shape: PinShape; colour: PinColour };
export const FIRST_LOOK: PinLook = { shape: "pushpin", colour: "amber" };

export const lookName = ({ shape, colour }: PinLook) => shape + colour;

export function readLook(name: unknown): PinLook {
  for (const { id: shape } of PIN_SHAPES)
    for (const { id: colour } of PIN_COLOURS) if (name === shape + colour) return { shape, colour };
  return FIRST_LOOK;
}
