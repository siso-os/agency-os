// origin: siso build. A lamp that is lit: light on the wall behind it, and its shade warm from inside. `light` is where the shade is in the lamp's own picture.
import type { CSSProperties } from "react";

type Light = [number, number, number, "solid"?];
const at = ([across, down, wide]: Light) => ({ "--shade-x": `${across}%`, "--shade-y": `${down}%`, "--shade-w": `${wide}%` }) as CSSProperties;
/** Goes before the picture of the lamp. */
export const LampWash = ({ light }: { light: Light }) => <span aria-hidden="true" className="lamp-wash" style={at(light)} />;
/** Goes after it, and keeps to its outline: the picture is in `--alone`, and how wide it is for its height in `--shape`. A solid shade stays as it is. */
export const LampShine = ({ light }: { light: Light }) => (light[3] ? null : <span aria-hidden="true" className="lamp-shine" style={at(light)} />);
