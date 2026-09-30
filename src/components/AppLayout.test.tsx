// The refreshed app shell. Radix's Sheet renders through a DOM portal, which
// react-test-renderer cannot host, so it is replaced with a passthrough here:
// these tests pin what THIS shell puts in each sheet. The real sheet's focus
// trap / Escape / focus-return behaviour is exercised in a browser.

import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  pathname: "/dashboard",
  navigate: vi.fn(),
  logout: vi.fn(async () => {}),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => string }) =>
    select({ location: { pathname: mocks.pathname } }),
  useNavigate: () => mocks.navigate,
}));
vi.mock("@/modules/auth/AuthGuard", () => ({
  AuthGuard: ({ children }: { children: ReactNode }) => <div data-guard="auth">{children}</div>,
}));
vi.mock("@/modules/auth/session", () => ({
  useSession: () => ({
    user: { parentName: "Priya", email: "priya@example.test", verified: true },
    onboarding: { profile: { name: "Aarav", avatar: "🦊" } },
    onboardingComplete: true,
    hydrating: false,
  }),
  session: { logout: mocks.logout },
}));
vi.mock("@/modules/notifications/NotificationBell", () => ({
  NotificationBell: () => <button type="button" aria-label="Notifications" />,
}));
vi.mock("@/components/brand/BrandPrimitives", () => ({
  BrandLogo: ({ className }: { className?: string }) => (
    <img alt="Edurance AI" src="/edurance-official-logo.png" className={className} />
  ),
}));
vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <>{children}</> : null,
  SheetContent: ({ children }: { children: ReactNode }) => <div role="dialog">{children}</div>,
  SheetTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));

import { AppLayout } from "./AppLayout";
import { NAV_GROUPS } from "./appNav";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  mocks.pathname = "/dashboard";
  mocks.navigate.mockClear();
  mocks.logout.mockClear();
});

function mount(pathname = "/dashboard", page: ReactNode = <h1>Page content</h1>) {
  mocks.pathname = pathname;
  let root!: ReactTestRenderer;
  act(() => {
    root = create(<AppLayout>{page}</AppLayout>);
  });
  return root.root;
}

const text = (n: ReactTestInstance): string =>
  n.children.map((c) => (typeof c === "string" ? c : text(c))).join("");
const nav = (root: ReactTestInstance, label: string) =>
  root.find((n) => n.type === "nav" && n.props["aria-label"] === label);
const hrefs = (n: ReactTestInstance) => n.findAllByType("a").map((a) => a.props.href);
const dialog = (root: ReactTestInstance) => root.findAll((n) => n.props.role === "dialog");
const tabButton = (root: ReactTestInstance, label: string) =>
  nav(root, "Primary")
    .findAllByType("button")
    .find((b) => text(b) === label)!;
const openTab = (root: ReactTestInstance, label: string) =>
  act(() => tabButton(root, label).props.onClick({ currentTarget: {} }));

describe("protected pages inside the refreshed shell", () => {
  it.each(["/dashboard", "/diagnostic", "/parent", "/roadmap", "/queue", "/report"])(
    "%s renders its own content inside the auth guard and main landmark",
    (pathname) => {
      const root = mount(pathname, <h1>{`Content for ${pathname}`}</h1>);
      const main = root.find((n) => n.type === "main");
      expect(main.props.id).toBe("main-content");
      const guard = main.find((n) => n.props["data-guard"] === "auth");
      expect(text(guard)).toBe(`Content for ${pathname}`);
    },
  );

  it("renders the official logo, not a sparkle tile, linking home", () => {
    const root = mount();
    const header = root.findByType("header");
    const logo = header.findByType("img");
    expect(logo.props.alt).toBe("Edurance AI");
    expect(logo.props.src).toBe("/edurance-official-logo.png");
    const home = header.findAllByType("a")[0];
    expect(home.props.href).toBe("/dashboard");
  });

  it("keeps notifications and the account control in the header", () => {
    const header = mount().findByType("header");
    const labels = header.findAllByType("button").map((b) => b.props["aria-label"]);
    expect(labels).toEqual(expect.arrayContaining(["Notifications", "Account — Aarav"]));
  });
});

describe("desktop grouped navigation", () => {
  it("groups the same eight destinations into Learn, Plan and Family", () => {
    const groups = nav(mount(), "Sections").children.filter(
      (c): c is ReactTestInstance => typeof c !== "string",
    );
    // Each group is <div>{label}<ul>{links}</ul></div>; the label is its first child.
    expect(groups.map((g) => text(g.children[0] as ReactTestInstance))).toEqual([
      "Learn",
      "Plan",
      "Family",
    ]);
    expect(groups.map((g) => hrefs(g))).toEqual([
      ["/dashboard", "/reading", "/writing", "/math"],
      ["/diagnostic", "/roadmap", "/queue"],
      ["/parent"],
    ]);
  });

  it("keeps the established route labels", () => {
    const labelOf = (to: string) =>
      NAV_GROUPS.flatMap((g) => g.items).find((i) => i.to === to)?.label;
    expect(labelOf("/queue")).toBe("Roadmap");
    expect(labelOf("/roadmap")).toBe("Next Up");
    expect(labelOf("/math")).toBe("Numbers");
  });

  it("marks only the current page", () => {
    const sections = nav(mount("/reading"), "Sections");
    const current = sections.findAllByType("a").filter((a) => a.props["aria-current"] === "page");
    expect(current.map((a) => a.props.href)).toEqual(["/reading"]);
  });
});

describe("mobile navigation", () => {
  it("shows four top-level tabs, not eight crowded destinations", () => {
    const primary = nav(mount(), "Primary");
    const tabs = primary.findAllByType("li");
    expect(tabs).toHaveLength(4);
    expect(tabs.map((t) => text(t))).toEqual(["Home", "Learn", "Plan", "More"]);
    // Only Home is a direct link; the rest open a sheet.
    expect(hrefs(primary)).toEqual(["/dashboard"]);
    for (const label of ["Learn", "Plan", "More"]) {
      expect(tabButton(mount(), label).props["aria-haspopup"]).toBe("dialog");
    }
  });

  it("keeps Reading, Writing and Numbers one sheet away under Learn", () => {
    const root = mount();
    expect(dialog(root)).toHaveLength(0);
    openTab(root, "Learn");
    const [sheet] = dialog(root);
    expect(text(sheet.findByType("h2"))).toBe("Learn");
    expect(hrefs(sheet)).toEqual(["/reading", "/writing", "/math"]);
    expect(tabButton(root, "Learn").props["aria-expanded"]).toBe(true);
  });

  it("puts the planning routes under Plan", () => {
    const root = mount();
    openTab(root, "Plan");
    expect(hrefs(dialog(root)[0])).toEqual(["/diagnostic", "/roadmap", "/queue"]);
  });

  it("exposes Parents and log out under More", () => {
    const root = mount();
    openTab(root, "More");
    const [sheet] = dialog(root);
    expect(hrefs(sheet)).toEqual(["/parent"]);
    expect(text(sheet)).toContain("Signed in as Priya");
    expect(sheet.findAllByType("button").map((b) => text(b))).toContain("Log out");
  });

  it("logs out from the More sheet the same way as the desktop menu", async () => {
    const root = mount();
    openTab(root, "More");
    const logout = dialog(root)[0]
      .findAllByType("button")
      .find((b) => text(b) === "Log out")!;
    await act(async () => {
      await logout.props.onClick();
    });
    expect(mocks.logout).toHaveBeenCalledOnce();
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/login", replace: true });
  });

  it("marks the tab that contains the current route", () => {
    const root = mount("/writing");
    const home = nav(root, "Primary").findAllByType("a")[0];
    expect(home.props["aria-current"]).toBeUndefined();
    expect(tabButton(root, "Learn").props.className).toContain("brand-primary-on-light");
  });
});
