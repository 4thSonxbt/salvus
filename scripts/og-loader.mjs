// Workaround for a @vercel/og bundle bug on Windows: the compiled
// index.node.js calls fileURLToPath(join(import.meta.url, "../file")),
// but path.join string-mangles the file URL, so every call throws
// "Invalid URL". This loader hook rewrites those three calls to resolve
// against the bundle's own absolute directory instead.
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const TARGET_PATH = fileURLToPath(
  new URL(
    "../node_modules/next/dist/compiled/@vercel/og/index.node.js",
    import.meta.url
  )
);
const TARGET = TARGET_PATH.replaceAll("\\", "/");
const TARGET_DIR = TARGET.slice(0, TARGET.lastIndexOf("/") + 1);

const BREAKING =
  /fileURLToPath\(join\(import\.meta\.url, (\x27[^\x27]+\x27|\x22[^\x22]+\x22)\)\)/g;

export async function load(url, context, nextLoad) {
  if (url.startsWith("file://") && fileURLToPath(url).replaceAll("\\", "/") === TARGET) {
    const source = readFileSync(fileURLToPath(url), "utf8");
    const base = JSON.stringify(pathToFileURL(TARGET_DIR + "x").href);
    const fixed = source.replace(BREAKING, (_m, quoted) => {
      // The bundle's "../file" args assume import.meta.url is a file path;
      // as a real URL base it would climb one level too high, and the assets
      // sit beside the bundle, so drop the leading "../".
      const rel = quoted.replace(/^(\x27|\x22)\.\.\/(.*)\1$/, "$1$2$1");
      return `fileURLToPath(new URL(${rel}, ${base}))`;
    });
    return { format: "module", source: fixed, shortCircuit: true };
  }
  return nextLoad(url, context);
}