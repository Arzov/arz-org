/** Stable IDs are shared by agent versions, the portrait assets and the 3D wardrobe. */
const styles = ['beanie', 'cat', 'bloom', 'snap', 'onyx', 'orbit', 'dusk'] as const;
export const avatarCatalog = Array.from({ length: 6 }, (_, set) =>
  styles.map(style => ({ id: set ? `${style}-${set}` : style, style, set }))).flat();
