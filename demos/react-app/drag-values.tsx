// While a slider is dragged, its value lives here, in React state shared through a small
// context, so the Colour node and the inspector follow the drag. The release commits the
// value to the model (one undo step) and clears it here.
import type { NodeId } from "@paceholder/nodeeditor-js";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

interface DragValues {
  /** In-drag values by node; a node missing here shows its committed value. */
  readonly values: ReadonlyMap<NodeId, number>;
  set(id: NodeId, value: number | undefined): void;
}

const DragValuesContext = createContext<DragValues>({
  values: new Map(),
  set: () => {},
});

export function DragValuesProvider(props: { readonly children?: ReactNode }) {
  const [values, setValues] = useState<ReadonlyMap<NodeId, number>>(new Map());
  const set = useCallback((id: NodeId, value: number | undefined) => {
    setValues((before) => {
      if (before.get(id) === value) return before;
      const next = new Map(before);
      if (value === undefined) next.delete(id);
      else next.set(id, value);
      return next;
    });
  }, []);
  const shared = useMemo(() => ({ values, set }), [values, set]);
  return (
    <DragValuesContext.Provider value={shared}>
      {props.children}
    </DragValuesContext.Provider>
  );
}

export function useDragValues(): DragValues {
  return useContext(DragValuesContext);
}
