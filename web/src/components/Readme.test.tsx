import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { onGitHub, Readme } from "./Readme";

const render = (text: string) => renderToStaticMarkup(<Readme repo="a/b" text={text} />);

it("keeps a README's harmless HTML and drops what could run", () => {
  const html = render(
    [
      '<h1 align="center">Title</h1>',
      "<script>alert(1)</script>",
      '<img src="x.png" onerror="alert(2)">',
      '<a href="javascript:alert(3)">link</a>',
      '<iframe src="https://evil.example"></iframe>',
      '<p style="position:fixed">text</p>',
      "[bad](javascript:alert(4))",
      "<style>body{display:none}</style>",
      '<form action="https://evil.example"><input name="password"></form>',
    ].join("\n\n"),
  );
  expect(html).toContain('<h1 align="center">Title</h1>');
  expect(html).toContain("text");
  expect(html).not.toMatch(/<script|<style|<iframe|<form|onerror|javascript:|position:fixed|evil\.example/i);
});

it("renders GitHub Markdown", () => {
  expect(render("| a | b |\n|---|---|\n| 1 | 2 |")).toContain("<td>1</td>");
  expect(render("**bold**")).toContain("<strong>bold</strong>");
});

it("points relative addresses at the repo on GitHub", () => {
  expect(onGitHub("a/b", "./docs/x.png", "src")).toBe("https://raw.githubusercontent.com/a/b/HEAD/docs/x.png");
  expect(onGitHub("a/b", "/LICENSE", "href")).toBe("https://github.com/a/b/blob/HEAD/LICENSE");
  expect(onGitHub("a/b", "#usage", "href")).toBe("https://github.com/a/b#usage");
  expect(onGitHub("a/b", "https://example.com", "href")).toBe("https://example.com");
  expect(onGitHub("a/b", "JavaScript:alert(1)", "href")).toBeUndefined();
  expect(onGitHub("a/b", "data:text/html,x", "href")).toBeUndefined();
});
