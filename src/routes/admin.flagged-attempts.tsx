import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedFlaggedAttempts } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/flagged-attempts")({
  component: FlaggedAttemptsPage,
});

function FlaggedAttemptsPage() {
  return (
    <AdminLayout
      title="Flagged Attempts"
      subtitle="Diagnostic attempts rejected or marked suspect by the speed-run validator."
    >
      <CrudTable
        idPrefix="fa_"
        initialRows={seedFlaggedAttempts}
        searchKeys={["student"]}
        columns={[
          { key: "id", label: "ID" },
          { key: "student", label: "Student" },
          { key: "submittedAt", label: "Submitted", hint: "When the attempt was submitted" },
          { key: "activeTime", label: "Active Time", hint: "Engagement time, not wall-clock" },
          { key: "suspectCount", label: "Suspect Qs", type: "number" },
          { key: "totalQuestions", label: "Total Qs", type: "number" },
          {
            key: "status",
            label: "Status",
            type: "select",
            options: ["Invalid — Speed Run", "Suspect — Needs Review"],
            filterable: true,
          },
        ]}
      />
    </AdminLayout>
  );
}
