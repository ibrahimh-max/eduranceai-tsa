import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/modules/admin/AdminLayout";
import { CrudTable } from "@/modules/admin/CrudTable";
import { seedQuestions } from "@/modules/admin/data";

export const Route = createFileRoute("/admin/questions")({
  component: QuestionsPage,
});

function QuestionsPage() {
  return (
    <AdminLayout title="Questions" subtitle="Question bank across concepts.">
      <CrudTable
        idPrefix="q_"
        initialRows={seedQuestions}
        searchKeys={["stem", "concept"]}
        columns={[
          { key: "id", label: "ID" },
          { key: "stem", label: "Question", hint: "The prompt shown to students" },
          {
            key: "type",
            label: "Type",
            type: "select",
            options: ["MCQ", "T/F", "Short", "Long", "Match", "Sort", "Image"],
            filterable: true,
          },
          { key: "concept", label: "Concept" },
          {
            key: "bloom",
            label: "Bloom",
            type: "select",
            options: ["Remember", "Understand", "Apply", "Analyze", "Evaluate", "Create"],
            filterable: true,
          },
          {
            key: "difficulty",
            label: "Difficulty",
            type: "select",
            options: ["Easy", "Medium", "Hard"],
            filterable: true,
          },
        ]}
      />
    </AdminLayout>
  );
}
