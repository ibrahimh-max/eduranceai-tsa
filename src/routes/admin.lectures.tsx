import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedLectures } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/lectures")({
  component: LecturesPage,
});

function LecturesPage() {
  return (
    <AdminLayout title="Lectures" subtitle="Video and voice lectures mapped to concepts.">
      <CrudTable
        idPrefix="l_"
        initialRows={seedLectures}
        searchKeys={["title", "concept"]}
        columns={[
          { key: "id", label: "ID" },
          { key: "title", label: "Title" },
          { key: "concept", label: "Concept" },
          { key: "duration", label: "Duration" },
          {
            key: "status",
            label: "Status",
            type: "select",
            options: ["Draft", "Review", "Published", "Archived"],
            filterable: true,
          },
          { key: "views", label: "Views", type: "number" },
        ]}
      />
    </AdminLayout>
  );
}
