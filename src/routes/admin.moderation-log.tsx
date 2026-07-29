import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedModerationLog } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/moderation-log")({
  component: ModerationLogPage,
});

function ModerationLogPage() {
  return (
    <AdminLayout
      title="Moderation Log"
      subtitle="Content rejected by the AI teaching moderation gate — lesson generation and doubt answers, both directions."
    >
      <CrudTable
        idPrefix="ml_"
        initialRows={seedModerationLog}
        searchKeys={["concept", "detail"]}
        columns={[
          { key: "id", label: "ID" },
          { key: "timestamp", label: "When" },
          {
            key: "source",
            label: "Source",
            type: "select",
            options: ["lesson", "doubt_output", "doubt_input"],
            filterable: true,
          },
          { key: "reason", label: "Reason", hint: "Which moderation rule triggered" },
          {
            key: "priority",
            label: "Priority",
            type: "select",
            options: ["Normal", "High"],
            filterable: true,
          },
          { key: "concept", label: "Concept" },
          { key: "detail", label: "Detail" },
        ]}
      />
    </AdminLayout>
  );
}
