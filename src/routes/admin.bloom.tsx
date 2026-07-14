import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedBloom } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/bloom")({
  component: BloomPage,
});

function BloomPage() {
  return (
    <AdminLayout title="Bloom Levels" subtitle="Bloom's taxonomy levels used across the question bank.">
      <CrudTable
        idPrefix="bl_"
        initialRows={seedBloom}
        columns={[
          { key: "id", label: "ID" },
          {
            key: "level",
            label: "Level",
            type: "select",
            options: ["Remember", "Understand", "Apply", "Analyze", "Evaluate", "Create"],
            filterable: true,
          },
          { key: "order", label: "Order", type: "number" },
          { key: "description", label: "Description" },
          { key: "weightage", label: "Weightage %", type: "number" },
        ]}
      />
    </AdminLayout>
  );
}
