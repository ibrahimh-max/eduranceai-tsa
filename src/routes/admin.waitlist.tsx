import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedWaitlist } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/waitlist")({
  component: WaitlistPage,
});

function WaitlistPage() {
  return (
    <AdminLayout
      title="Content Waitlist"
      subtitle="Content requests waiting to be produced or reviewed."
    >
      <CrudTable
        idPrefix="w_"
        initialRows={seedWaitlist}
        searchKeys={["item", "requestedBy"]}
        columns={[
          { key: "id", label: "ID" },
          { key: "item", label: "Item" },
          { key: "requestedBy", label: "Requested By" },
          {
            key: "priority",
            label: "Priority",
            type: "select",
            options: ["Low", "Medium", "High", "Urgent"],
            filterable: true,
          },
          { key: "eta", label: "ETA" },
          {
            key: "status",
            label: "Status",
            type: "select",
            options: ["Queued", "In Progress", "Review", "Done", "Blocked"],
            filterable: true,
          },
        ]}
      />
    </AdminLayout>
  );
}
