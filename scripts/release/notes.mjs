// Prints the notes of the release a tag names, from the package's CHANGELOG.md, and fails when the tag, the version and the
// changelog don't agree: `node scripts/release/notes.mjs core-v0.3.0`
import { readNotes, readTag } from "./packages.mjs";

const { folder, manifest } = readTag(process.argv[2] ?? "");

console.log(readNotes(folder, manifest.version));
