import { describe, expect, it } from "vitest";
import { create, type ReactTestRenderer } from "react-test-renderer";
import { act } from "react";
import { PrintScope } from "./PrintScope";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function render(element: React.ReactElement): ReactTestRenderer {
  let tree: ReactTestRenderer;
  act(() => {
    tree = create(element);
  });
  return tree!;
}

const cssOf = (tree: ReactTestRenderer): string =>
  JSON.stringify(tree.toJSON()).replace(/\\n/g, " ").replace(/\s+/g, " ");

describe("PrintScope", () => {
  it("scopes the print stylesheet to its own id", () => {
    const css = cssOf(
      render(
        <PrintScope id="teacher-share-report">
          <p>content</p>
        </PrintScope>,
      ),
    );
    expect(css).toContain("@media print");
    expect(css).toContain("body * { visibility: hidden !important; }");
    expect(css).toContain("#teacher-share-report, #teacher-share-report * ");
    expect(css).toContain("content");
  });

  it("stays visible on screen by default", () => {
    const tree = render(<PrintScope id="visible-scope">x</PrintScope>);
    expect(cssOf(tree)).not.toContain("@media screen");
    expect(JSON.stringify(tree.toJSON())).not.toContain('"hidden":true');
  });

  it("hides on screen with a media query, never the hidden attribute", () => {
    const tree = render(
      <PrintScope id="hidden-scope" onScreen="hidden">
        x
      </PrintScope>,
    );
    const css = cssOf(tree);
    expect(css).toContain("@media screen { #hidden-scope { display: none; } }");
    expect(css).toContain("#hidden-scope { display: block;");
    // Regression guard: the `hidden` attribute cannot be undone for print.
    // Tailwind preflight's `[hidden] { display: none !important }` sits in
    // @layer base, and layered !important beats unlayered !important at any
    // specificity — using it here made the sheet print blank.
    expect(JSON.stringify(tree.toJSON())).not.toContain('"hidden":true');
    expect(css).not.toContain("display: none !important");
  });

  it("refuses an id that could break out of the stylesheet", () => {
    for (const id of ["a{}b", "x y", "Uppercase", "1leading", "has.dot", ""]) {
      expect(() => render(<PrintScope id={id}>x</PrintScope>)).toThrow(/plain CSS identifier/);
    }
  });

  it("accepts the ids the app actually uses", () => {
    for (const id of ["teacher-share-report", "reading-teacher-share"]) {
      expect(() => render(<PrintScope id={id}>x</PrintScope>)).not.toThrow();
    }
  });
});
