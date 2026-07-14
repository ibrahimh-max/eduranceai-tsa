import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedReports } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/reports")({
  component: ReportsPage,
});

function ReportsPage() {
  return (
    <AdminLayout title="Reports" subtitle="Generated reports across cohorts.">
      <CrudTable
        idPrefix="r_"
        initialRows={seedReports}
        searchKeys={["name"]}
        columns={[
          { key: "id", label: "ID" },
          { key: "name", label: "Name" },
          {
            key: "type",
            label: "Type",
            type: "select",
            options: ["Weekly", "Diagnostic", "Assessment", "Parent", "Custom"],
            filterable: true,
          },
          { key: "generated", label: "Generated" },
          { key: "recipients", label: "Recipients", type: "number" },
          {
            key: "status",
            label: "Status",
            type: "select",
            options: ["Draft", "Queued", "Sent", "Failed"],
            filterable: true,
          },
        ]}
      />
    </AdminLayout>
  );
}
