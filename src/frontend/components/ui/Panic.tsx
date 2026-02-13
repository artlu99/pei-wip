import { PANIC_MODE_VALUE } from "~/constants";
import { useZustand } from "~/hooks/use-zustand";

export const PanicValueSpan = ({ children }: { children: React.ReactNode }) => {
	const { panicMode } = useZustand();

	return <span>{panicMode ? PANIC_MODE_VALUE : children}</span>;
};
