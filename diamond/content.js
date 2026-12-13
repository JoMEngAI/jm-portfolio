/**
 * Content for the diamond's layers and clickable nodes.
 *
 * Source: Joseph's "Nodes" sheet (one row per node, in the sheet's order).
 * Keep each story exactly as written. Fields per node:
 *   id        stable key (also used in the page as #node-<id>)
 *   layer     1 (core) .. 8 (outer layer)
 *   name      what the panel button and the dot are called
 *   position  proposed spot on that layer's diamond, e.g. "Crown, 12 o’clock",
 *             "Girdle, 3 o’clock", "Pavilion, 5 o’clock", "Table, center",
 *             "Culet, point". It snaps to the nearest real corner of the cut;
 *             open the page with ?positions to see and approve the result.
 *   text      the story shown when the node is opened
 *   skills    exactly three, shown as "Skills demonstrated: a · b · c"
 *   link      optional external URL ("" = no link)
 *
 * After editing, regenerate the no-JavaScript copy in index.html:
 *   uv run --no-project --with quickjs python diamond/tools/build_fallback.py
 */

/** Layers whose nodes are live on the page. The rest are kept for later. */
export const ACTIVE_LAYERS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);

/** Layer names and colours as given in the sheet. The page headings in index.html use these names;
 *  the page keeps its own colours (scroll-state.mjs), by Joseph's choice. */
export const LAYERS = Object.freeze({
  1: { name: "Architectural Drafting & Civic Leadership", color: "#3B82F6" },
  2: { name: "Global Political Economy & Quantitative Analysis", color: "#10B981" },
  3: { name: "Aerospace & Defense", color: "#B8C2CC" },
  4: { name: "Making, Prototyping & Entrepreneurship", color: "#D97745" },
  5: { name: "Medical Devices & Systems Engineering", color: "#2DD4BF" },
  6: { name: "Consulting & Sourcing Intelligence", color: "#A78BFA" },
  7: { name: "Food, Performance Nutrition & Software Engineering", color: "#A96A42" },
  8: { name: "Procurement & AI Leadership", color: "#6366F1" },
});

export const NODES = Object.freeze([
  // Layer 01 · Architectural Drafting & Civic Leadership
  {
    id: "mckee-drafting",
    layer: 1,
    name: "Architectural Drafting at McKee",
    position: "Crown, 12 o’clock",
    text: "I earned a technical endorsement in architectural drafting at McKee, then put it to work revising building blueprints during an internship with NYC Citywide Administrative Services.",
    skills: ["Architectural drafting", "Blueprint revision", "Technical documentation"],
    link: "",
  },
  {
    id: "autocad",
    layer: 1,
    name: "Autodesk AutoCAD Certified User",
    position: "Crown, 2 o’clock",
    text: "I earned my AutoCAD certification while I was still at McKee. Drafting was the first technical skill I could take from school into a real workplace.",
    skills: ["AutoCAD", "2D drafting", "Drawing annotations"],
    link: "",
  },
  {
    id: "model-councilman",
    layer: 1,
    name: "Model Councilman",
    position: "Girdle, 3 o’clock",
    text: "I sat in the council chamber at City Hall, debated a bill, and voted on it as part of a model city council program.",
    skills: ["Legislative debate", "Public speaking", "Bill review"],
    link: "",
  },
  {
    id: "model-assemblyman",
    layer: 1,
    name: "Model Assemblyman",
    position: "Pavilion, 5 o’clock",
    text: "I took part in a model New York State assembly program and got to see how debate and voting work at the state level.",
    skills: ["Legislative procedure", "Policy discussion", "Deliberation"],
    link: "",
  },
  {
    id: "lanza-internship",
    layer: 1,
    name: "Internship with Senator Andrew J. Lanza",
    position: "Pavilion, 8 o’clock",
    text: "I helped Senator Lanza’s office plan events and maintain constituent records. After taking part in model government, I got to see the day-to-day work of a real legislative office.",
    skills: ["Constituent records management", "Event planning", "Database maintenance"],
    link: "",
  },
  {
    id: "skillsusa-president",
    layer: 1,
    name: "SkillsUSA New York State President",
    position: "Girdle, 10 o’clock",
    text: "I represented career and technical education students across New York, helped run state competitions, and asked legislators to support funding for programs like the one I came through.",
    skills: ["Student leadership", "Legislative advocacy", "Event management"],
    link: "",
  },
  // Layer 02 · Global Political Economy & Quantitative Analysis
  {
    id: "leicester-exchange",
    layer: 2,
    name: "Leicester Exchange: Global Political Economy & Marketing",
    position: "Crown, 12 o’clock",
    text: "I went to the University of Leicester on exchange to study global political economy and marketing. Living in England gave me a chance to study those subjects from a different place, not just read about them back home.",
    skills: ["Political economy analysis", "Marketing fundamentals", "Cross-cultural collaboration"],
    link: "",
  },
  {
    id: "equities-analyst",
    layer: 2,
    name: "U.S. Equities Sector Fund Analyst",
    position: "Girdle, 3 o’clock",
    text: "I used Bloomberg to research U.S. stocks with Leicester’s Investment Banking Society. Our student team competed against other UK universities to build an investment portfolio.",
    skills: ["Equity research", "Bloomberg financial data analysis", "Portfolio construction"],
    link: "",
  },
  {
    id: "econometrics-tutor",
    layer: 2,
    name: "Econometrics Student & Tutor",
    position: "Pavilion, 6 o’clock",
    text: "After I returned to Clarkson, I took econometrics and went on to tutor the course. I helped students use regression to answer their own research questions.",
    skills: ["Econometrics", "Ordinary least squares regression", "Quantitative tutoring"],
    link: "",
  },
  {
    id: "environmental-policy-research",
    layer: 2,
    name: "Environmental Policy Research Assistant",
    position: "Girdle, 9 o’clock",
    text: "I worked with Professor Stephen Bird to study why some New York homeowners adopt solar energy and others don’t. I used spatial econometrics to look at whether where people lived helped explain the difference.",
    skills: ["Spatial econometrics", "Environmental policy research", "Statistical programming in R and SAS"],
    link: "",
  },
  // Layer 03 · Aerospace & Defense
  {
    id: "jet-engine-design",
    layer: 3,
    name: "Jet Engine Preliminary Design",
    position: "Crown, 12 o’clock",
    text: "At GE Aviation, I used Siemens NX to assess whether a jet engine concept could be manufactured. I also compared component weight and cost to inform early design decisions.",
    skills: ["Mechanical design in Siemens NX", "Manufacturability analysis", "Component cost and weight analysis"],
    link: "",
  },
  {
    id: "power-systems",
    layer: 3,
    name: "Mechatronic Power Systems",
    position: "Girdle, 3 o’clock",
    text: "In my second GE Aviation rotation, I worked on power-supply assemblies. I looked for ways to simplify assembly while still meeting the design requirements.",
    skills: ["Power systems engineering", "Assembly process improvement", "Design trade-off analysis"],
    link: "",
  },
  {
    id: "danbury-subcontracting",
    layer: 3,
    name: "Subcontracting at Danbury Mission Technologies",
    position: "Pavilion, 6 o’clock",
    text: "I helped solicit suppliers and made it easier to track changes during negotiations. I got to see what happened after engineering handed over the requirements.",
    skills: ["Government Subcontracting", "Supplier solicitations (RFI, RFQ, RFP)", "Tracking changes to contract terms"],
    link: "",
  },
  {
    id: "buyer-dashboard",
    layer: 3,
    name: "Innovation Award: Buyer Dashboard",
    position: "Girdle, 9 o’clock",
    text: "I built a dashboard that turned a week of manual reporting into a report buyers could generate with a click. It earned an Innovation Award.",
    skills: ["Excel VBA automation", "Procurement cost analytics", "Dashboard development"],
    link: "",
  },
  // Layer 04 · Making, Prototyping & Entrepreneurship
  {
    id: "welding-cnc",
    layer: 4,
    name: "Welding & CNC Machining",
    position: "Crown, 12 o’clock",
    text: "This was when I learned with my hands. Welding and CNC machining taught me how quickly a design that looks right on screen can run into problems in the shop.",
    skills: ["Welding", "CNC machining", "Milling"],
    link: "",
  },
  {
    id: "makerspace-mentor",
    layer: 4,
    name: "Makerspace Mentor",
    position: "Girdle, 3 o’clock",
    text: "At Clarkson Ignite, I taught workshops and helped students get from a sketch or 3D model to something they could hold and test.",
    skills: ["Workshop instruction", "Design mentoring", "Additive manufacturing"],
    link: "",
  },
  {
    id: "shipley-prototyping",
    layer: 4,
    name: "Product Prototyping at the Shipley Center",
    position: "Pavilion, 5 o’clock",
    text: "I worked with clients to turn product ideas into CAD models and physical prototypes. Building an early version gave us something concrete to test before committing to a design.",
    skills: ["3D CAD modeling", "Rapid prototyping", "Product concept testing"],
    link: "",
  },
  {
    id: "earsport",
    layer: 4,
    name: "EarSport Co-Founder",
    position: "Girdle, 7 o’clock",
    text: "I co-founded EarSport, an earbud-accessory startup. I surveyed potential customers and used what I learned to design and print early prototypes.",
    skills: ["Customer discovery", "Product design", "3D printing"],
    link: "",
  },
  {
    id: "painterprinter",
    layer: 4,
    name: "PainterPrinter Co-Founder",
    position: "Girdle, 9 o’clock",
    text: "I helped prototype a product for contractors. As co-founder, I also worked on the other half of the problem: supplier pricing, budgets, and whether the numbers could work.",
    skills: ["Product prototyping", "Supplier negotiation", "Break-even analysis"],
    link: "",
  },
  {
    id: "halcyox",
    layer: 4,
    name: "Halcyox Founder",
    position: "Crown, 10 o’clock",
    text: "I founded Halcyox to help content creators get from a rough idea to a plan for what to make. It was my chance to apply the same build-and-test approach to software.",
    skills: ["Agile project management", "Software product development", "Product scoping"],
    link: "",
  },
  // Layer 05 · Medical Devices & Systems Engineering
  {
    id: "medline-rotations",
    layer: 5,
    name: "Five Supply Chain Rotations at Medline",
    position: "Crown, 12 o’clock",
    text: "I worked across five rotations, from buying components to forecasting demand for surgical kits and managing systems projects. I got to see how a decision in one role showed up as a problem—or a benefit—in the next.",
    skills: ["Purchasing", "Production control", "Demand planning"],
    link: "",
  },
  {
    id: "sql-report",
    layer: 5,
    name: "A 30-Minute Report in One Minute",
    position: "Girdle, 3 o’clock",
    text: "I replaced a manual inventory data pull with a SQL query. What used to take about half an hour took about a minute.",
    skills: ["SQL querying", "Inventory analytics", "Reporting automation"],
    link: "",
  },
  {
    id: "recall-response",
    layer: 5,
    name: "Recall & Safety Response",
    position: "Pavilion, 6 o’clock",
    text: "I led a three-person team that wrote standard response plans for recalls, FDA holds, and safety alerts. The point was to give teams a clear plan before they needed one.",
    skills: ["Recall response planning", "Risk mitigation", "Process standardization"],
    link: "",
  },
  {
    id: "meng-systems",
    layer: 5,
    name: "M.Eng., Systems Engineering & Design",
    position: "Girdle, 9 o’clock",
    text: "I earned my systems engineering master’s at the University of Michigan while working at Medline. I could bring real operating problems into class and take ideas from class back to work.",
    skills: ["Systems thinking", "Systems design", "V-model application"],
    link: "",
  },
  {
    id: "asep",
    layer: 5,
    name: "Associate Systems Engineering Professional (ASEP)",
    position: "Crown, 10 o’clock",
    text: "I earned INCOSE’s ASEP certification to demonstrate my knowledge of systems engineering.",
    skills: ["Requirements engineering fundamentals", "Systems lifecycle fundamentals", "Verification and validation fundamentals"],
    link: "",
  },
  // Layer 06 · Consulting & Sourcing Intelligence
  {
    id: "pss-sourcing",
    layer: 6,
    name: "Client Sourcing at PSS",
    position: "Crown, 12 o’clock",
    text: "At Preferred Sourcing Solutions, I worked on bids across IT, telecom, software, and food. Before we could compare suppliers, we had to get clear on what each client actually needed.",
    skills: ["Strategic sourcing", "RFI and RFP development", "Supplier evaluation"],
    link: "",
  },
  {
    id: "spend-opportunities",
    layer: 6,
    name: "Turning Spend Data Into Sourcing Opportunities",
    position: "Girdle, 3 o’clock",
    text: "I analyzed what clients were buying to spot categories worth putting out to bid or renegotiating. The analysis told us where to look first.",
    skills: ["Spend analysis", "Savings opportunity identification", "Sourcing prioritization"],
    link: "",
  },
  {
    id: "spendai",
    layer: 6,
    name: "SpendAI: Making Spend Data Usable",
    position: "Pavilion, 6 o’clock",
    text: "I helped design the categories and database structure behind SpendAI so purchases described in different ways could be grouped and compared before making sourcing recommendations.",
    skills: ["Spend taxonomy design", "Database architecture", "ETL pipeline design"],
    link: "",
  },
  {
    id: "data-center-research",
    layer: 6,
    name: "Data Center Supply Chain Research",
    position: "Girdle, 9 o’clock",
    text: "At 10a Labs, I researched the data center industry and built Tableau dashboards to show what was changing across its supply chain.",
    skills: ["Industry research", "Supply chain analysis", "Tableau visualization"],
    link: "",
  },
  // Layer 07 · Food, Performance Nutrition & Software Engineering
  {
    id: "glanbia-ingredients",
    layer: 7,
    name: "Ingredient Sourcing at Glanbia",
    position: "Crown, 12 o’clock",
    text: "I sourced ingredients for performance nutrition and supported new product launches, including work for think! The supplier had to meet the spec and be ready when the launch team needed them.",
    skills: ["Ingredient sourcing", "Supplier capability assessment", "New product launch sourcing"],
    link: "",
  },
  {
    id: "peanut-supplier",
    layer: 7,
    name: "A Backup Peanut Supplier in Three Weeks",
    position: "Girdle, 3 o’clock",
    text: "During a peanut shortage, I found and qualified an alternate supplier in three weeks. Finding someone who had the ingredient was only the first step; they also had to meet our requirements.",
    skills: ["Alternate sourcing", "Supplier qualification", "Supply disruption response"],
    link: "",
  },
  {
    id: "global-cocoa",
    layer: 7,
    name: "Global Cocoa Sourcing",
    position: "Pavilion, 6 o’clock",
    text: "I ran a cocoa bid across North America, the UK, India, and Asia-Pacific during a volatile market. A lower price mattered, but so did getting a supply commitment the business could count on.",
    skills: ["Global commodity sourcing", "Competitive bidding", "Contract risk management"],
    link: "",
  },
  {
    id: "ms-software-ai",
    layer: 7,
    name: "M.S., Software Engineering — AI Concentration",
    position: "Girdle, 9 o’clock",
    text: "I started my software engineering master’s at the University of Michigan–Flint in 2025. I wanted to get better at building and testing the tools I could already see a need for at work.",
    skills: ["Software construction", "Version control with Git", "AI model evaluation"],
    link: "",
  },
  // Layer 08 · Procurement & AI Leadership
  {
    id: "rb-global-procurement",
    layer: 8,
    name: "Procurement Leadership at RB Global",
    position: "Table, center",
    text: "I work with category managers on sourcing, negotiations, and executive reporting. My job is to help the team decide where to focus and what to do next.",
    skills: ["Category management leadership", "Supplier negotiation", "Executive reporting"],
    link: "",
  },
  {
    id: "ai-supplier-research",
    layer: 8,
    name: "AI for Supplier Research",
    position: "Crown, 12 o’clock",
    text: "I built a workspace that brings supplier research, financial health, and stakeholder requirements together. Category managers get a shortlist to review instead of starting each search from scratch.",
    skills: ["AI workflow design", "Supplier financial analysis", "Vendor scoring"],
    link: "",
  },
  {
    id: "procurement-ai-sprint",
    layer: 8,
    name: "Procurement AI Build Sprint",
    position: "Girdle, 3 o’clock",
    text: "I led a two-week sprint where teammates built tools for repetitive work they knew well. The part I’m proudest of is that the people closest to the problem got to build the fix.",
    skills: ["Sprint leadership", "Workflow automation", "Team coaching"],
    link: "",
  },
  {
    id: "ai-procurement-training",
    layer: 8,
    name: "Teaching AI for Procurement",
    position: "Pavilion, 5 o’clock",
    text: "I built training around three questions our team had: What can these tools do, how do you ask a better question, and how do you check the answer?",
    skills: ["Training design", "Prompt engineering", "AI output evaluation"],
    link: "",
  },
  {
    id: "oracle-vendor-readiness",
    layer: 8,
    name: "Oracle Vendor Data Readiness",
    position: "Girdle, 8 o’clock",
    text: "Before the Oracle rollout, I built a Python process to separate supplier records ready for upload from records that still needed someone to review them.",
    skills: ["Python data cleansing", "Supplier master data management", "ERP migration readiness"],
    link: "",
  },
  {
    id: "supplier-risk",
    layer: 8,
    name: "Supplier Risk Dashboard",
    position: "Crown, 10 o’clock",
    text: "I built a dashboard that brought supplier risk signals and market information into one view so leaders didn’t have to piece it together from separate sources.",
    skills: ["Supplier risk monitoring", "Entity matching", "Executive dashboard design"],
    link: "",
  },
]);

/** Nodes for one layer, in sheet order. */
export function nodesForLayer(layer) {
  return NODES.filter(node => node.layer === layer);
}
