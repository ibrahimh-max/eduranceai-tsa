// Parent-friendly concept dictionary.
//
// Maps internal concept slugs (from the question bank) to a friendly display
// name, subject, a one-line explanation a parent can understand, and a skill category.
//
// This is a presentation-layer helper only. It never mutates any diagnostic
// or MRI data — callers translate slugs at render time.

import { moderateText } from "../shared/moderation";

export type ConceptSubject = "Mathematics" | "Science" | "Social Studies" | "General";

export interface ConceptInfo {
  name: string;
  subject: ConceptSubject;
  description: string;
  skill_category: string;
}

const DICTIONARY: Record<string, ConceptInfo> = {
  // ---------- Mathematics ----------
  addition_subtraction: { name: "Adding & Subtracting Numbers", subject: "Mathematics", description: "Core arithmetic that every later math skill builds on.", skill_category: "number_sense" },
  multiplication_division: { name: "Multiplication & Division", subject: "Mathematics", description: "Times tables and sharing — the foundation for algebra and problem solving.", skill_category: "number_sense" },
  multiplication_tables: { name: "Times Tables", subject: "Mathematics", description: "Fast recall of multiplication facts speeds up every math task.", skill_category: "number_sense" },
  number_sense: { name: "Understanding Numbers", subject: "Mathematics", description: "Reading, comparing and using numbers with confidence.", skill_category: "number_sense" },
  number_systems: { name: "Number Systems", subject: "Mathematics", description: "How different families of numbers work together.", skill_category: "number_sense" },
  place_value: { name: "Place Value", subject: "Mathematics", description: "Knowing what each digit in a number means (ones, tens, hundreds).", skill_category: "number_sense" },
  fractions: { name: "Working with Fractions", subject: "Mathematics", description: "Understanding parts of a whole — essential for everyday math.", skill_category: "number_sense" },
  fractions_basic: { name: "Introduction to Fractions", subject: "Mathematics", description: "First steps in reading and comparing fractions.", skill_category: "number_sense" },
  fractions_operations: { name: "Adding & Subtracting Fractions", subject: "Mathematics", description: "Combining fractions to solve real problems.", skill_category: "number_sense" },
  fraction_operations: { name: "Fraction Operations", subject: "Mathematics", description: "Adding, subtracting, multiplying and dividing fractions.", skill_category: "number_sense" },
  decimals: { name: "Decimals", subject: "Mathematics", description: "Numbers with points — used in money and measurement.", skill_category: "number_sense" },
  decimal_operations: { name: "Working with Decimals", subject: "Mathematics", description: "Doing math with decimal numbers.", skill_category: "number_sense" },
  percentage: { name: "Percentages", subject: "Mathematics", description: "Understanding parts out of 100 — used in shopping and scores.", skill_category: "number_sense" },
  percentage_intro: { name: "Introduction to Percentages", subject: "Mathematics", description: "First lessons on how percentages describe amounts.", skill_category: "number_sense" },
  integers: { name: "Positive & Negative Numbers", subject: "Mathematics", description: "Working with numbers below and above zero.", skill_category: "number_sense" },
  rational_numbers: { name: "Rational Numbers", subject: "Mathematics", description: "Numbers that can be written as fractions.", skill_category: "number_sense" },
  real_numbers: { name: "Real Numbers", subject: "Mathematics", description: "The full number line, from fractions to decimals to roots.", skill_category: "number_sense" },
  exponents: { name: "Powers & Exponents", subject: "Mathematics", description: "A short way of writing repeated multiplication.", skill_category: "number_sense" },
  lcm_hcf: { name: "LCM & HCF", subject: "Mathematics", description: "Finding common multiples and factors — key for fractions.", skill_category: "number_sense" },
  ratio_basics: { name: "Ratios", subject: "Mathematics", description: "Comparing quantities to each other.", skill_category: "number_sense" },
  algebra_basics: { name: "Algebra Basics", subject: "Mathematics", description: "Using letters to stand for numbers in equations.", skill_category: "algebraic_thinking" },
  algebra_intro: { name: "Introduction to Algebra", subject: "Mathematics", description: "First steps into equations and unknowns.", skill_category: "algebraic_thinking" },
  basic_algebra: { name: "Basic Algebra", subject: "Mathematics", description: "Simple equations with one unknown.", skill_category: "algebraic_thinking" },
  algebraic_expressions: { name: "Algebraic Expressions", subject: "Mathematics", description: "Reading and simplifying expressions with variables.", skill_category: "algebraic_thinking" },
  simple_equations: { name: "Simple Equations", subject: "Mathematics", description: "Solving for an unknown in a one-step equation.", skill_category: "algebraic_thinking" },
  linear_equations: { name: "Linear Equations", subject: "Mathematics", description: "Equations that make a straight line when drawn.", skill_category: "algebraic_thinking" },
  quadratic_equations: { name: "Quadratic Equations", subject: "Mathematics", description: "Equations with squared variables — used in physics and design.", skill_category: "algebraic_thinking" },
  polynomials: { name: "Polynomials", subject: "Mathematics", description: "Expressions with many terms and powers.", skill_category: "algebraic_thinking" },
  arithmetic_progressions: { name: "Arithmetic Progressions", subject: "Mathematics", description: "Number patterns that grow by the same step each time.", skill_category: "algebraic_thinking" },
  coordinate_geometry: { name: "Coordinate Geometry", subject: "Mathematics", description: "Locating points on a grid to draw shapes and lines.", skill_category: "spatial_and_geometry" },
  geometry_basic: { name: "Basic Geometry", subject: "Mathematics", description: "Understanding lines, angles and simple shapes.", skill_category: "spatial_and_geometry" },
  geometry_basics: { name: "Basic Geometry", subject: "Mathematics", description: "Understanding lines, angles and simple shapes.", skill_category: "spatial_and_geometry" },
  basic_geometry: { name: "Basic Geometry", subject: "Mathematics", description: "Understanding lines, angles and simple shapes.", skill_category: "spatial_and_geometry" },
  basic_shapes: { name: "Shapes", subject: "Mathematics", description: "Recognising squares, circles, triangles and other shapes.", skill_category: "spatial_and_geometry" },
  lines_angles: { name: "Lines & Angles", subject: "Mathematics", description: "How lines meet and the angles they make.", skill_category: "spatial_and_geometry" },
  triangles: { name: "Triangles", subject: "Mathematics", description: "Types of triangles and how their sides and angles relate.", skill_category: "spatial_and_geometry" },
  quadrilaterals: { name: "Four-sided Shapes", subject: "Mathematics", description: "Squares, rectangles and other four-sided shapes.", skill_category: "spatial_and_geometry" },
  circles: { name: "Circles", subject: "Mathematics", description: "Understanding circles, radius, diameter and circumference.", skill_category: "spatial_and_geometry" },
  perimeter: { name: "Perimeter", subject: "Mathematics", description: "Measuring the distance around a shape.", skill_category: "measurement_and_mensuration" },
  area: { name: "Area", subject: "Mathematics", description: "Measuring the space inside a shape.", skill_category: "measurement_and_mensuration" },
  perimeter_area: { name: "Perimeter & Area", subject: "Mathematics", description: "Measuring around and inside shapes.", skill_category: "measurement_and_mensuration" },
  mensuration: { name: "Mensuration", subject: "Mathematics", description: "Measuring lengths, areas and volumes of shapes.", skill_category: "measurement_and_mensuration" },
  mensuration_basics: { name: "Introduction to Mensuration", subject: "Mathematics", description: "First lessons on measuring shapes.", skill_category: "measurement_and_mensuration" },
  measurement: { name: "Measurement", subject: "Mathematics", description: "Using units to measure length, weight, and time.", skill_category: "measurement_and_mensuration" },
  data_handling: { name: "Reading Charts & Data", subject: "Mathematics", description: "Understanding tables, bar graphs and pictographs.", skill_category: "data_and_statistics" },
  statistics: { name: "Statistics", subject: "Mathematics", description: "Finding averages and patterns in data.", skill_category: "data_and_statistics" },
  trigonometry: { name: "Trigonometry", subject: "Mathematics", description: "The math of angles and triangles — used in engineering and science.", skill_category: "spatial_and_geometry" },
  simple_word_problems: { name: "Word Problems", subject: "Mathematics", description: "Turning everyday situations into math.", skill_category: "algebraic_thinking" },

  // ---------- Science ----------
  living_nonliving: { name: "Living & Non-living Things", subject: "Science", description: "Telling apart things that are alive from those that are not.", skill_category: "life_sciences" },
  living_organisms: { name: "Living Organisms", subject: "Science", description: "How living things grow, breathe and reproduce.", skill_category: "life_sciences" },
  plant_basics: { name: "Plants Around Us", subject: "Science", description: "Basic features and importance of plants.", skill_category: "life_sciences" },
  plants_basic: { name: "Plants Around Us", subject: "Science", description: "Basic features and importance of plants.", skill_category: "life_sciences" },
  plant_parts: { name: "Parts of a Plant", subject: "Science", description: "Roots, stems, leaves and flowers, and what each does.", skill_category: "life_sciences" },
  plant_life: { name: "Plant Life", subject: "Science", description: "How plants grow and interact with their environment.", skill_category: "life_sciences" },
  plant_adaptation: { name: "How Plants Adapt", subject: "Science", description: "Ways plants survive in different climates and habitats.", skill_category: "life_sciences" },
  nutrition_plants: { name: "How Plants Make Food", subject: "Science", description: "Photosynthesis — how plants use sunlight to feed themselves.", skill_category: "life_sciences" },
  animal_basics: { name: "Animals Around Us", subject: "Science", description: "Basic features and importance of animals.", skill_category: "life_sciences" },
  animal_life: { name: "Animal Life", subject: "Science", description: "How animals live, move and survive.", skill_category: "life_sciences" },
  animal_classification: { name: "Grouping Animals", subject: "Science", description: "Sorting animals into mammals, birds, fish, reptiles and more.", skill_category: "life_sciences" },
  nutrition_animals: { name: "How Animals Eat & Digest", subject: "Science", description: "How animals get and use food.", skill_category: "life_sciences" },
  nutrition: { name: "Nutrition", subject: "Science", description: "How living things get the food and energy they need.", skill_category: "life_sciences" },
  human_body: { name: "The Human Body", subject: "Science", description: "Major organs and how they work together.", skill_category: "life_sciences" },
  life_processes: { name: "Life Processes", subject: "Science", description: "Breathing, eating, growing — the things every living thing does.", skill_category: "life_sciences" },
  reproduction: { name: "Reproduction", subject: "Science", description: "How living things produce the next generation.", skill_category: "life_sciences" },
  evolution: { name: "Heredity & Evolution", subject: "Science", description: "How traits pass on and how species change over time.", skill_category: "life_sciences" },
  cell_biology: { name: "Cells — the Building Blocks", subject: "Science", description: "The tiny units that make up every living thing.", skill_category: "life_sciences" },
  microorganisms: { name: "Microbes", subject: "Science", description: "Tiny living things — some helpful, some harmful.", skill_category: "life_sciences" },
  food_chains: { name: "Food Chains", subject: "Science", description: "How energy passes from plants to animals in nature.", skill_category: "life_sciences" },
  food_components: { name: "Components of Food", subject: "Science", description: "Carbs, fats, proteins, vitamins — what our body needs.", skill_category: "life_sciences" },
  components_of_food: { name: "Components of Food", subject: "Science", description: "Carbs, fats, proteins, vitamins — what our body needs.", skill_category: "life_sciences" },
  food_clothing: { name: "Food & Clothing", subject: "Science", description: "Everyday needs and where they come from.", skill_category: "life_sciences" },
  matter: { name: "Matter", subject: "Science", description: "Everything around us — solids, liquids and gases.", skill_category: "matter_and_materials" },
  matter_basics: { name: "Introduction to Matter", subject: "Science", description: "The first idea of what makes up the world around us.", skill_category: "matter_and_materials" },
  states_of_matter: { name: "States of Matter", subject: "Science", description: "How things exist as solids, liquids or gases.", skill_category: "matter_and_materials" },
  materials: { name: "Everyday Materials", subject: "Science", description: "Different materials and their properties.", skill_category: "matter_and_materials" },
  synthetic_materials: { name: "Man-made Materials", subject: "Science", description: "Plastics, fibres and other things people invent.", skill_category: "matter_and_materials" },
  sorting_materials: { name: "Sorting Materials", subject: "Science", description: "Grouping materials by how they look and feel.", skill_category: "matter_and_materials" },
  separation: { name: "Separating Mixtures", subject: "Science", description: "Sieving, filtering and other ways to split things apart.", skill_category: "matter_and_materials" },
  atoms_molecules: { name: "Atoms & Molecules", subject: "Science", description: "The tiny pieces that make up all matter.", skill_category: "matter_and_materials" },
  chemical_reactions: { name: "Chemical Reactions", subject: "Science", description: "How substances change into new ones.", skill_category: "matter_and_materials" },
  acids_bases: { name: "Acids & Bases", subject: "Science", description: "Common chemicals in everyday life — from lemon juice to soap.", skill_category: "matter_and_materials" },
  acid_bases: { name: "Acids & Bases", subject: "Science", description: "Common chemicals in everyday life — from lemon juice to soap.", skill_category: "matter_and_materials" },
  periodic_classification: { name: "The Periodic Table", subject: "Science", description: "How elements are ordered into groups and periods.", skill_category: "matter_and_materials" },
  chemical_bonding: { name: "Chemical Bonding", subject: "Science", description: "How atoms join by sharing or transferring electrons.", skill_category: "matter_and_materials" },
  carbon_compounds: { name: "Carbon & Its Compounds", subject: "Science", description: "Why carbon forms so many different substances.", skill_category: "matter_and_materials" },
  metals_nonmetals: { name: "Metals & Non-metals", subject: "Science", description: "Two big families of materials and what makes them different.", skill_category: "matter_and_materials" },
  combustion: { name: "Burning & Fuels", subject: "Science", description: "How things burn and how we use fuels safely.", skill_category: "matter_and_materials" },
  motion: { name: "Motion", subject: "Science", description: "How things move — speed, direction and time.", skill_category: "mechanics" },
  force: { name: "Force", subject: "Science", description: "Pushes and pulls that make things move or stop.", skill_category: "mechanics" },
  force_basics: { name: "Introduction to Force", subject: "Science", description: "First lessons on pushes, pulls and everyday forces.", skill_category: "mechanics" },
  force_motion: { name: "Force & Motion", subject: "Science", description: "How forces change the way things move.", skill_category: "mechanics" },
  simple_machines: { name: "Simple Machines", subject: "Science", description: "Levers, pulleys and wheels — tools that make work easier.", skill_category: "mechanics" },
  magnets: { name: "Magnets", subject: "Science", description: "How magnets attract and repel, and where we use them.", skill_category: "energy_and_forces" },
  electricity: { name: "Electricity", subject: "Science", description: "How electric current lights our homes and powers devices.", skill_category: "energy_and_forces" },
  light: { name: "Light", subject: "Science", description: "How we see — light, shadows and reflections.", skill_category: "energy_and_forces" },
  human_eye: { name: "The Human Eye", subject: "Science", description: "How the eye focuses light and why vision defects happen.", skill_category: "energy_and_forces" },
  light_basics: { name: "Introduction to Light", subject: "Science", description: "First lessons on how light behaves.", skill_category: "energy_and_forces" },
  light_shadows: { name: "Light & Shadows", subject: "Science", description: "How shadows form and change.", skill_category: "energy_and_forces" },
  light_reflection: { name: "Reflection of Light", subject: "Science", description: "How mirrors and shiny surfaces bounce light.", skill_category: "energy_and_forces" },
  sound: { name: "Sound", subject: "Science", description: "How sounds are made and how we hear them.", skill_category: "energy_and_forces" },
  heat: { name: "Heat", subject: "Science", description: "How heat moves and changes things around us.", skill_category: "energy_and_forces" },
  water_cycle: { name: "The Water Cycle", subject: "Science", description: "How water moves between oceans, sky and land.", skill_category: "earth_and_environment" },
  water_pollution: { name: "Water Pollution", subject: "Science", description: "How water gets dirty and how we can protect it.", skill_category: "earth_and_environment" },
  pollution: { name: "Pollution", subject: "Science", description: "Different kinds of pollution and their impact on health.", skill_category: "earth_and_environment" },
  environment: { name: "Our Environment", subject: "Science", description: "How living things and nature depend on each other.", skill_category: "earth_and_environment" },
  conservation: { name: "Protecting Nature", subject: "Science", description: "Saving forests, water and wildlife for the future.", skill_category: "earth_and_environment" },
  natural_resources: { name: "Natural Resources", subject: "Science", description: "Water, soil, air and minerals we depend on.", skill_category: "earth_and_environment" },
  earth_basics: { name: "Our Earth", subject: "Science", description: "First lessons about our planet.", skill_category: "earth_and_environment" },
  earth_rotation: { name: "Day, Night & Seasons", subject: "Science", description: "How Earth's movement gives us day, night and seasons.", skill_category: "earth_and_environment" },
  earth_geography: { name: "Earth's Geography", subject: "Science", description: "Continents, oceans and Earth's surface.", skill_category: "earth_and_environment" },
  safety_basics: { name: "Everyday Safety", subject: "Science", description: "Simple rules to stay safe at home and school.", skill_category: "life_sciences" },

  // ---------- Social Studies ----------
  family: { name: "Family", subject: "Social Studies", description: "Different kinds of families and how they support each other.", skill_category: "society_and_community" },
  family_neighbourhood: { name: "Family & Neighbourhood", subject: "Social Studies", description: "The people around us and how communities work.", skill_category: "society_and_community" },
  neighbourhood: { name: "Our Neighbourhood", subject: "Social Studies", description: "The places and people that make up where we live.", skill_category: "society_and_community" },
  community: { name: "Community", subject: "Social Studies", description: "How groups of people live and work together.", skill_category: "society_and_community" },
  community_helpers: { name: "Community Helpers", subject: "Social Studies", description: "Doctors, teachers, police and others who help us.", skill_category: "society_and_community" },
  festivals: { name: "Festivals", subject: "Social Studies", description: "Celebrations across cultures and religions.", skill_category: "culture_and_heritage" },
  culture: { name: "Culture", subject: "Social Studies", description: "Traditions, food, music and art of different peoples.", skill_category: "culture_and_heritage" },
  maps: { name: "Reading Maps", subject: "Social Studies", description: "Using maps to understand the world.", skill_category: "geography_and_environment" },
  maps_basic: { name: "Introduction to Maps", subject: "Social Studies", description: "First lessons on reading simple maps.", skill_category: "geography_and_environment" },
  basic_maps: { name: "Introduction to Maps", subject: "Social Studies", description: "First lessons on reading simple maps.", skill_category: "geography_and_environment" },
  our_earth: { name: "Our Earth", subject: "Social Studies", description: "Continents, oceans and the planet we live on.", skill_category: "geography_and_environment" },
  indian_geography: { name: "Geography of India", subject: "Social Studies", description: "India's rivers, mountains, states and climate.", skill_category: "geography_and_environment" },
  human_settlements: { name: "Where People Live", subject: "Social Studies", description: "Villages, towns and cities and why they grow.", skill_category: "geography_and_environment" },
  agriculture: { name: "Agriculture", subject: "Social Studies", description: "How food is grown and why farming matters.", skill_category: "systems_and_processes" },
  crop_production: { name: "Growing Crops", subject: "Social Studies", description: "How farmers plant, care for and harvest crops.", skill_category: "systems_and_processes" },
  resources: { name: "Resources", subject: "Social Studies", description: "Natural and human resources we use every day.", skill_category: "systems_and_processes" },
  economic_development: { name: "Economic Development", subject: "Social Studies", description: "How countries grow their economies and improve lives.", skill_category: "systems_and_processes" },
  poverty: { name: "Poverty", subject: "Social Studies", description: "Why some people struggle and what can help.", skill_category: "systems_and_processes" },
  government: { name: "How Governments Work", subject: "Social Studies", description: "How countries are run and who makes the rules.", skill_category: "systems_and_processes" },
  government_basics: { name: "Introduction to Government", subject: "Social Studies", description: "First lessons on how a country is run.", skill_category: "systems_and_processes" },
  governance: { name: "Governance", subject: "Social Studies", description: "How decisions are made for a community or country.", skill_category: "systems_and_processes" },
  political_parties: { name: "Political Parties", subject: "Social Studies", description: "Groups that share ideas about how to run a country.", skill_category: "systems_and_processes" },
  constitution: { name: "The Constitution", subject: "Social Studies", description: "The rulebook that guides our country.", skill_category: "systems_and_processes" },
  nationalism: { name: "Nationalism", subject: "Social Studies", description: "How a shared identity brings a country together.", skill_category: "history_and_civilization" },
  basic_history: { name: "Introduction to History", subject: "Social Studies", description: "First lessons on how people lived long ago.", skill_category: "history_and_civilization" },
  early_humans: { name: "Early Humans", subject: "Social Studies", description: "How the first people lived, hunted and made tools.", skill_category: "history_and_civilization" },
  early_civilizations: { name: "Early Civilizations", subject: "Social Studies", description: "The first great cities and cultures of the world.", skill_category: "history_and_civilization" },
  ancient_civilizations: { name: "Ancient Civilizations", subject: "Social Studies", description: "Egypt, Greece, Rome and other great ancient cultures.", skill_category: "history_and_civilization" },
  ancient_india: { name: "Ancient India", subject: "Social Studies", description: "India's earliest kingdoms and cultures.", skill_category: "history_and_civilization" },
  medieval_india: { name: "Medieval India", subject: "Social Studies", description: "India in the middle ages — kingdoms, kings and change.", skill_category: "history_and_civilization" },
  medieval_history: { name: "Medieval History", subject: "Social Studies", description: "The world between ancient and modern times.", skill_category: "history_and_civilization" },
  modern_history: { name: "Modern History", subject: "Social Studies", description: "The recent centuries that shaped our world.", skill_category: "history_and_civilization" },
  french_revolution: { name: "The French Revolution", subject: "Social Studies", description: "A turning point that inspired freedom movements worldwide.", skill_category: "history_and_civilization" },
};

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
  if (s.includes("science")) return "Science";
  if (s.includes("social")) return "Social Studies";
  return "General";
}

function defaultSkillCategory(subjectId?: string): string {
  const s = (subjectId ?? "").toLowerCase();
  if (s.includes("math")) return "number_sense";
  if (s.includes("science")) return "mechanics";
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
