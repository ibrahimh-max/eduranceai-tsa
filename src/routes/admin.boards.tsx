import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedBoards } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/boards")({
  component: BoardsPage,
});

function BoardsPage() {
  return (
    <AdminLayout title="Boards" subtitle="Curriculum boards supported on Edurance.">
      <CrudTable
        idPrefix="b_"
        initialRows={seedBoards}
        columns={[
          { key: "id", label: "ID" },
          { key: "code", label: "Code" },
          { key: "name", label: "Name" },
          {
            key: "country",
            label: "Country",
            type: "select",
            options: ["India", "Global", "USA", "UK", "UAE"],
            filterable: true,
          },
          { key: "grades", label: "Grades", type: "number" },
        ]}
      />
    </AdminLayout>
  );
}
