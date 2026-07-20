// Parent-friendly concept dictionary.
//
// Maps internal concept slugs (from the question bank) to a friendly display
// name, subject, and a one-line explanation a parent can understand.
//
// This is a presentation-layer helper only. It never mutates any diagnostic
// or MRI data — callers translate slugs at render time.

export type ConceptSubject = "Mathematics" | "Science" | "Social Studies" | "General";

export interface ConceptInfo {
  name: string;
  subject: ConceptSubject;
  description: string;
}

const DICTIONARY: Record<string, ConceptInfo> = {
  // ---------- Mathematics ----------
  addition_subtraction: { name: "Adding & Subtracting Numbers", subject: "Mathematics", description: "Core arithmetic that every later math skill builds on." },
  multiplication_division: { name: "Multiplication & Division", subject: "Mathematics", description: "Times tables and sharing — the foundation for algebra and problem solving." },
  multiplication_tables: { name: "Times Tables", subject: "Mathematics", description: "Fast recall of multiplication facts speeds up every math task." },
  number_sense: { name: "Understanding Numbers", subject: "Mathematics", description: "Reading, comparing and using numbers with confidence." },
  number_systems: { name: "Number Systems", subject: "Mathematics", description: "How different families of numbers work together." },
  place_value: { name: "Place Value", subject: "Mathematics", description: "Knowing what each digit in a number means (ones, tens, hundreds)." },
  fractions: { name: "Working with Fractions", subject: "Mathematics", description: "Understanding parts of a whole — essential for everyday math." },
  fractions_basic: { name: "Introduction to Fractions", subject: "Mathematics", description: "First steps in reading and comparing fractions." },
  fractions_operations: { name: "Adding & Subtracting Fractions", subject: "Mathematics", description: "Combining fractions to solve real problems." },
  fraction_operations: { name: "Fraction Operations", subject: "Mathematics", description: "Adding, subtracting, multiplying and dividing fractions." },
  decimals: { name: "Decimals", subject: "Mathematics", description: "Numbers with points — used in money and measurement." },
  decimal_operations: { name: "Working with Decimals", subject: "Mathematics", description: "Doing math with decimal numbers." },
  percentage: { name: "Percentages", subject: "Mathematics", description: "Understanding parts out of 100 — used in shopping and scores." },
  percentage_intro: { name: "Introduction to Percentages", subject: "Mathematics", description: "First lessons on how percentages describe amounts." },
  integers: { name: "Positive & Negative Numbers", subject: "Mathematics", description: "Working with numbers below and above zero." },
  rational_numbers: { name: "Rational Numbers", subject: "Mathematics", description: "Numbers that can be written as fractions." },
  real_numbers: { name: "Real Numbers", subject: "Mathematics", description: "The full number line, from fractions to decimals to roots." },
  exponents: { name: "Powers & Exponents", subject: "Mathematics", description: "A short way of writing repeated multiplication." },
  lcm_hcf: { name: "LCM & HCF", subject: "Mathematics", description: "Finding common multiples and factors — key for fractions." },
  ratio_basics: { name: "Ratios", subject: "Mathematics", description: "Comparing quantities to each other." },
  algebra_basics: { name: "Algebra Basics", subject: "Mathematics", description: "Using letters to stand for numbers in equations." },
  algebra_intro: { name: "Introduction to Algebra", subject: "Mathematics", description: "First steps into equations and unknowns." },
  basic_algebra: { name: "Basic Algebra", subject: "Mathematics", description: "Simple equations with one unknown." },
  algebraic_expressions: { name: "Algebraic Expressions", subject: "Mathematics", description: "Reading and simplifying expressions with variables." },
  simple_equations: { name: "Simple Equations", subject: "Mathematics", description: "Solving for an unknown in a one-step equation." },
  linear_equations: { name: "Linear Equations", subject: "Mathematics", description: "Equations that make a straight line when drawn." },
  quadratic_equations: { name: "Quadratic Equations", subject: "Mathematics", description: "Equations with squared variables — used in physics and design." },
  polynomials: { name: "Polynomials", subject: "Mathematics", description: "Expressions with many terms and powers." },
  coordinate_geometry: { name: "Coordinate Geometry", subject: "Mathematics", description: "Locating points on a grid to draw shapes and lines." },
  geometry_basic: { name: "Basic Geometry", subject: "Mathematics", description: "Understanding lines, angles and simple shapes." },
  geometry_basics: { name: "Basic Geometry", subject: "Mathematics", description: "Understanding lines, angles and simple shapes." },
  basic_geometry: { name: "Basic Geometry", subject: "Mathematics", description: "Understanding lines, angles and simple shapes." },
  basic_shapes: { name: "Shapes", subject: "Mathematics", description: "Recognising squares, circles, triangles and other shapes." },
  lines_angles: { name: "Lines & Angles", subject: "Mathematics", description: "How lines meet and the angles they make." },
  triangles: { name: "Triangles", subject: "Mathematics", description: "Types of triangles and how their sides and angles relate." },
  quadrilaterals: { name: "Four-sided Shapes", subject: "Mathematics", description: "Squares, rectangles and other four-sided shapes." },
  circles: { name: "Circles", subject: "Mathematics", description: "Understanding circles, radius, diameter and circumference." },
  perimeter: { name: "Perimeter", subject: "Mathematics", description: "Measuring the distance around a shape." },
  area: { name: "Area", subject: "Mathematics", description: "Measuring the space inside a shape." },
  perimeter_area: { name: "Perimeter & Area", subject: "Mathematics", description: "Measuring around and inside shapes." },
  mensuration: { name: "Mensuration", subject: "Mathematics", description: "Measuring lengths, areas and volumes of shapes." },
  mensuration_basics: { name: "Introduction to Mensuration", subject: "Mathematics", description: "First lessons on measuring shapes." },
  measurement: { name: "Measurement", subject: "Mathematics", description: "Using units to measure length, weight, and time." },
  data_handling: { name: "Reading Charts & Data", subject: "Mathematics", description: "Understanding tables, bar graphs and pictographs." },
  statistics: { name: "Statistics", subject: "Mathematics", description: "Finding averages and patterns in data." },
  trigonometry: { name: "Trigonometry", subject: "Mathematics", description: "The math of angles and triangles — used in engineering and science." },
  simple_word_problems: { name: "Word Problems", subject: "Mathematics", description: "Turning everyday situations into math." },

  // ---------- Science ----------
  living_nonliving: { name: "Living & Non-living Things", subject: "Science", description: "Telling apart things that are alive from those that are not." },
  living_organisms: { name: "Living Organisms", subject: "Science", description: "How living things grow, breathe and reproduce." },
  plant_basics: { name: "Plants Around Us", subject: "Science", description: "Basic features and importance of plants." },
  plants_basic: { name: "Plants Around Us", subject: "Science", description: "Basic features and importance of plants." },
  plant_parts: { name: "Parts of a Plant", subject: "Science", description: "Roots, stems, leaves and flowers, and what each does." },
  plant_life: { name: "Plant Life", subject: "Science", description: "How plants grow and interact with their environment." },
  plant_adaptation: { name: "How Plants Adapt", subject: "Science", description: "Ways plants survive in different climates and habitats." },
  nutrition_plants: { name: "How Plants Make Food", subject: "Science", description: "Photosynthesis — how plants use sunlight to feed themselves." },
  animal_basics: { name: "Animals Around Us", subject: "Science", description: "Basic features and importance of animals." },
  animal_life: { name: "Animal Life", subject: "Science", description: "How animals live, move and survive." },
  animal_classification: { name: "Grouping Animals", subject: "Science", description: "Sorting animals into mammals, birds, fish, reptiles and more." },
  nutrition_animals: { name: "How Animals Eat & Digest", subject: "Science", description: "How animals get and use food." },
  nutrition: { name: "Nutrition", subject: "Science", description: "How living things get the food and energy they need." },
  human_body: { name: "The Human Body", subject: "Science", description: "Major organs and how they work together." },
  life_processes: { name: "Life Processes", subject: "Science", description: "Breathing, eating, growing — the things every living thing does." },
  cell_biology: { name: "Cells — the Building Blocks", subject: "Science", description: "The tiny units that make up every living thing." },
  microorganisms: { name: "Microbes", subject: "Science", description: "Tiny living things — some helpful, some harmful." },
  food_chains: { name: "Food Chains", subject: "Science", description: "How energy passes from plants to animals in nature." },
  food_components: { name: "Components of Food", subject: "Science", description: "Carbs, fats, proteins, vitamins — what our body needs." },
  components_of_food: { name: "Components of Food", subject: "Science", description: "Carbs, fats, proteins, vitamins — what our body needs." },
  food_clothing: { name: "Food & Clothing", subject: "Science", description: "Everyday needs and where they come from." },
  matter: { name: "Matter", subject: "Science", description: "Everything around us — solids, liquids and gases." },
  matter_basics: { name: "Introduction to Matter", subject: "Science", description: "The first idea of what makes up the world around us." },
  states_of_matter: { name: "States of Matter", subject: "Science", description: "How things exist as solids, liquids or gases." },
  materials: { name: "Everyday Materials", subject: "Science", description: "Different materials and their properties." },
  synthetic_materials: { name: "Man-made Materials", subject: "Science", description: "Plastics, fibres and other things people invent." },
  sorting_materials: { name: "Sorting Materials", subject: "Science", description: "Grouping materials by how they look and feel." },
  separation: { name: "Separating Mixtures", subject: "Science", description: "Sieving, filtering and other ways to split things apart." },
  atoms_molecules: { name: "Atoms & Molecules", subject: "Science", description: "The tiny pieces that make up all matter." },
  chemical_reactions: { name: "Chemical Reactions", subject: "Science", description: "How substances change into new ones." },
  acids_bases: { name: "Acids & Bases", subject: "Science", description: "Common chemicals in everyday life — from lemon juice to soap." },
  acid_bases: { name: "Acids & Bases", subject: "Science", description: "Common chemicals in everyday life — from lemon juice to soap." },
  metals_nonmetals: { name: "Metals & Non-metals", subject: "Science", description: "Two big families of materials and what makes them different." },
  combustion: { name: "Burning & Fuels", subject: "Science", description: "How things burn and how we use fuels safely." },
  motion: { name: "Motion", subject: "Science", description: "How things move — speed, direction and time." },
  force: { name: "Force", subject: "Science", description: "Pushes and pulls that make things move or stop." },
  force_basics: { name: "Introduction to Force", subject: "Science", description: "First lessons on pushes, pulls and everyday forces." },
  force_motion: { name: "Force & Motion", subject: "Science", description: "How forces change the way things move." },
  simple_machines: { name: "Simple Machines", subject: "Science", description: "Levers, pulleys and wheels — tools that make work easier." },
  magnets: { name: "Magnets", subject: "Science", description: "How magnets attract and repel, and where we use them." },
  electricity: { name: "Electricity", subject: "Science", description: "How electric current lights our homes and powers devices." },
  light: { name: "Light", subject: "Science", description: "How we see — light, shadows and reflections." },
  light_basics: { name: "Introduction to Light", subject: "Science", description: "First lessons on how light behaves." },
  light_shadows: { name: "Light & Shadows", subject: "Science", description: "How shadows form and change." },
  light_reflection: { name: "Reflection of Light", subject: "Science", description: "How mirrors and shiny surfaces bounce light." },
  sound: { name: "Sound", subject: "Science", description: "How sounds are made and how we hear them." },
  heat: { name: "Heat", subject: "Science", description: "How heat moves and changes things around us." },
  water_cycle: { name: "The Water Cycle", subject: "Science", description: "How water moves between oceans, sky and land." },
  water_pollution: { name: "Water Pollution", subject: "Science", description: "How water gets dirty and how we can protect it." },
  pollution: { name: "Pollution", subject: "Science", description: "Different kinds of pollution and their impact on health." },
  environment: { name: "Our Environment", subject: "Science", description: "How living things and nature depend on each other." },
  conservation: { name: "Protecting Nature", subject: "Science", description: "Saving forests, water and wildlife for the future." },
  natural_resources: { name: "Natural Resources", subject: "Science", description: "Water, soil, air and minerals we depend on." },
  earth_basics: { name: "Our Earth", subject: "Science", description: "First lessons about our planet." },
  earth_rotation: { name: "Day, Night & Seasons", subject: "Science", description: "How Earth's movement gives us day, night and seasons." },
  earth_geography: { name: "Earth's Geography", subject: "Science", description: "Continents, oceans and Earth's surface." },
  safety_basics: { name: "Everyday Safety", subject: "Science", description: "Simple rules to stay safe at home and school." },

  // ---------- Social Studies ----------
  family: { name: "Family", subject: "Social Studies", description: "Different kinds of families and how they support each other." },
  family_neighbourhood: { name: "Family & Neighbourhood", subject: "Social Studies", description: "The people around us and how communities work." },
  neighbourhood: { name: "Our Neighbourhood", subject: "Social Studies", description: "The places and people that make up where we live." },
  community: { name: "Community", subject: "Social Studies", description: "How groups of people live and work together." },
  community_helpers: { name: "Community Helpers", subject: "Social Studies", description: "Doctors, teachers, police and others who help us." },
  festivals: { name: "Festivals", subject: "Social Studies", description: "Celebrations across cultures and religions." },
  culture: { name: "Culture", subject: "Social Studies", description: "Traditions, food, music and art of different peoples." },
  maps: { name: "Reading Maps", subject: "Social Studies", description: "Using maps to understand the world." },
  maps_basic: { name: "Introduction to Maps", subject: "Social Studies", description: "First lessons on reading simple maps." },
  basic_maps: { name: "Introduction to Maps", subject: "Social Studies", description: "First lessons on reading simple maps." },
  our_earth: { name: "Our Earth", subject: "Social Studies", description: "Continents, oceans and the planet we live on." },
  indian_geography: { name: "Geography of India", subject: "Social Studies", description: "India's rivers, mountains, states and climate." },
  human_settlements: { name: "Where People Live", subject: "Social Studies", description: "Villages, towns and cities and why they grow." },
  agriculture: { name: "Agriculture", subject: "Social Studies", description: "How food is grown and why farming matters." },
  crop_production: { name: "Growing Crops", subject: "Social Studies", description: "How farmers plant, care for and harvest crops." },
  resources: { name: "Resources", subject: "Social Studies", description: "Natural and human resources we use every day." },
  economic_development: { name: "Economic Development", subject: "Social Studies", description: "How countries grow their economies and improve lives." },
  poverty: { name: "Poverty", subject: "Social Studies", description: "Why some people struggle and what can help." },
  government: { name: "How Governments Work", subject: "Social Studies", description: "How countries are run and who makes the rules." },
  government_basics: { name: "Introduction to Government", subject: "Social Studies", description: "First lessons on how a country is run." },
  governance: { name: "Governance", subject: "Social Studies", description: "How decisions are made for a community or country." },
  political_parties: { name: "Political Parties", subject: "Social Studies", description: "Groups that share ideas about how to run a country." },
  constitution: { name: "The Constitution", subject: "Social Studies", description: "The rulebook that guides our country." },
  nationalism: { name: "Nationalism", subject: "Social Studies", description: "How a shared identity brings a country together." },
  basic_history: { name: "Introduction to History", subject: "Social Studies", description: "First lessons on how people lived long ago." },
  early_humans: { name: "Early Humans", subject: "Social Studies", description: "How the first people lived, hunted and made tools." },
  early_civilizations: { name: "Early Civilizations", subject: "Social Studies", description: "The first great cities and cultures of the world." },
  ancient_civilizations: { name: "Ancient Civilizations", subject: "Social Studies", description: "Egypt, Greece, Rome and other great ancient cultures." },
  ancient_india: { name: "Ancient India", subject: "Social Studies", description: "India's earliest kingdoms and cultures." },
  medieval_india: { name: "Medieval India", subject: "Social Studies", description: "India in the middle ages — kingdoms, kings and change." },
  medieval_history: { name: "Medieval History", subject: "Social Studies", description: "The world between ancient and modern times." },
  modern_history: { name: "Modern History", subject: "Social Studies", description: "The recent centuries that shaped our world." },
  french_revolution: { name: "The French Revolution", subject: "Social Studies", description: "A turning point that inspired freedom movements worldwide." },
};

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

export function getConceptInfo(slug: string, subjectId?: string): ConceptInfo {
  const key = (slug ?? "").toLowerCase().trim();
  const hit = DICTIONARY[key];
  if (hit) return hit;
  return {
    name: titleCaseFallback(slug || "This Concept"),
    subject: subjectFromId(subjectId),
    description: "A key skill for this year's learning.",
  };
}

export function friendlyConceptName(slug: string, subjectId?: string): string {
  return getConceptInfo(slug, subjectId).name;
}
