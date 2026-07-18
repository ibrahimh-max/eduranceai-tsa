import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin Console — Edurance" },
      {
        name: "description",
        content:
          "Manage boards, grades, subjects, chapters, concepts, questions, lectures, students and reports.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (<AuthGuard><Outlet /></AuthGuard>),
});
