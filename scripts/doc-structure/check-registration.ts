import path from "node:path";
import { walkFiles } from "../utils/index.ts";
import type { Finding } from "./finding.ts";
import { docsPagesDir, navFile, readFileOrNull } from "./corpus.ts";

/**
 * Check 5 — nav/index registration: pages ↔ nav.ts agree both ways (learn,
 * reference, plugins, and ui sections); learn content
 * pages also appear in their enumeration page.
 * @returns Findings
 */
export function checkRegistration(): Finding[] {
  const findings: Finding[] = [];
  const nav = readFileOrNull(navFile);
  if (nav === null) {
    findings.push({ file: navFile, message: "nav.ts unreadable" });
    return findings;
  }

  // Flatten nav entries, scoped per section: learn labels, reference slugs,
  // plugin names, headless/ui slugs.
  // Anchor at the navigation export: the file header may carry quoted strings
  // that are not nav data (the NavSection type union), and everything before
  // `reference:` would otherwise read as learn slugs.
  const navDataIdx = nav.indexOf("export const navigation");
  const navData = navDataIdx === -1 ? nav : nav.slice(navDataIdx);
  const referenceIdx = navData.indexOf("reference:");
  const pluginsIdx = navData.indexOf("plugins:");
  const headlessIdx = navData.indexOf("headless:");
  const uiIdx = navData.indexOf("ui:");
  const learnSlice = navData.slice(0, referenceIdx === -1 ? undefined : referenceIdx);
  const learnSlugs = new Set<string>();
  for (const m of learnSlice.matchAll(/"([^"]+)"/g)) learnSlugs.add(m[1]!.toLowerCase());

  const headlessSlugs = new Set<string>();
  if (headlessIdx !== -1) {
    const headlessEnd = uiIdx === -1 ? undefined : uiIdx;
    for (const m of navData.slice(headlessIdx, headlessEnd).matchAll(/"([^"]+)"/g))
      headlessSlugs.add(m[1]!.toLowerCase());
  }

  const uiSlugs = new Set<string>();
  if (uiIdx !== -1) {
    for (const m of navData.slice(uiIdx).matchAll(/"([^"]+)"/g)) uiSlugs.add(m[1]!.toLowerCase());
  }

  const pluginSlugs = new Set<string>();
  const referenceSlugs = new Map<string, Set<string>>();
  if (referenceIdx !== -1) {
    const refSlice = navData.slice(referenceIdx, pluginsIdx === -1 ? undefined : pluginsIdx);
    for (const pkg of refSlice.matchAll(/\{\s*(\w+):\s*\[([^\]]*)\]/g)) {
      const set = new Set<string>();
      // Drop { label, slug } objects from the array text first so only plain-string
      // entries match; their slug joins the set via its own capture.
      const plain = pkg[2]!.replace(/\{[^}]*\}/g, "");
      for (const slug of plain.matchAll(/"([^"]+)"/g)) set.add(slug[1]!.toLowerCase());
      for (const obj of pkg[2]!.matchAll(/slug:\s*"([^"]+)"/g)) set.add(obj[1]!.toLowerCase());
      referenceSlugs.set(pkg[1]!, set);
    }
  }
  if (pluginsIdx !== -1) {
    const pluginsEnd = headlessIdx !== -1 ? headlessIdx : uiIdx !== -1 ? uiIdx : undefined;
    for (const slug of navData.slice(pluginsIdx, pluginsEnd).matchAll(/"([^"]+)"/g))
      pluginSlugs.add(slug[1]!.toLowerCase());
  }

  const learnIndex = readFileOrNull(path.join(docsPagesDir, "learn", "index.mdx")) ?? "";
  const patternsIndex =
    readFileOrNull(path.join(docsPagesDir, "learn", "patterns", "index.mdx")) ?? "";

  const registered = {
    learn: new Set<string>(),
    reference: new Set<string>(),
    plugins: new Set<string>(),
    headless: new Set<string>(),
    ui: new Set<string>(),
  };
  for (const file of walkFiles(docsPagesDir, [".mdx", ".astro"])) {
    const rel = path.relative(docsPagesDir, file).replace(/\.(mdx|astro)$/, "");
    if (rel === "index" || rel.endsWith("/index")) continue;
    const parts = rel.split(path.sep);
    const section = parts[0]!;
    const slug = parts[parts.length - 1]!; // nav registers leaf slugs

    if (section === "learn") {
      registered.learn.add(rel);
      if (!learnSlugs.has(slug)) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
      const enumeration = rel.startsWith("learn/patterns/")
        ? patternsIndex
        : rel === "learn/quick-start"
          ? ""
          : learnIndex;
      const url = `/${rel.split(path.sep).join("/")}`;
      if (
        enumeration &&
        !enumeration.includes(`(${url})`) &&
        !enumeration.includes(`href="${url}"`)
      ) {
        findings.push({
          file,
          message: `page not listed in its enumeration page (${rel.startsWith("learn/patterns/") ? "learn/patterns/index.mdx" : "learn/index.mdx"})`,
        });
      }
    } else if (section === "reference") {
      registered.reference.add(rel);
      const pkg = parts[1]!;
      const entry = referenceSlugs.get(pkg);
      if (entry === undefined || !entry.has(slug)) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
    } else if (section === "headless") {
      registered.headless.add(rel);
      if (!headlessSlugs.has(slug.toLowerCase())) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
    } else if (section === "ui") {
      registered.ui.add(rel);
      if (!uiSlugs.has(slug.toLowerCase())) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
    } else if (section === "plugins") {
      registered.plugins.add(rel);
      if (!pluginSlugs.has(slug)) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
    }
  }

  // Reverse direction: a nav entry with no page is a dead sidebar link.
  for (const slug of learnSlugs) {
    if (["concepts", "patterns", "tutorials"].includes(slug)) continue; // group keys, not pages
    const candidates = [
      `learn/concepts/${slug}`,
      `learn/patterns/${slug}`,
      `learn/tutorials/${slug}`,
      `learn/${slug}`,
    ];
    if (!candidates.some((c) => registered.learn.has(c))) {
      findings.push({ file: navFile, message: `nav.ts learn entry "${slug}" matches no page` });
    }
  }
  for (const [pkg, slugs] of referenceSlugs) {
    for (const slug of slugs) {
      if (!registered.reference.has(`reference/${pkg}/${slug}`)) {
        findings.push({
          file: navFile,
          message: `nav.ts reference entry ${pkg}/${slug} matches no page`,
        });
      }
    }
  }
  for (const slug of headlessSlugs) {
    if (!registered.headless.has(`headless/${slug}`)) {
      findings.push({ file: navFile, message: `nav.ts headless entry "${slug}" matches no page` });
    }
  }
  for (const slug of uiSlugs) {
    if (!registered.ui.has(`ui/${slug}`)) {
      findings.push({ file: navFile, message: `nav.ts ui entry "${slug}" matches no page` });
    }
  }
  for (const slug of pluginSlugs) {
    if (!registered.plugins.has(`plugins/${slug}`)) {
      findings.push({ file: navFile, message: `nav.ts plugins entry "${slug}" matches no page` });
    }
  }
  return findings;
}
