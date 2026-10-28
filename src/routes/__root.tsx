import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Sparkles } from "lucide-react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { eduRivePreloadLinks, warmEduRive } from "../lib/eduRivePreload";

function NotFoundComponent() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 animate-fade-up">
      <div className="glass floating max-w-md rounded-3xl p-8 text-center">
        <div
          className="mx-auto grid h-16 w-16 place-items-center rounded-2xl text-white shadow-lg animate-float-slow"
          style={{ background: "var(--gradient-hero)" }}
          aria-hidden="true"
        >
          <Sparkles className="h-7 w-7" strokeWidth={2.5} />
        </div>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-foreground">Coming Soon</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This feature is currently under development. Check back soon — we're building something
          great for you.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center rounded-2xl px-4 py-2 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:-translate-y-0.5"
            style={{ background: "var(--gradient-button)" }}
          >
            Return to Dashboard
          </Link>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") window.history.back();
            }}
            className="inline-flex items-center justify-center rounded-2xl bg-white/70 px-4 py-2 text-sm font-bold text-foreground/80 hover:text-foreground"
          >
            Go Back
          </button>
        </div>
      </div>
    </main>
  );
}

// The router types a thrown value as `unknown` (anything can be thrown).
function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <main role="alert" className="flex min-h-dvh items-center justify-center px-4 animate-fade-up">
      <div className="glass floating max-w-md rounded-3xl p-8 text-center">
        <div
          className="mx-auto grid h-16 w-16 place-items-center rounded-2xl text-white shadow-lg"
          style={{
            background: "linear-gradient(135deg, var(--streak), var(--destructive))",
          }}
          aria-hidden="true"
        >
          <span className="font-display text-2xl font-extrabold">!</span>
        </div>
        <h1 className="mt-4 font-display text-xl font-extrabold text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-2xl px-4 py-2 text-sm font-bold text-white shadow-lg transition-transform hover:-translate-y-0.5"
            style={{ background: "var(--gradient-button)" }}
          >
            Try again
          </button>
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-2xl bg-white/70 px-4 py-2 text-sm font-bold text-foreground/80 hover:text-foreground"
          >
            Go home
          </Link>
        </div>
      </div>
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Edurance — Learn, Play, Grow" },
      {
        name: "description",
        content:
          "AI-powered EdTech adventure for Grade 7. Interactive lessons, XP, streaks, and playful learning.",
      },
      { property: "og:title", content: "Edurance — Learn, Play, Grow" },
      {
        property: "og:description",
        content: "AI-powered EdTech adventure for Grade 7 students.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Edurance — Learn, Play, Grow" },
      {
        name: "description",
        content:
          "A colorful, AI-powered learning adventure for Grade 7 students. Explore science topics with interactive lessons.",
      },
      {
        property: "og:description",
        content:
          "A colorful, AI-powered learning adventure for Grade 7 students. Explore science topics with interactive lessons.",
      },
      {
        name: "twitter:description",
        content:
          "A colorful, AI-powered learning adventure for Grade 7 students. Explore science topics with interactive lessons.",
      },
      { property: "og:image", content: "/og.png" },
      { name: "twitter:image", content: "/og.png" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      {
        rel: "icon",
        type: "image/png",
        sizes: "128x128",
        href: "/favicon.png?v=cap-only",
      },
      // Edu's live animation: start downloading the Rive file and runtime
      // while the page loads, so Edu is animated as soon as he shows.
      ...eduRivePreloadLinks(),
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

const themeInitScript = `try{var m=localStorage.getItem('theme');var d=m?m==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}`;

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // One-time warm-up of Edu's Rive file and runtime (no-op on the server).
  useEffect(() => warmEduRive(), []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
