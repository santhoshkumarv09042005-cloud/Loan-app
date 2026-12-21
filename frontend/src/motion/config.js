// Shared motion language for FinancePro.
// Ownership: Motion handles layout/drag/exit, CSS handles press/hover/morph,
// and the pointer controller only writes the independent CSS variables below.

export const springs = {
  indicator: { type: 'spring', stiffness: 520, damping: 38, mass: 0.7 },
  card: { type: 'spring', stiffness: 360, damping: 34, mass: 0.9 },
  panel: { type: 'spring', stiffness: 420, damping: 40, mass: 0.8 },
  list: { type: 'spring', stiffness: 480, damping: 38, mass: 0.8 },
  soft: { type: 'spring', stiffness: 260, damping: 28, mass: 0.9 },
};

export const durations = {
  press: 0.08,
  quick: 0.14,
  panel: 0.2,
  toast: 0.24,
};

export const pointer = {
  magneticLimit: 8,
  magneticStrength: 0.22,
  spotlightSize: 360,
};

export const directionVariants = {
  enter: (direction) => ({
    x: direction >= 0 ? 22 : -22,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: { duration: durations.panel, ease: [0.22, 1, 0.36, 1] },
  },
  exit: (direction) => ({
    x: direction >= 0 ? -16 : 16,
    opacity: 0,
    pointerEvents: 'none',
    transition: { duration: 0.12, ease: [0.4, 0, 1, 1] },
  }),
};

export const pageVariants = {
  enter: (direction) => ({
    x: direction >= 0 ? 26 : -26,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
  },
  exit: (direction) => ({
    x: direction >= 0 ? -18 : 18,
    opacity: 0,
    pointerEvents: 'none',
    transition: { duration: 0.13, ease: [0.4, 0, 1, 1] },
  }),
};
