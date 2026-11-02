// Where "The learning lab" on the landing page goes: the Play Lab app, which
// is a separate deployment rather than a section of this page. Set
// VITE_PLAYLAB_URL to point a build at another Play Lab (a staging one, say);
// without it every build uses the live URL.
export const PLAYLAB_URL =
  (import.meta.env.VITE_PLAYLAB_URL as string | undefined)?.trim() || "https://playlab.edurance.in";
