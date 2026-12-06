import type { FirmId } from "./rules";

/** Each firm's colour, with a shine: the firm cards, challenge cards and the homepage. */
export const FIRM_BG: Record<FirmId, string> = {
  "equity-edge":
    "bg-[radial-gradient(120%_90%_at_0%_0%,#3ddc97_0%,transparent_45%),linear-gradient(135deg,#04331f_0%,#0a6b43_55%,#13a86b_100%)]",
  ftmo: "bg-[radial-gradient(120%_90%_at_0%_0%,#4d8dff_0%,transparent_45%),linear-gradient(135deg,#061a45_0%,#0b3fb0_55%,#1d6bff_100%)]",
};
