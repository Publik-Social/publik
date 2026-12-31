/**
 * Photos picked on the home page, on their way to the composer. A page can
 * only open the photo picker during a tap, so the home page opens it and the
 * composer collects the files when it mounts.
 */
let waiting: File[] = [];

export function handPhotos(files: File[]): void {
  waiting = files;
}

export function takePhotos(): File[] {
  const files = waiting;
  waiting = [];
  return files;
}
