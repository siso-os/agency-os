import { useEffect } from 'react';

/** Reads a picture as soon as its message is drawn, and again when it is another one. */
export function usePicture(id: string, picture: boolean, read: () => void): void {
  useEffect(() => { if (picture) read(); }, [id, picture]);
}
