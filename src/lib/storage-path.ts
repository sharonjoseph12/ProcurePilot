import fs from "node:fs";
import path from "node:path";

export function isWithin(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== "" && relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** Resolve an existing regular file, rejecting symlinks beneath the root. */
export function resolveStorageFile(root: string, target: string): string {
  const absoluteRoot = path.resolve(root);
  const absoluteTarget = path.resolve(target);
  if (!isWithin(absoluteRoot, absoluteTarget)) {
    throw new Error("File is outside the storage root");
  }
  const relative = path.relative(absoluteRoot, absoluteTarget);
  const physicalTarget = path.join(fs.realpathSync(absoluteRoot), relative);
  if (fs.realpathSync(absoluteTarget) !== physicalTarget ||
      !fs.lstatSync(absoluteTarget).isFile()) {
    throw new Error("Invalid storage file");
  }
  return physicalTarget;
}
