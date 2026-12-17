import type {
  AnimCategory,
  CameraModeId,
  CharacterAssetId,
  EnvironmentId,
  MusicTrackId,
  PropAssetId,
  VehicleAssetId,
} from "./catalog";

export type StudioId =
  | "storyboard"
  | "creator"
  | "cinematic"
  | "documentary"
  | "geopolitical"
  | "battle"
  | "action"
  | "story"
  | "strategy"
  | "explainer"
  | "history"
  | "free";

export interface StudioProfile {
  id: StudioId;
  name: string;
  en: string;
  tagline: string;
  desc: string;
  accent: string;
  characters: CharacterAssetId[];
  vehicles: VehicleAssetId[];
  props: PropAssetId[];
  environments: EnvironmentId[];
  cameras: CameraModeId[];
  music: MusicTrackId[];
  animCategory: AnimCategory;
}

export const STUDIOS: Record<StudioId, StudioProfile> = {
  storyboard: {
    id: "storyboard",
    name: "وضع القصص والمشاهد السريعة",
    en: "STORYBOARD & PREVIS",
    tagline: "تخطيط اللقطات والانتقالات والزوايا بسرعة احترافية",
    desc: "لتحويل الفكرة فورًا إلى لقطات متتابعة مع ضبط الكاميرا والتوقيت والحركة الأولية.",
    accent: "#f5924d",
    characters: ["zaid", "layla", "dania", "rashid", "salim"],
    vehicles: ["sedan", "jeep", "helicopter", "cargo_plane"],
    props: ["podium", "screen", "street_lamp", "flag"],
    environments: ["studio_stage", "city_plaza", "airport_terminal", "aleppo_street"],
    cameras: ["establishing", "two_shot", "over_shoulder", "close_up", "crane_rise"],
    music: ["emotional_piano", "epic_tension", "tech_pulse"],
    animCategory: "express",
  },
  creator: {
    id: "creator",
    name: "وضع صانعي المحتوى",
    en: "CREATOR STUDIO",
    tagline: "قوالب جاهزة وإضاءة سريعة ومؤثرات جاهزة للنشر",
    desc: "لصنّاع المحتوى والمراجعات والعروض الإعلانية: كاميرات ديناميكية، ألوان جاهزة، وتصدير سريع.",
    accent: "#ff6f61",
    characters: ["zaid", "layla", "robot", "cameraman", "dania"],
    vehicles: ["sedan", "motorcycle", "drone", "jeep"],
    props: ["screen", "podium", "street_lamp", "campfire"],
    environments: ["tech_lab", "studio_stage", "city_plaza", "desert_front"],
    cameras: ["orbit_dramatic", "push_in", "low_hero", "ground_level", "close_up"],
    music: ["tech_pulse", "heroic_brass", "emotional_piano"],
    animCategory: "express",
  },
  cinematic: {
    id: "cinematic",
    name: "الوضع السينمائي الاحترافي",
    en: "CINEMATIC PRO",
    tagline: "إخراج متكامل بالكاميرات والإضاءة والطبقات ومعالجة الألوان",
    desc: "بيئة الإخراج السينمائي الكاملة: مفاتيح حركة، إضاءة ثلاثية النقاط، عدسات وعمق ميدان، وتدرج ألوان احترافي.",
    accent: "#f2c14e",
    characters: ["rashid", "tariq", "dania", "shadow", "guardian", "medic", "yusuf"],
    vehicles: ["tank", "helicopter", "jeep", "sedan", "ambulance", "fighter_jet"],
    props: ["glass_wall", "fuel_barrel", "street_lamp", "campfire", "wooden_crate"],
    environments: ["aleppo_street", "city_plaza", "harbor_docks", "coast_beach", "industrial_zone"],
    cameras: ["establishing", "handheld_action", "dutch_tension", "vertigo", "crane_rise", "close_up"],
    music: ["epic_tension", "heartbeat", "sad_strings", "city_rain"],
    animCategory: "combat",
  },
  documentary: {
    id: "documentary",
    name: "الوضع الوثائقي والتفسيري",
    en: "DOCUMENTARY STUDIO",
    tagline: "سرد منظم وشاشات بيانات وتعليق صوتي وتتابع زمني واضح",
    desc: "للمحتوى العلمي والوثائقي والتقني: شخصيات مقدّمة، شاشات عرض، خرائط، وتعليق صوتي متزامن.",
    accent: "#7db4ff",
    characters: ["layla", "zaid", "doctor", "teacher", "scholar", "robot"],
    vehicles: ["drone", "cargo_plane", "sedan", "warship"],
    props: ["screen", "podium", "flag", "market_stall"],
    environments: ["tech_lab", "command_room", "studio_stage", "industrial_zone", "aleppo_street"],
    cameras: ["two_shot", "push_in", "pull_back", "top_tactical", "close_up"],
    music: ["emotional_piano", "tech_pulse", "oud_melody", "mystery_drone"],
    animCategory: "express",
  },
  geopolitical: {
    id: "geopolitical",
    name: "الوضع الجيوسياسي والتاريخي",
    en: "GEOPOLITICAL & HISTORY",
    tagline: "تحليلات استراتيجية وخرائط عمليات وملاحم تاريخية وعسكرية",
    desc: "لشرح الصراعات والمضايق والخطط العسكرية والمشاهد التاريخية بالسفن والطائرات والمدرعات والفرسان.",
    accent: "#4fd1c5",
    characters: ["general", "fares", "sultan", "knight", "scholar", "caravan", "pilot"],
    vehicles: ["warship", "patrol_boat", "tank", "apc", "launcher", "fighter_jet", "cargo_plane", "drone"],
    props: ["flag", "watchtower", "sandbags", "tent", "barrier"],
    environments: ["war_map", "command_room", "coast_beach", "harbor_docks", "palace_hall", "desert_front", "airbase"],
    cameras: ["top_tactical", "birds_eye", "crane_rise", "establishing", "low_hero"],
    music: ["war_drums", "epic_tension", "heroic_brass", "oud_melody"],
    animCategory: "combat",
  },
  battle: {
    id: "battle",
    name: "استوديو المعارك",
    en: "BATTLE STUDIO",
    tagline: "دبابات وراجمات ومروحيات وجنود على جبهة واحدة",
    desc: "للمشاهد العسكرية الواسعة: تقدّم آليات، قصف، غطاء جوي، وجنود يتحركون بين السواتر.",
    accent: "#f5924d",
    characters: ["rashid", "fares", "tariq", "sniper", "medic", "general", "pilot"],
    vehicles: ["tank", "apc", "launcher", "artillery", "helicopter", "fighter_jet", "cargo_plane", "drone", "warship", "patrol_boat", "jeep", "truck"],
    props: ["sandbags", "barrier", "fuel_barrel", "watchtower", "tent", "flag"],
    environments: ["aleppo_street", "desert_front", "airbase", "mountain_pass", "coast_beach"],
    cameras: ["establishing", "handheld_action", "crane_rise", "dolly_track", "low_hero", "top_tactical"],
    music: ["war_drums", "epic_tension", "heroic_brass", "heartbeat"],
    animCategory: "combat",
  },
  action: {
    id: "action",
    name: "استوديو الأكشن",
    en: "ACTION STUDIO",
    tagline: "مطاردات وقتال قريب وزجاج يتهشّم",
    desc: "للاشتباك بالأيدي والمطاردات: لكم وركل ومراوغة وقفز، دراجات وسيارات، وكاميرا محمولة.",
    accent: "#ff6f61",
    characters: ["tariq", "shadow", "guardian", "rashid", "sniper", "knight"],
    vehicles: ["motorcycle", "jeep", "sedan", "helicopter", "patrol_boat"],
    props: ["glass_wall", "wooden_crate", "fuel_barrel", "street_lamp", "barrier"],
    environments: ["city_plaza", "harbor_docks", "industrial_zone", "forest_dawn"],
    cameras: ["handheld_action", "rear_follow", "whip_pan", "dutch_tension", "ground_level", "orbit_dramatic"],
    music: ["heartbeat", "war_drums", "mystery_drone", "city_rain"],
    animCategory: "combat",
  },
  story: {
    id: "story",
    name: "استوديو القصص",
    en: "STORY STUDIO",
    tagline: "حوار ومشاعر ولحظات إنسانية",
    desc: "للدراما والسرد: أمّ وطفل وشيخ وصحفية، بكاء ودعاء ووداع، ولقطات قريبة وثنائية.",
    accent: "#f2c14e",
    characters: ["dania", "salim", "yusuf", "umm_khaled", "farmer", "merchant", "zaid", "layla"],
    vehicles: ["sedan", "truck", "ambulance"],
    props: ["palm_tree", "campfire", "market_stall", "street_lamp", "tent"],
    environments: ["green_village", "aleppo_street", "coast_beach", "airport_terminal", "studio_stage"],
    cameras: ["close_up", "two_shot", "over_shoulder", "pull_back", "side_profile", "push_in"],
    music: ["emotional_piano", "sad_strings", "oud_melody", "night_crickets"],
    animCategory: "express",
  },
  strategy: {
    id: "strategy",
    name: "استوديو الخرائط",
    en: "STRATEGY STUDIO",
    tagline: "اشرح الحرب والخطط من الأعلى",
    desc: "لشرح العمليات على خريطة: محاور تقدّم، كماشة، ضربات جوية، ونصوص مرحلية بكاميرا علوية.",
    accent: "#4fd1c5",
    characters: ["general", "fares", "pilot"],
    vehicles: ["tank", "apc", "launcher", "artillery", "fighter_jet", "cargo_plane", "warship", "patrol_boat", "drone", "helicopter", "truck"],
    props: ["flag", "watchtower", "fuel_barrel", "sandbags", "tent"],
    environments: ["war_map", "command_room", "desert_front", "airbase", "coast_beach"],
    cameras: ["top_tactical", "birds_eye", "crane_rise", "establishing", "pull_back"],
    music: ["tech_pulse", "epic_tension", "heroic_brass", "war_drums"],
    animCategory: "express",
  },
  explainer: {
    id: "explainer",
    name: "استوديو الشروحات",
    en: "EXPLAINER STUDIO",
    tagline: "تقنية وكتب وتنمية ذاتية بمقدّمين وشاشات",
    desc: "للمحتوى التعليمي: مقدّم يتحدث ويشير، شاشة عرض، آلي مساعد، ونصوص تظهر في وقتها.",
    accent: "#7db4ff",
    characters: ["layla", "zaid", "doctor", "teacher", "businessman", "robot", "cameraman"],
    vehicles: ["drone", "sedan", "ambulance"],
    props: ["screen", "podium", "street_lamp"],
    environments: ["tech_lab", "command_room", "studio_stage", "city_plaza", "industrial_zone"],
    cameras: ["close_up", "push_in", "two_shot", "orbit_dramatic", "over_shoulder", "vertigo"],
    music: ["tech_pulse", "emotional_piano", "heroic_brass", "mystery_drone"],
    animCategory: "express",
  },
  history: {
    id: "history",
    name: "استوديو التاريخ",
    en: "HISTORY STUDIO",
    tagline: "سلاطين وفرسان وعلماء وقوافل",
    desc: "للملاحم والسير: مجلس حكم، مشورة عالم، قافلة تعبر الصحراء، وكمين على الطريق.",
    accent: "#a8c66c",
    characters: ["sultan", "knight", "scholar", "sage", "caravan", "merchant", "salim", "guardian", "shadow"],
    vehicles: [],
    props: ["tent", "campfire", "flag", "market_stall", "palm_tree", "watchtower"],
    environments: ["palace_hall", "desert_front", "aleppo_street", "green_village", "mountain_pass"],
    cameras: ["establishing", "low_hero", "orbit_dramatic", "two_shot", "crane_rise", "pull_back"],
    music: ["oud_melody", "heroic_brass", "desert_wind", "sad_strings"],
    animCategory: "express",
  },
  free: {
    id: "free",
    name: "الاستوديو الحر",
    en: "OPEN STUDIO",
    tagline: "كل المكتبة في مكان واحد بلا قيود",
    desc: "مساحة مفتوحة تجمع كل الشخصيات والآليات والبيئات والمشاهد الجاهزة من جميع الاستوديوهات.",
    accent: "#f5924d",
    characters: [],
    vehicles: [],
    props: [],
    environments: [],
    cameras: [],
    music: [],
    animCategory: "move",
  },
};

export const PRODUCTION_MODE_ORDER: StudioId[] = ["storyboard", "creator", "cinematic", "documentary", "geopolitical"];
export const STUDIO_ORDER: StudioId[] = ["cinematic", "storyboard", "creator", "documentary", "geopolitical", "battle", "action", "story", "strategy", "explainer", "history", "free"];
