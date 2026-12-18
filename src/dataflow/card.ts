/**
 * The dataflow card: the library's card geometry with inputs on one side and outputs on
 * another, left and right by default. Ports without a flow go to the app's own `sideOf`
 * when given, else to the card's default sides.
 */
import {
  type CardOptions,
  createCardGeometry,
  type NodeGeometry,
  type Side,
} from "../core/index.js";
import { flowOf } from "./signature.js";

export interface DataflowCardOptions extends CardOptions {
  /** The side of the inputs: `left`, or `top` with a vertical layout. */
  readonly inputs?: Side;
  /** The side of the outputs: `right`, or `bottom` with a vertical layout. */
  readonly outputs?: Side;
}

export function card(options: DataflowCardOptions = {}): NodeGeometry {
  const { inputs, outputs, sideOf, ...rest } = options;
  const vertical = rest.layout === "vertical";
  const inputSide = inputs ?? (vertical ? "top" : "left");
  const outputSide = outputs ?? (vertical ? "bottom" : "right");
  return createCardGeometry({
    ...rest,
    sideOf: (port, index) => {
      const flow = flowOf(port);
      if (flow === "input") return inputSide;
      if (flow === "output") return outputSide;
      return sideOf?.(port, index);
    },
  });
}
