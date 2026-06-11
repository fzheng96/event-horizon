"use client";

interface ToggleProps {
  label: string;
  active: boolean;
  onToggle: () => void;
}

export function Toggle({ label, active, onToggle }: ToggleProps) {
  return (
    <button
      type="button"
      className="toggle"
      aria-pressed={active}
      data-active={active}
      onClick={onToggle}
    >
      <span className="toggle-lamp" aria-hidden="true" />
      {label}
    </button>
  );
}
