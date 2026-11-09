/** Static demo data for the seed script. */
import type { QuizQuestion, ChecklistItem, DocLink } from "./database/schema";

export const VENUES = [
  { slug: "south-yarra", name: "Oriental Teahouse South Yarra", shortName: "South Yarra", brand: "oriental", address: "455 Chapel Street, South Yarra VIC 3141", phone: null, email: "southyarra@orientalteahouse.com.au", labourTarget: 30 },
  { slug: "cbd", name: "Oriental Teahouse CBD", shortName: "CBD", brand: "oriental", address: "378 Little Collins Street, Melbourne VIC 3000", phone: null, email: "cbd@orientalteahouse.com.au", labourTarget: 29 },
  { slug: "davids", name: "David's (Country Shanghai)", shortName: "David's", brand: "davids", address: "4 Cecil Place, Prahran VIC 3181", phone: "(03) 9529 5199", email: "manager@davidsrestaurant.com.au", labourTarget: 32 },
];

/** [name, email-local, role, position, department, rate, type, venues(slugs)] */
export type StaffRow = [string, string, "admin" | "manager" | "staff", string, string, number, string, string[]];
export const PEOPLE: StaffRow[] = [
  ["Alex Wong", "admin", "admin", "Group Operations Director", "Management", 0, "Full-time", ["south-yarra", "cbd", "davids"]],
  ["Grace Liu", "manager.sy", "manager", "Venue Manager", "Management", 38, "Full-time", ["south-yarra"]],
  ["Daniel Chow", "manager.cbd", "manager", "Venue Manager", "Management", 38, "Full-time", ["cbd"]],
  ["Sophie Zhang", "manager.davids", "manager", "Restaurant Manager", "Management", 39, "Full-time", ["davids"]],
  ["Jason Tran", "staff", "staff", "Senior Waiter", "FOH", 31.5, "Part-time", ["south-yarra"]],
  ["Emily Nguyen", "newstarter", "staff", "Waiter", "FOH", 29.5, "Casual", ["south-yarra"]],
  ["Kevin Ho", "kevin.ho", "staff", "Head Chef", "Kitchen", 36, "Full-time", ["south-yarra"]],
  ["Mia Patel", "mia.patel", "staff", "Tea Sommelier", "Tea", 32, "Part-time", ["south-yarra"]],
  ["Lucas Lam", "lucas.lam", "staff", "Dumpling Chef", "Kitchen", 31, "Full-time", ["south-yarra"]],
  ["Chloe Martin", "chloe.martin", "staff", "Bartender", "Bar", 30.5, "Casual", ["south-yarra", "cbd"]],
  ["Ethan Kwok", "ethan.kwok", "staff", "Waiter", "FOH", 29.5, "Casual", ["south-yarra"]],
  ["Olivia Chen", "olivia.chen", "staff", "Shift Supervisor", "FOH", 33, "Full-time", ["cbd"]],
  ["Henry Yu", "henry.yu", "staff", "Sous Chef", "Kitchen", 34, "Full-time", ["cbd"]],
  ["Ava Robinson", "ava.robinson", "staff", "Waiter", "FOH", 29.5, "Casual", ["cbd"]],
  ["Ryan Leung", "ryan.leung", "staff", "Dim Sum Chef", "Kitchen", 31, "Full-time", ["cbd"]],
  ["Isla Fraser", "isla.fraser", "staff", "Tea Barista", "Tea", 30, "Casual", ["cbd"]],
  ["Noah Sato", "noah.sato", "staff", "Kitchen Hand", "Kitchen", 27.5, "Casual", ["cbd"]],
  ["Zoe Huang", "zoe.huang", "staff", "Host", "FOH", 28.5, "Casual", ["cbd"]],
  ["Marcus Lee", "marcus.lee", "staff", "Head Chef", "Kitchen", 37, "Full-time", ["davids"]],
  ["Hannah Wu", "hannah.wu", "staff", "Floor Supervisor", "FOH", 33, "Full-time", ["davids"]],
  ["Ben Carter", "ben.carter", "staff", "Waiter", "FOH", 29.5, "Casual", ["davids"]],
  ["Lily Zhou", "lily.zhou", "staff", "Wok Chef", "Kitchen", 32, "Full-time", ["davids"]],
  ["Sam Dimitriou", "sam.dimitriou", "staff", "Bartender", "Bar", 30.5, "Casual", ["davids"]],
  ["Ruby Tan", "ruby.tan", "staff", "Waiter", "FOH", 29.5, "Casual", ["davids"]],
];

export const MILESTONES = [
  { title: "Onboarding complete", stage: "Induction", department: null, icon: "flag", description: "Finished and signed off on the onboarding journey." },
  { title: "Food Safety Handler", stage: "Induction", department: null, icon: "shield", description: "Completed Food Safety Essentials." },
  { title: "Allergen Aware", stage: "Induction", department: null, icon: "alert", description: "Passed allergen awareness." },
  { title: "Nomni POS confident", stage: "Floor Skills", department: "FOH", icon: "monitor", description: "Can take orders, split bills and run end-of-day on Nomni." },
  { title: "Menu master", stage: "Floor Skills", department: "FOH", icon: "book", description: "Knows every dumpling and dish, including allergens." },
  { title: "Section runner", stage: "Floor Skills", department: "FOH", icon: "users", description: "Runs a full section on a Friday night." },
  { title: "Wrapper & fold", stage: "Kitchen Skills", department: "Kitchen", icon: "chef", description: "Xiao long bao with 18 folds, consistent weight." },
  { title: "Station lead", stage: "Kitchen Skills", department: "Kitchen", icon: "flame", description: "Runs steam or wok station during service." },
  { title: "Tea ceremony basics", stage: "Tea Mastery", department: null, icon: "leaf", description: "Gongfu brewing for oolong and pu-erh." },
  { title: "Tea pairing", stage: "Tea Mastery", department: null, icon: "cup", description: "Recommends teas to match the menu." },
  { title: "Shift leader", stage: "Leadership", department: null, icon: "star", description: "Opens and closes the venue unsupervised." },
  { title: "Trainer", stage: "Leadership", department: null, icon: "award", description: "Trains and signs off new starters." },
];

type Mod = { title: string; content: string; videoUrl?: string; quiz?: QuizQuestion[] };
export const COURSES: { title: string; description: string; category: string; audience: string; estMinutes: number; required: boolean; color: string; modules: Mod[] }[] = [
  {
    title: "Welcome to Oriental Teahouse", description: "Our story, our venues and how we look after guests.", category: "Induction", audience: "All", estMinutes: 15, required: true, color: "#D7261E",
    modules: [
      { title: "Our story", content: "Oriental Teahouse brought yum cha and premium loose-leaf tea together in Melbourne. Today the group runs South Yarra, the CBD and David's (Country Shanghai) in Prahran.\n\nEvery venue shares three values: generous hospitality, craft in the kitchen and respect for tea." },
      { title: "The guest journey", content: "Greet within 30 seconds. Offer tea before food. Check back two minutes after the first dish lands. Farewell every table by name where you can." },
      { title: "Check your understanding", content: "A short quiz on what you've read.", quiz: [
        { q: "How soon should a guest be greeted?", options: ["Within 30 seconds", "Within 5 minutes", "When they wave"], answer: 0 },
        { q: "What do we offer first?", options: ["Dessert", "Tea", "The bill"], answer: 1 },
      ] },
    ],
  },
  {
    title: "Food Safety Essentials", description: "Temperature control, cross-contamination and personal hygiene (Vic. FoodSafe aligned).", category: "Compliance", audience: "All", estMinutes: 25, required: true, color: "#2F6B57",
    modules: [
      { title: "The temperature danger zone", content: "Keep cold food at 5°C or below and hot food at 60°C or above. Food between 5°C and 60°C must be used within 4 hours (the 2-hour/4-hour rule)." },
      { title: "Cross-contamination", content: "Use colour-coded boards. Raw meat is stored below ready-to-eat food. Wash and sanitise surfaces between tasks." },
      { title: "Personal hygiene", content: "Wash hands for 20 seconds before handling food, after breaks and after touching raw meat. Report illness to your manager before your shift." },
      { title: "Quiz", content: "Pass mark 80%.", quiz: [
        { q: "Cold food must be stored at…", options: ["8°C or below", "5°C or below", "12°C or below"], answer: 1 },
        { q: "Raw meat goes…", options: ["Above cooked food", "Below ready-to-eat food", "Anywhere covered"], answer: 1 },
        { q: "How long should you wash your hands?", options: ["5 seconds", "20 seconds", "1 minute"], answer: 1 },
      ] },
    ],
  },
  {
    title: "Allergen Awareness", description: "The 10 common allergens and how we handle allergy orders.", category: "Compliance", audience: "All", estMinutes: 15, required: true, color: "#B8924A",
    modules: [
      { title: "Common allergens", content: "Peanuts, tree nuts, sesame, soy, gluten (wheat), shellfish, fish, egg, milk and lupin. Many of our sauces contain soy, sesame and wheat." },
      { title: "Handling an allergy order", content: "Write ALLERGY on the docket in Nomni, tell the kitchen verbally, and run the dish yourself. If unsure, never guess: ask the chef." },
      { title: "Quiz", content: "Pass mark 80%.", quiz: [
        { q: "A guest mentions a sesame allergy. You…", options: ["Guess what's safe", "Flag it in Nomni and tell the kitchen", "Tell them to avoid dumplings"], answer: 1 },
        { q: "Our soy sauce contains…", options: ["Wheat", "Nothing", "Milk"], answer: 0 },
      ] },
    ],
  },
  {
    title: "Nomni POS Basics", description: "Taking orders, modifiers, splitting bills and end-of-day.", category: "Systems", audience: "FOH", estMinutes: 20, required: false, color: "#160F3F",
    modules: [
      { title: "Taking an order", content: "Select the table, add items, apply modifiers (e.g. no coriander), then fire. Drinks fire immediately, food by course." },
      { title: "Splitting & payments", content: "Use Split → By item or Equal. Card payments go through the integrated terminal; never key amounts manually." },
      { title: "End of day", content: "Managers run the Z report, count the float and record variances in the closing checklist." },
    ],
  },
  {
    title: "Tea Knowledge 101", description: "Green, oolong, black and pu-erh: brewing and recommending.", category: "Craft", audience: "All", estMinutes: 30, required: false, color: "#2F6B57",
    modules: [
      { title: "The six families", content: "White, green, yellow, oolong, black (red in China) and dark (pu-erh). The difference is oxidation and processing." },
      { title: "Brewing temperatures", content: "Green 75–80°C, oolong 90–95°C, black and pu-erh 95–100°C. Rinse oolong and pu-erh once before the first infusion." },
      { title: "Quiz", content: "Pass mark 80%.", quiz: [
        { q: "Best water for green tea?", options: ["100°C", "75–80°C", "50°C"], answer: 1 },
        { q: "Which tea is rinsed first?", options: ["Pu-erh", "Green", "White"], answer: 0 },
      ] },
    ],
  },
  {
    title: "RSA Refresher", description: "Responsible service of alcohol: house policy and refusal of service.", category: "Compliance", audience: "Bar", estMinutes: 10, required: false, color: "#D7261E",
    modules: [
      { title: "Signs of intoxication", content: "Slurred speech, loss of coordination, loud or aggressive behaviour. Stop service and notify the duty manager." },
      { title: "Refusing service", content: "Be polite and firm, offer water and food, and record the refusal in the incident log." },
    ],
  },
];

export type StepSeed = { type: string; title: string; body: string; links?: DocLink[]; videoUrl?: string; course?: string; quiz?: QuizQuestion[] };
const drive = (label: string): DocLink => ({ label, url: "https://drive.google.com/" });
export const JOURNEYS: { name: string; description: string; color: string; steps: StepSeed[] }[] = [
  {
    name: "FOH New Starter", description: "Front-of-house waiters, hosts and runners.", color: "#D7261E",
    steps: [
      { type: "document", title: "Welcome to the group", body: "A short welcome from the founders, plus a map of our three venues.", links: [drive("Welcome pack (Google Drive)")] },
      { type: "document", title: "Staff handbook", body: "Read the staff handbook: pay cycles, breaks, rostering and leave.", links: [drive("Staff handbook PDF")] },
      { type: "acknowledge", title: "Uniform & grooming policy", body: "Black shirt, black apron (supplied), closed black shoes. Hair tied back, minimal jewellery, no strong fragrance.", links: [drive("Uniform guide")] },
      { type: "video", title: "Tea service video", body: "Watch how we present and pour tea at the table.", videoUrl: "https://www.youtube.com/watch?v=0NdHQdbbQaE" },
      { type: "course", title: "Allergen awareness course", body: "Complete every module of the Allergen Awareness course in Training.", course: "Allergen Awareness" },
      { type: "quiz", title: "House rules quiz", body: "Five quick questions on how we run the floor.", quiz: [
        { q: "Phones on the floor are…", options: ["Fine in your pocket on silent", "Fine to use between tables", "Kept on the table"], answer: 0 },
        { q: "Your shift starts at 5pm. Arrive by…", options: ["5:00pm", "4:50pm, changed and ready", "5:10pm"], answer: 1 },
        { q: "Staff meals are…", options: ["Before or after service", "Whenever you're hungry", "Not provided"], answer: 0 },
        { q: "A guest complains about a dish. You…", options: ["Argue", "Apologise, remove it and tell the manager", "Ignore it"], answer: 1 },
        { q: "Who can approve a discount?", options: ["Any waiter", "The duty manager", "The guest"], answer: 1 },
      ] },
      { type: "acknowledge", title: "Food safety policy", body: "I understand the group's food safety policy, will follow hand-washing rules and will report illness before my shift.", links: [drive("Food safety policy")] },
      { type: "document", title: "Meet your venue", body: "Your manager will walk you through the floor plan, sections, fire exits and first-aid kit on your first shift.", links: [drive("Floor plans")] },
    ],
  },
  {
    name: "Kitchen New Starter", description: "Chefs, cooks and kitchen hands.", color: "#2F6B57",
    steps: [
      { type: "document", title: "Welcome to the kitchen", body: "Kitchen structure, sections and who to ask.", links: [drive("Kitchen welcome pack")] },
      { type: "course", title: "Food Safety Essentials", body: "Complete the Food Safety Essentials course.", course: "Food Safety Essentials" },
      { type: "acknowledge", title: "Knife & equipment safety", body: "I will only use equipment I've been trained on, and will report damaged equipment immediately." },
      { type: "video", title: "Xiao long bao folding", body: "Watch the 18-fold technique we use for every XLB.", videoUrl: "https://www.youtube.com/watch?v=X1C5a_d860U" },
      { type: "quiz", title: "Kitchen safety quiz", body: "Pass mark 80%.", quiz: [
        { q: "Hot holding temperature?", options: ["60°C or above", "40°C", "50°C"], answer: 0 },
        { q: "A chopping board for raw chicken is…", options: ["Yellow", "Any colour", "Green"], answer: 0 },
      ] },
      { type: "acknowledge", title: "Kitchen code of conduct", body: "I agree to the kitchen code of conduct, including cleaning down my station before every break." },
    ],
  },
  {
    name: "Manager Induction", description: "Venue managers and supervisors.", color: "#B8924A",
    steps: [
      { type: "document", title: "Manager handbook", body: "Opening and closing, cash handling, incident reporting.", links: [drive("Manager handbook")] },
      { type: "course", title: "Nomni POS Basics", body: "Complete Nomni POS Basics, including end-of-day.", course: "Nomni POS Basics" },
      { type: "document", title: "Rostering & labour targets", body: "Each venue has a labour % target. Build rosters in this system and publish by Thursday for the following week." },
      { type: "acknowledge", title: "Cash handling policy", body: "I will follow dual-count procedures for floats and banking." },
      { type: "acknowledge", title: "Privacy & guest data", body: "Guest contact data from SevenRooms and functions is confidential and must not leave the system." },
    ],
  },
];

export const SUPPLIERS = [
  { name: "Tea Leaf Imports", contact: "Wendy Ma", email: "orders@tealeafimports.com.au", phone: "03 9000 1001", leadDays: 5 },
  { name: "Footscray Asian Grocer", contact: "Tony Nguyen", email: "sales@fagrocer.com.au", phone: "03 9000 1002", leadDays: 1 },
  { name: "Melbourne Meat Co.", contact: "Craig Dunn", email: "orders@melbmeat.com.au", phone: "03 9000 1003", leadDays: 2 },
  { name: "Seafood Direct Vic", contact: "Anna Pappas", email: "hello@seafooddirect.com.au", phone: "03 9000 1004", leadDays: 1 },
  { name: "Bar & Beverage Supply", contact: "James Hill", email: "trade@barbev.com.au", phone: "03 9000 1005", leadDays: 3 },
  { name: "EcoPack Hospitality", contact: "Priya Shah", email: "orders@ecopack.com.au", phone: "03 9000 1006", leadDays: 4 },
];

/** [name, category, unit, cost, supplierIndex, par] */
export const ITEMS: [string, string, string, number, number, number][] = [
  ["Tie Guan Yin oolong", "Tea", "kg", 120, 0, 3],
  ["Jasmine pearls", "Tea", "kg", 145, 0, 2],
  ["Aged pu-erh", "Tea", "kg", 180, 0, 2],
  ["Longjing green tea", "Tea", "kg", 160, 0, 2],
  ["Chrysanthemum flowers", "Tea", "kg", 48, 0, 2],
  ["Pork mince (XLB)", "Protein", "kg", 14.5, 2, 25],
  ["Prawn meat", "Protein", "kg", 32, 3, 10],
  ["Chicken thigh", "Protein", "kg", 11, 2, 15],
  ["Beef brisket", "Protein", "kg", 19, 2, 8],
  ["Dumpling flour", "Dry goods", "25kg bag", 38, 1, 4],
  ["Jasmine rice", "Dry goods", "10kg bag", 24, 1, 5],
  ["Light soy sauce", "Sauces", "L", 6.5, 1, 12],
  ["Chinkiang vinegar", "Sauces", "L", 7.8, 1, 8],
  ["Chilli oil (house)", "Sauces", "L", 9, 1, 6],
  ["Sesame oil", "Sauces", "L", 12, 1, 5],
  ["Bok choy", "Produce", "kg", 5.5, 1, 10],
  ["Spring onion", "Produce", "bunch", 1.2, 1, 30],
  ["Ginger", "Produce", "kg", 9, 1, 4],
  ["Garlic", "Produce", "kg", 11, 1, 4],
  ["Tsingtao 330ml", "Beverage", "carton", 52, 4, 6],
  ["House red (Shiraz)", "Beverage", "bottle", 14, 4, 24],
  ["Plum wine", "Beverage", "bottle", 22, 4, 8],
  ["Soft drinks assorted", "Beverage", "carton", 28, 4, 5],
  ["Takeaway containers", "Packaging", "sleeve", 18, 5, 10],
  ["Chopsticks (bamboo)", "Packaging", "box", 26, 5, 6],
  ["Paper napkins", "Packaging", "carton", 34, 5, 3],
];

export const CHECKLISTS: { name: string; dueTime: string; items: ChecklistItem[] }[] = [
  { name: "Opening checklist", dueTime: "10:30", items: [
    { id: "o1", section: "Front of house", text: "Tables set, chopsticks and tea cups polished" },
    { id: "o2", section: "Front of house", text: "Bathrooms checked and stocked" },
    { id: "o3", section: "Tea station", text: "Urns on and at temperature" },
    { id: "o4", section: "Tea station", text: "Tea canisters topped up" },
    { id: "o5", section: "Systems", text: "Nomni POS and terminals online" },
    { id: "o6", section: "Systems", text: "SevenRooms bookings reviewed for today" },
  ] },
  { name: "Food safety temperature log", dueTime: "12:00", items: [
    { id: "t1", section: "Fridges", text: "Walk-in cool room at 5°C or below" },
    { id: "t2", section: "Fridges", text: "Under-bench fridges at 5°C or below" },
    { id: "t3", section: "Hot holding", text: "Bain-marie at 60°C or above" },
    { id: "t4", section: "Deliveries", text: "Chilled deliveries probed and logged" },
  ] },
  { name: "Closing checklist", dueTime: "22:30", items: [
    { id: "c1", section: "Kitchen", text: "Woks and steamers cleaned" },
    { id: "c2", section: "Kitchen", text: "All food labelled, dated and stored" },
    { id: "c3", section: "Front of house", text: "Floors swept and mopped" },
    { id: "c4", section: "Cash", text: "Z report run, float counted" },
    { id: "c5", section: "Security", text: "Back door locked, alarm set" },
  ] },
];

export const SOPS: { name: string; description: string; icon: string; managersOnly: boolean; docs: [string, string][] }[] = [
  { name: "Opening & Closing", description: "Step-by-step open and close routines", icon: "door", managersOnly: false, docs: [
    ["Opening the venue", "1. Disarm alarm and turn on lights.\n2. Turn on tea urns (allow 20 minutes).\n3. Complete the opening checklist in this app.\n4. Brief the team at the pre-shift huddle."],
    ["Closing the venue", "1. Last orders 30 minutes before close.\n2. Complete the closing checklist.\n3. Lock up and set alarm. Text the venue manager when done."],
  ] },
  { name: "Tea Service", description: "How we brew, present and pour", icon: "leaf", managersOnly: false, docs: [
    ["Brewing guide", "Green 75–80°C for 2 min. Oolong 95°C, rinse then 45 sec infusions. Pu-erh 100°C, rinse twice."],
    ["Presenting tea at the table", "Present the pot handle-right, pour the first cup for the host, top up without being asked."],
  ] },
  { name: "Kitchen Standards", description: "Recipes, plating and station setup", icon: "chef", managersOnly: false, docs: [
    ["Xiao long bao spec", "Wrapper 8g, filling 16g, 18 folds. Steam 7 minutes on high. Serve with ginger vinegar."],
    ["Station setup", "Mise en place complete 30 minutes before service. Label and date everything."],
  ] },
  { name: "Food Safety", description: "Temperatures, allergens and cleaning", icon: "shield", managersOnly: false, docs: [
    ["Allergy orders", "Flag ALLERGY in Nomni, tell the chef, run the dish yourself."],
    ["Cleaning schedule", "Daily: benches, floors, bathrooms. Weekly: cool room shelves, exhaust filters."],
  ] },
  { name: "Cash & Banking", description: "Managers only", icon: "lock", managersOnly: true, docs: [
    ["Float & banking", "Float is $400 per till. Dual count at close. Banking bag sealed and logged daily."],
  ] },
  { name: "HR & Payroll", description: "Managers only", icon: "users", managersOnly: true, docs: [
    ["Timesheets", "Approve timesheets by Monday 10am. Payroll runs fortnightly on Wednesday."],
    ["Hospitality Award basics", "Check penalty rates for weekends and public holidays before publishing the roster."],
  ] },
];

export const ANNOUNCEMENTS = [
  { title: "Welcome to the new group system", body: "Rosters, training, checklists and chat now live in one place. Your onboarding steps are waiting on your first login.", pinned: true, venue: null },
  { title: "Lunar New Year menu tasting", body: "All FOH staff: menu tasting Tuesday 3pm at South Yarra. Please wear uniform.", pinned: false, venue: "south-yarra" },
  { title: "New Nomni terminals in the CBD", body: "Two new card terminals arrive Friday. Managers will run a 10-minute walkthrough at the huddle.", pinned: false, venue: "cbd" },
  { title: "David's: Shanghai banquet nights", body: "Every Thursday this month we're running the 8-course Shanghai banquet. Pre-shift tasting at 4:30pm.", pinned: false, venue: "davids" },
  { title: "Food safety audit next week", body: "Council inspection is due. Keep temperature logs up to date in Checklists.", pinned: false, venue: null },
];

export const CHAT = [
  { name: "South Yarra Team", color: "#D7261E", venue: "south-yarra", msgs: ["Who can cover Saturday lunch? 🙏", "I can do 11–4", "Legend, thanks Ethan", "Reminder: tasting Tuesday 3pm"] },
  { name: "CBD Team", color: "#B8924A", venue: "cbd", msgs: ["Terminals arrived early!", "Nice, I'll run the walkthrough at 4:45", "Can someone restock jasmine pearls?"] },
  { name: "David's Team", color: "#160F3F", venue: "davids", msgs: ["Banquet bookings are at 64 for Thursday", "We'll need an extra runner", "I'll add Ruby to the roster"] },
  { name: "Managers", color: "#2F6B57", venue: null, msgs: ["Labour came in at 29% for South Yarra last week", "CBD at 31%, bit high with the training shifts", "All good, keep it under 30 this week"] },
];

export const EVENTS = [
  { venue: "south-yarra", title: "Chen family birthday banquet", type: "private", day: 2, start: "18:30", end: "22:00", guests: 28, area: "Upstairs dining room", contactName: "Michelle Chen", contactPhone: "0412 555 101", value: 3360 },
  { venue: "south-yarra", title: "Yum cha masterclass", type: "event", day: 6, start: "11:00", end: "13:30", guests: 16, area: "Tea bar", contactName: "Bookings via SevenRooms", contactPhone: null, value: 1440 },
  { venue: "cbd", title: "Deloitte team lunch", type: "function", day: 3, start: "12:00", end: "14:30", guests: 40, area: "Full venue (buyout)", contactName: "Sarah Mitchell", contactPhone: "0423 555 202", value: 4200 },
  { venue: "cbd", title: "Tea pairing dinner", type: "event", day: 9, start: "19:00", end: "22:00", guests: 24, area: "Main dining", contactName: "Ticketed", contactPhone: null, value: 3120 },
  { venue: "davids", title: "Shanghai banquet night", type: "event", day: 4, start: "18:00", end: "22:30", guests: 64, area: "Whole restaurant", contactName: "Walk-ins + SevenRooms", contactPhone: null, value: 6400 },
  { venue: "davids", title: "Engagement party", type: "private", day: 11, start: "19:00", end: "23:00", guests: 45, area: "Back room", contactName: "James & Lily Park", contactPhone: "0438 555 303", value: 5400 },
  { venue: "south-yarra", title: "Flex catering: office platter order", type: "function", day: 1, start: "11:30", end: "12:00", guests: 30, area: "Pick-up", contactName: "Flex Catering order #4821", contactPhone: null, value: 780 },
];

export const INTEGRATIONS = [
  { key: "nomni", name: "Nomni POS" },
  { key: "sevenrooms", name: "SevenRooms" },
  { key: "flex", name: "Flex Catering" },
  { key: "monday", name: "Monday.com" },
  { key: "excel", name: "Excel / CSV" },
  { key: "gdrive", name: "Google Drive" },
];
