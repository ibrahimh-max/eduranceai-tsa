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

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 animate-fade-up">
      <div className="glass floating max-w-md rounded-3xl p-8 text-center">
        <div
          className="mx-auto grid h-16 w-16 place-items-center rounded-2xl text-white shadow-lg"
          style={{ background: "var(--gradient-hero)" }}
          aria-hidden="true"
        >
          <span className="font-display text-2xl font-extrabold">404</span>
        </div>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-foreground">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center rounded-2xl px-4 py-2 text-sm font-bold text-white shadow-lg transition-transform hover:-translate-y-0.5"
            style={{ background: "var(--gradient-button)" }}
          >
            Go to Dashboard
          </Link>
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-2xl bg-white/70 px-4 py-2 text-sm font-bold text-foreground/80 hover:text-foreground"
          >
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <main
      role="alert"
      className="flex min-h-dvh items-center justify-center px-4 animate-fade-up"
    >
      <div className="glass floating max-w-md rounded-3xl p-8 text-center">
        <div
          className="mx-auto grid h-16 w-16 place-items-center rounded-2xl text-white shadow-lg"
          style={{
            background:
              "linear-gradient(135deg, var(--streak), var(--destructive))",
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
      { name: "description", content: "A colorful, AI-powered learning adventure for Grade 7 students. Explore science topics with interactive lessons." },
      { property: "og:description", content: "A colorful, AI-powered learning adventure for Grade 7 students. Explore science topics with interactive lessons." },
      { name: "twitter:description", content: "A colorful, AI-powered learning adventure for Grade 7 students. Explore science topics with interactive lessons." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/8e0768b5-e4c6-41e6-bffe-42f0282a79df" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/8e0768b5-e4c6-41e6-bffe-42f0282a79df" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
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
    <html lang="en">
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

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
