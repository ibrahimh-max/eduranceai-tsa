// Parent-friendly concept dictionary.
//
// Maps internal concept slugs (from the question bank) to a friendly display
// name, subject, a one-line explanation a parent can understand, and a skill category.
//
// This is a presentation-layer helper only. It never mutates any diagnostic
// or MRI data — callers translate slugs at render time.
//
// The raw data lives in conceptDictionaryData.ts (no imports of its own) so
// moderation.ts can also read it as the real-concept-namespace source of
// truth for its hallucinated-concept check, without an import cycle back
// through this file's use of moderateText().

import { moderateText } from "../shared/moderation";
import { DICTIONARY, type ConceptInfo, type ConceptSubject } from "./conceptDictionaryData";

export type { ConceptSubject, ConceptInfo };

export const SKILL_CATEGORY_NAMES: Record<string, string> = {
  number_sense: "Number Sense",
  algebraic_thinking: "Algebraic Thinking",
  spatial_and_geometry: "Spatial & Geometric Reasoning",
  measurement_and_mensuration: "Measurement & Mensuration",
  data_and_statistics: "Data & Statistics",
  mechanics: "Mechanics",
  energy_and_forces: "Energy & Forces",
  matter_and_materials: "Matter & Materials",
  life_sciences: "Life Sciences",
  earth_and_environment: "Earth & Environmental Sciences",
  systems_and_processes: "Systems and Processes",
  society_and_community: "Society & Community",
  culture_and_heritage: "Culture & Heritage",
  geography_and_environment: "Geography & Environment",
  history_and_civilization: "History & Civilization",
};

export function getSkillCategoryName(categoryKey: string): string {
  if (SKILL_CATEGORY_NAMES[categoryKey]) return SKILL_CATEGORY_NAMES[categoryKey];
  return categoryKey
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function cleanConceptNameForSentence(rawName: string): string {
  let cleaned = rawName.trim();
  cleaned = cleaned.replace(/^(Working with|Introduction to|Understanding|How|Basic|Parts of a|Components of|Reflection of|Adding & Subtracting)\s+/i, "");
  cleaned = cleaned.replace(/^Governments Work$/i, "Government");
  cleaned = cleaned.replace(/^Fraction Operations$/i, "Fractions");
  cleaned = cleaned.replace(/^Decimal Operations$/i, "Decimals");
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function titleCaseFallback(slug: string): string {
  return slug
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function subjectFromId(subjectId?: string): ConceptSubject {
  const s = (subjectId ?? "").toLowerCase();
  if (s.includes("math")) return "Mathematics";
  if (s.includes("physical")) return "Physical Science";
  if (s.includes("bio")) return "Biological Science";
  if (s.includes("social")) return "Social Studies";
  return "General";
}

function defaultSkillCategory(subjectId?: string): string {
  const s = (subjectId ?? "").toLowerCase();
  if (s.includes("math")) return "number_sense";
  if (s.includes("physical")) return "mechanics";
  if (s.includes("bio")) return "life_sciences";
  if (s.includes("social")) return "systems_and_processes";
  return "general_concepts";
}

export function getConceptInfo(slug: string, subjectId?: string): ConceptInfo {
  const key = (slug ?? "").toLowerCase().trim();
  const hit = DICTIONARY[key];
  const info = hit
    ? { ...hit }
    : {
        name: titleCaseFallback(slug || "This Concept"),
        subject: subjectFromId(subjectId),
        description: "A key skill for this year's learning.",
        skill_category: defaultSkillCategory(subjectId),
      };

  // Moderate the name and description!
  if (!moderateText(info.name)) {
    info.name = "Learning Concept";
  }
  if (!moderateText(info.description)) {
    info.description = "Educational topic for this grade level.";
  }

  return info;
}

export function friendlyConceptName(slug: string, subjectId?: string): string {
  return getConceptInfo(slug, subjectId).name;
}
