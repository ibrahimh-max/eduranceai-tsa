import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedSubjects } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/subjects")({
  component: SubjectsPage,
});

function SubjectsPage() {
  return (
    <AdminLayout title="Subjects" subtitle="Subjects offered across boards and grades.">
      <CrudTable
        idPrefix="s_"
        initialRows={seedSubjects}
        columns={[
          { key: "id", label: "ID" },
          { key: "name", label: "Name" },
          {
            key: "board",
            label: "Board",
            type: "select",
            options: ["CBSE", "ICSE", "IB", "CAIE"],
            filterable: true,
          },
          { key: "grade", label: "Grade", type: "number", filterable: false },
          { key: "chapters", label: "Chapters", type: "number" },
          {
            key: "active",
            label: "Active",
            type: "select",
            options: ["Yes", "No"],
            filterable: true,
          },
        ]}
      />
    </AdminLayout>
  );
}
