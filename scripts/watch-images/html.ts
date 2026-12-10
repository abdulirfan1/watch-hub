import { parse, parseFragment, type DefaultTreeAdapterMap } from "parse5";

export type HtmlNode = DefaultTreeAdapterMap["node"];
export type HtmlElement = DefaultTreeAdapterMap["element"];

export const attr = (element: HtmlElement, name: string) => element.attrs.find((item) => item.name === name)?.value;
export function textOf(node: HtmlNode): string {
  if ("value" in node) return node.value;
  if ("tagName" in node && ["script", "style", "noscript"].includes(node.tagName)) return "";
  return "childNodes" in node ? node.childNodes.map(textOf).join(" ") : "";
}
export const clean = (value?: string) => textOf(parseFragment(value ?? "")).replace(/\s+/g, " ").trim();

export function elements(node: HtmlNode, predicate: (element: HtmlElement) => boolean): HtmlElement[] {
  const current = "tagName" in node && predicate(node) ? [node] : [];
  return "childNodes" in node ? current.concat(node.childNodes.flatMap((child) => elements(child, predicate))) : current;
}

export const htmlDocument = (value: string) => parse(value);
