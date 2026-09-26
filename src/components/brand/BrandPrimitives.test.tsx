import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, expect, it } from "vitest";
import { BrandInput, BrandSelectableCard } from "./BrandPrimitives";

function render(element: React.ReactElement): ReactTestRenderer {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(element);
  });
  return renderer;
}

describe("Brand form primitives", () => {
  it("associates every visible input label with its control", () => {
    const tree = render(
      <BrandInput id="parent-email" label="Email address" value="" onChange={() => {}} />,
    );
    expect(tree.root.findByType("label").props.htmlFor).toBe("parent-email");
    expect(tree.root.findByType("input").props.id).toBe("parent-email");
  });

  it("exposes option selection state to assistive technology", () => {
    const tree = render(
      <BrandSelectableCard active onClick={() => {}} title="High school" description="Grades 9–10" />,
    );
    expect(tree.root.findByType("button").props["aria-pressed"]).toBe(true);
  });
});
