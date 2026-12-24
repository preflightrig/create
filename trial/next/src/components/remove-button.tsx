"use client";

export function RemoveButton({ onRemove }: { onRemove: () => Promise<void> }) {
  return <button onClick={() => onRemove()}>Remove</button>;
}
