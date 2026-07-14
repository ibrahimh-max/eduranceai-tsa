import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedStudents } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/students")({
  component: StudentsPage,
});

function StudentsPage() {
  return (
    <AdminLayout title="Students" subtitle="Enrolled learners and their activity.">
      <CrudTable
        idPrefix="u_"
        initialRows={seedStudents}
        searchKeys={["name"]}
        columns={[
          { key: "id", label: "ID" },
          { key: "name", label: "Name" },
          { key: "grade", label: "Grade", type: "number" },
          {
            key: "board",
            label: "Board",
            type: "select",
            options: ["CBSE", "ICSE", "IB", "CAIE"],
            filterable: true,
          },
          { key: "xp", label: "XP", type: "number" },
          { key: "streak", label: "Streak", type: "number" },
          {
            key: "status",
            label: "Status",
            type: "select",
            options: ["Active", "Paused", "Suspended"],
            filterable: true,
          },
        ]}
      />
    </AdminLayout>
  );
}
