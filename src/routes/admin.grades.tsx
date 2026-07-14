import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedGrades } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/grades")({
  component: GradesPage,
});

function GradesPage() {
  return (
    <AdminLayout title="Grades" subtitle="Grade levels enabled per board.">
      <CrudTable
        idPrefix="g_"
        initialRows={seedGrades}
        columns={[
          { key: "id", label: "ID" },
          {
            key: "board",
            label: "Board",
            type: "select",
            options: ["CBSE", "ICSE", "IB", "CAIE", "STATE-MH"],
            filterable: true,
          },
          { key: "grade", label: "Grade", type: "number" },
          { key: "subjects", label: "Subjects", type: "number" },
          { key: "students", label: "Students", type: "number" },
        ]}
      />
    </AdminLayout>
  );
}
