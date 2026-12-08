// ===== Categories and objects used by the AR page and the Room Planner. =====
// To add an object: put a .glb file (real-world size, in meters) in the "models" folder
// and add a line below with the category it belongs to.
export const categories = [
  { id: "furniture", name: "Furniture",              icon: "🛋️" },
  { id: "office",    name: "Classroom & Office",     icon: "🏫" },
  { id: "games",     name: "Games & Recreation",     icon: "🎮" },
  { id: "bedroom",   name: "Bedroom",                icon: "🛏️" },
  { id: "fitness",   name: "Fitness Equipment",      icon: "🏋️" },
  { id: "kitchen",   name: "Kitchen & Appliances",   icon: "🍳" },
  { id: "decor",     name: "Decor & Lighting",       icon: "🪴" },
  { id: "dividers",  name: "Space Dividers",         icon: "🧱" },
  { id: "outdoor",   name: "Outdoor & Landscape",    icon: "🌳" },
  { id: "pools",     name: "Pools & Leisure",        icon: "🏊" },
];

const m = (id, name, icon, cat, file) => ({ id, name, icon, cat, file: "models/" + file + ".glb" });
export const objects = [
  // Furniture
  m("sofa",            "Sofa",                    "🛋️", "furniture", "Sofa"),
  m("sofa-chair",      "Armchair",                "💺", "furniture", "SheenChair"),
  m("fancy-chair",     "Fancy Chair",             "🪑", "furniture", "ChairDamaskPurplegold"),
  m("coffee-table",    "Coffee Table",            "☕", "furniture", "CoffeeTable"),
  m("dining-table",    "Dining Table",            "🍽️", "furniture", "DiningTable"),
  m("bookshelf",       "Bookshelf",               "📚", "furniture", "Bookshelf"),
  m("cabinet",         "Cabinet",                 "🗄️", "furniture", "Cabinet"),
  m("wardrobe",        "Wardrobe",                "🚪", "furniture", "Wardrobe"),
  // Classroom & office
  m("student-desk",    "Student Desk",            "✏️", "office", "StudentDesk"),
  m("office-chair",    "Office Chair",            "🪑", "office", "OfficeChair"),
  m("conference",      "Conference Table",        "👥", "office", "ConferenceTable"),
  m("lectern",         "Lectern",                 "🎤", "office", "Lectern"),
  m("whiteboard",      "Whiteboard (wall)",       "📋", "office", "Whiteboard"),
  m("filing-cabinet",  "Filing Cabinet",          "🗃️", "office", "FilingCabinet"),
  // Games & recreation
  m("table-tennis",    "Table Tennis Table",      "🏓", "games", "TableTennisTable"),
  m("pool-table",      "Pool Table",              "🎱", "games", "PoolTable"),
  m("snooker",         "Snooker Table",           "🎱", "games", "SnookerTable"),
  m("foosball",        "Foosball Table",          "⚽", "games", "FoosballTable"),
  m("air-hockey",      "Air Hockey Table",        "🏒", "games", "AirHockeyTable"),
  m("arcade",          "Arcade Machine",          "🕹️", "games", "ArcadeMachine"),
  m("gaming-desk",     "Gaming Desk",             "🖥️", "games", "GamingDesk"),
  m("toy-car",         "Toy Car",                 "🚗", "games", "ToyCar"),
  // Bedroom
  m("king-bed",        "King Size Bed",           "🛏️", "bedroom", "KingBed"),
  m("queen-bed",       "Queen Size Bed",          "🛏️", "bedroom", "QueenBed"),
  m("bunk-bed",        "Bunk Bed",                "🪜", "bedroom", "BunkBed"),
  m("bedside-table",   "Bedside Table",           "🛋️", "bedroom", "BedsideTable"),
  m("dresser",         "Dresser",                 "🪞", "bedroom", "Dresser"),
  // Fitness equipment
  m("treadmill",       "Treadmill",               "🏃", "fitness", "Treadmill"),
  m("exercise-bike",   "Exercise Bike",           "🚴", "fitness", "ExerciseBike"),
  m("weight-bench",    "Weight Bench",            "🏋️", "fitness", "WeightBench"),
  m("dumbbell-rack",   "Dumbbell Rack",           "💪", "fitness", "DumbbellRack"),
  m("yoga-mat",        "Yoga Mat",                "🧘", "fitness", "YogaMat"),
  // Kitchen & appliances
  m("refrigerator",    "Refrigerator",            "🧊", "kitchen", "Refrigerator"),
  m("kitchen-island",  "Kitchen Island",          "🏝️", "kitchen", "KitchenIsland"),
  m("countertop",      "Countertop",              "🚰", "kitchen", "Countertop"),
  m("microwave",       "Microwave",               "📟", "kitchen", "Microwave"),
  m("vending",         "Vending Machine",         "🥤", "kitchen", "VendingMachine"),
  m("bottle",          "Bottle",                  "🍾", "kitchen", "WaterBottle"),
  // Decor & lighting
  m("indoor-plant",    "Indoor Plant",            "🪴", "decor", "IndoorPlant"),
  m("floor-lamp",      "Floor Lamp",              "💡", "decor", "FloorLamp"),
  m("rug",             "Rug",                     "🟥", "decor", "Rug"),
  m("sculpture",       "Sculpture",               "🗿", "decor", "Sculpture"),
  m("wall-art",        "Wall Art",                "🖼️", "decor", "WallArt"),
  m("lantern",         "Lantern",                 "🏮", "decor", "Lantern"),
  // Space dividers
  m("partition",       "Freestanding Partition",  "🧱", "dividers", "Partition"),
  m("folding-screen",  "Folding Screen",          "🪟", "dividers", "FoldingScreen"),
  m("movable-board",   "Movable Whiteboard",      "📋", "dividers", "MovableWhiteboard"),
  m("planter-divider", "Planter Divider",         "🌿", "dividers", "PlanterDivider"),
  // Outdoor & landscape
  m("picnic-table",    "Picnic Table",            "🧺", "outdoor", "PicnicTable"),
  m("park-bench",      "Park Bench",              "🪑", "outdoor", "ParkBench"),
  m("planter",         "Planter",                 "🌳", "outdoor", "Planter"),
  m("pergola",         "Pergola",                 "⛩️", "outdoor", "Pergola"),
  m("bicycle-rack",    "Bicycle Rack",            "🚲", "outdoor", "BicycleRack"),
  // Pools & leisure
  m("above-pool",      "Above-ground Pool",       "🏊", "pools", "AboveGroundPool"),
  m("pool",            "Swimming Pool with Deck", "🏖️", "pools", "SwimmingPool"),
  m("hot-tub",         "Hot Tub",                 "♨️", "pools", "HotTub"),
  m("lounge-chair",    "Lounge Chair",            "🛏️", "pools", "LoungeChair"),
  m("umbrella",        "Pool Umbrella",           "⛱️", "pools", "PoolUmbrella"),
];
