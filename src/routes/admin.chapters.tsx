import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedChapters } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/chapters")({
  component: ChaptersPage,
});

function ChaptersPage() {
  return (
    <AdminLayout title="Chapters" subtitle="Chapter units grouped by subject and grade.">
      <CrudTable
        idPrefix="c_"
        initialRows={seedChapters}
        columns={[
          { key: "id", label: "ID" },
          { key: "name", label: "Name" },
          {
            key: "subject",
            label: "Subject",
            type: "select",
            options: ["Mathematics", "Science", "English", "Social Studies", "Physics"],
            filterable: true,
          },
          { key: "grade", label: "Grade", type: "number" },
          { key: "concepts", label: "Concepts", type: "number" },
          { key: "order", label: "Order", type: "number" },
        ]}
      />
    </AdminLayout>
  );
}
