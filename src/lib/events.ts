/** Tiny pub/sub so every screen and widget refreshes when data changes. */
type Listener = (topic: string) => void;
const listeners = new Set<Listener>();

export function emit(topic: string) {
  listeners.forEach((l) => l(topic));
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
