import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedTags } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/tags")({
  component: TagsPage,
});

function TagsPage() {
  return (
    <AdminLayout title="Question Tags" subtitle="Reusable tags for classifying questions.">
      <CrudTable
        idPrefix="t_"
        initialRows={seedTags}
        columns={[
          { key: "id", label: "ID" },
          { key: "name", label: "Name" },
          {
            key: "color",
            label: "Color",
            type: "select",
            options: ["mint", "coin", "streak", "xp", "primary"],
            filterable: true,
          },
          { key: "usage", label: "Usage", type: "number" },
        ]}
      />
    </AdminLayout>
  );
}
