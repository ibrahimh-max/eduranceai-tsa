import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedConcepts } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/concepts")({
  component: ConceptsPage,
});

function ConceptsPage() {
  return (
    <AdminLayout title="Concepts" subtitle="Learning concepts mapped to chapters.">
      <CrudTable
        idPrefix="k_"
        initialRows={seedConcepts}
        columns={[
          { key: "id", label: "ID" },
          { key: "name", label: "Name" },
          { key: "chapter", label: "Chapter" },
          {
            key: "bloom",
            label: "Bloom",
            type: "select",
            options: ["Remember", "Understand", "Apply", "Analyze", "Evaluate", "Create"],
            filterable: true,
          },
          {
            key: "difficulty",
            label: "Difficulty",
            type: "select",
            options: ["Easy", "Medium", "Hard"],
            filterable: true,
          },
          { key: "questions", label: "Questions", type: "number" },
        ]}
      />
    </AdminLayout>
  );
}
