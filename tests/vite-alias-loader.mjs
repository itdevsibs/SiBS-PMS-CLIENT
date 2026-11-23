import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const loaderCode = `
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import fs from "node:fs";

const srcRoot = ${JSON.stringify(path.resolve(process.cwd(), "src"))};

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const candidate = path.join(srcRoot, rel);
    const withExt = fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : fs.existsSync(candidate + ".js")
        ? candidate + ".js"
        : fs.existsSync(path.join(candidate, "index.js"))
          ? path.join(candidate, "index.js")
          : candidate;
    return nextResolve(pathToFileURL(withExt).href, context);
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && !path.extname(specifier) && context.parentURL?.startsWith("file:")) {
    const parentDir = path.dirname(fileURLToPath(context.parentURL));
    const candidate = path.resolve(parentDir, specifier);
    if (fs.existsSync(candidate + ".js")) {
      return nextResolve(pathToFileURL(candidate + ".js").href, context);
    }
    if (fs.existsSync(path.join(candidate, "index.js"))) {
      return nextResolve(pathToFileURL(path.join(candidate, "index.js")).href, context);
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.format === "module" && result.source) {
    const text = typeof result.source === "string"
      ? result.source
      : Buffer.from(result.source).toString("utf8");
    if (text.includes("import.meta.env")) {
      return {
        ...result,
        source: text.replace(/import\\.meta\\.env/g, "(import.meta.env || {})"),
      };
    }
  }
  return result;
}
`;

register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString("base64")}`, pathToFileURL("./"));
