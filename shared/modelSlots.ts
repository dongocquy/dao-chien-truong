export type ModelSlotCategory = 'character' | 'npc' | 'enemy' | 'prop';

export type ModelSlotId =
  | 'player'
  | 'drone'
  | 'robot_dog'
  | 'npc_commander'
  | 'npc_armorer'
  | 'npc_medic'
  | 'enemy_soldier'
  | 'enemy_sniper'
  | 'enemy_flamer'
  | 'enemy_turret'
  | 'enemy_heavy_mech'
  | 'enemy_frost_golem'
  | 'enemy_magma_tank'
  | 'enemy_convoy_truck'
  | 'enemy_zone_boss'
  | 'enemy_rim_overlord'
  | 'prop_tree'
  | 'prop_tree_palm'
  | 'prop_tree_sakura'
  | 'prop_tree_pine'
  | 'prop_tree_snow_pine'
  | 'prop_cactus'
  | 'prop_rock'
  | 'prop_rock_desert'
  | 'prop_rock_ice'
  | 'prop_rock_volcanic'
  | 'prop_crystal'
  | 'prop_building'
  | 'prop_tent_forge'
  | 'prop_tent_med'
  | 'prop_pillar'
  | 'prop_steel_pylon'
  | 'prop_crate'
  | 'prop_barricade'
  | 'prop_wreck'
  | 'prop_stump'
  | 'prop_campfire'
  | 'prop_lamp'
  | 'prop_bush'
  | 'prop_flower'
  | 'prop_airdrop'
  | 'dungeon_portal'
  | 'dungeon_chest';

export interface ModelSlotMeta {
  id: ModelSlotId;
  category: ModelSlotCategory;
  label: string;
  description: string;
  defaultTargetHeight: number;
  /** Maximum horizontal width/depth envelope in meters matching game design & collision radius */
  defaultMaxFootprint: number;
  supportsRig: boolean;
  defaultRigType: 'biped' | 'quadruped';
  suggestedPrompt: string;
}

export interface ModelSlotConfig {
  enabled: boolean;
  /** Primary .glb URL (/api/assets/<id> or https://...) — mesh + optional animations */
  modelUrl: string;
  /** Optional separate Walk animation .glb exported from Tripo Studio */
  walkAnimUrl: string;
  /** Optional separate Run animation .glb exported from Tripo Studio */
  runAnimUrl: string;
  /** Optional separate Attack / Shoot animation .glb */
  attackAnimUrl: string;
  /** Normalized 3D height in meters (auto-fits any Tripo scale) */
  targetHeight: number;
  /** Fine scale multiplier (0.2..5) */
  scale: number;
  /** Vertical offset in meters (-2..3) */
  yOffset: number;
  /** Yaw orientation offset in degrees (-180..180) */
  rotationYDeg: number;
  /** Optional clip name overrides (blank = auto-detect) */
  idleClip: string;
  walkClip: string;
  runClip: string;
  attackClip: string;
  /** Human-readable asset label or filename */
  assetName: string;
  /** Linked Tripo3D task ID if generated via API */
  tripoTaskId: string;
}

export interface StoredModelAssetSummary {
  id: string;
  name: string;
  url: string;
  source: 'local' | 'tripo';
  byteSize: number;
  tripoTaskId: string | null;
  createdAt: string;
  createdBy: string;
}

export const MODEL_SLOT_CATALOG: ModelSlotMeta[] = [
  {
    id: 'player',
    category: 'character',
    label: 'Chiến Binh Commando (Nhân vật chính)',
    description: 'Nhân vật người chơi điều khiển góc nhìn thứ 3 (hỗ trợ Đứng / Đi / Chạy / Bắn)',
    defaultTargetHeight: 1.92,
    defaultMaxFootprint: 1.45,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized tactical commando soldier in red and dark slate armor, red headband, holding assault rifle, T-pose, clean game-ready 3D character',
  },
  {
    id: 'drone',
    category: 'character',
    label: 'Drone Chiến Thuật',
    description: 'Drone bay hỗ trợ bắn quái và tự động nhặt chiến lợi phẩm',
    defaultTargetHeight: 0.72,
    defaultMaxFootprint: 1.15,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Futuristic compact military quadcopter combat drone with cyan glowing scanner lens and sleek carbon armor, game-ready 3D asset',
  },
  {
    id: 'robot_dog',
    category: 'character',
    label: 'Chó Robot K9',
    description: 'Đồng hành 4 chân tấn công tầm gần và bắn tháp pháo lưng',
    defaultTargetHeight: 1.05,
    defaultMaxFootprint: 1.75,
    supportsRig: true,
    defaultRigType: 'quadruped',
    suggestedPrompt:
      'Tactical military robot dog K9 unit with amber visor and compact dorsal turret, stylized sci-fi 3D game asset',
  },
  {
    id: 'npc_commander',
    category: 'npc',
    label: 'NPC Chỉ Huy Căn Cứ',
    description: 'Chỉ huy đứng tại Căn Cứ Địa Cầu giao nhiệm vụ & đấu trường',
    defaultTargetHeight: 1.95,
    defaultMaxFootprint: 1.45,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Sci-fi military base commander officer in tactical trench coat and cap, T-pose, game-ready 3D character',
  },
  {
    id: 'npc_armorer',
    category: 'npc',
    label: 'NPC Thợ Rèn Vũ Khí',
    description: 'Kỹ sư nâng cấp vũ khí, giáp trụ và đồng hành tại Căn Cứ',
    defaultTargetHeight: 1.9,
    defaultMaxFootprint: 1.45,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Sci-fi weaponsmith engineer with welding visor and armored tool vest, T-pose, game-ready 3D character',
  },
  {
    id: 'npc_medic',
    category: 'npc',
    label: 'NPC Bác Sĩ Chiến Trường',
    description: 'Quân y cung cấp túi máu và hồi phục tại Căn Cứ',
    defaultTargetHeight: 1.88,
    defaultMaxFootprint: 1.45,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Futuristic field combat medic in white and emerald tactical armor with medical backpack, T-pose, game-ready 3D character',
  },
  {
    id: 'enemy_soldier',
    category: 'enemy',
    label: 'Quái: Lính Xung Kích',
    description: 'Bộ binh Red Falcon xuất hiện ngoài bản đồ và trong Bí Cảnh',
    defaultTargetHeight: 1.88,
    defaultMaxFootprint: 1.45,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Evil Red Falcon syndicate armored trooper soldier with crimson glowing visor, T-pose, game-ready 3D enemy',
  },
  {
    id: 'enemy_sniper',
    category: 'enemy',
    label: 'Quái: Xạ Thủ Bắn Tỉa',
    description: 'Lính bắn tỉa tầm xa có tia laser ngắm mục tiêu',
    defaultTargetHeight: 1.9,
    defaultMaxFootprint: 1.55,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stealth sci-fi sniper trooper in dark cloak and tactical recon helmet with cyan optics, T-pose, game-ready 3D model',
  },
  {
    id: 'enemy_flamer',
    category: 'enemy',
    label: 'Quái: Lính Phun Lửa',
    description: 'Đơn vị cận chiến trang bị bình nhiên liệu áp sát phun lửa',
    defaultTargetHeight: 1.95,
    defaultMaxFootprint: 1.55,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Heavy pyro trooper in hazard orange armor with twin fuel tanks on back, T-pose, game-ready 3D character',
  },
  {
    id: 'enemy_turret',
    category: 'enemy',
    label: 'Quái: Tháp Pháo Tự Động',
    description: 'Tháp pháo cố định trong Hầm Căn Cứ & cứ điểm địch',
    defaultTargetHeight: 1.55,
    defaultMaxFootprint: 1.85,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Automated sci-fi twin-barrel heavy defense gun turret on armored tripod base, crimson highlights, 3D game prop',
  },
  {
    id: 'enemy_heavy_mech',
    category: 'enemy',
    label: 'Quái: Cơ Giáp Hạng Nặng',
    description: 'Robot chiến đấu hạng nặng giáp dày bắn đạn pháo',
    defaultTargetHeight: 2.55,
    defaultMaxFootprint: 2.35,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Bulky armored bipedal military combat mech walker with dark steel plating and glowing red core, T-pose, 3D game asset',
  },
  {
    id: 'enemy_frost_golem',
    category: 'enemy',
    label: 'Quái: Người Đá Băng Giá',
    description: 'Quái tinh thể băng tại Động Tinh Thể & vùng tuyết',
    defaultTargetHeight: 2.45,
    defaultMaxFootprint: 2.25,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Crystalline frost ice golem monster with glowing cyan shards and massive fists, T-pose, stylized 3D game creature',
  },
  {
    id: 'enemy_magma_tank',
    category: 'enemy',
    label: 'Quái: Xe Tăng Nham Thạch',
    description: 'Xe tăng thiết giáp hạng nặng tại vùng núi lửa & Lõi Nham Thạch',
    defaultTargetHeight: 2.0,
    defaultMaxFootprint: 3.6,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Armored sci-fi heavy battle tank with glowing orange magma vents and massive cannon turret, 3D game vehicle',
  },
  {
    id: 'enemy_convoy_truck',
    category: 'enemy',
    label: 'Sự Kiện: Drone / Xe Tiếp Tế',
    description: 'Đơn vị tiếp tế bọc thép sự kiện hộ tống rơi nhiều Scrap và trang bị',
    defaultTargetHeight: 2.2,
    defaultMaxFootprint: 3.8,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Armored military supply convoy cargo drone carrier with heavy container and golden warning stripes, 3D game asset',
  },
  {
    id: 'enemy_zone_boss',
    category: 'enemy',
    label: 'Boss Khu Vực & Boss Bí Cảnh',
    description: 'Thủ lĩnh cuối mỗi Bí Cảnh Hang Động và cứ điểm lớn',
    defaultTargetHeight: 3.55,
    defaultMaxFootprint: 3.25,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Colossal Red Falcon warlord boss mech commander with horned dark armor, glowing crimson plasma core and shoulder cannons, T-pose, 3D boss',
  },
  {
    id: 'enemy_rim_overlord',
    category: 'enemy',
    label: 'Boss Rìa Cực Địa Cầu (Lv.100)',
    description: 'Siêu Boss tối thượng tại 4 Rìa Cực Địa Cầu và Lõi Nham Thạch',
    defaultTargetHeight: 4.5,
    defaultMaxFootprint: 4.4,
    supportsRig: true,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Titanic alien cybernetic overlord war titan boss with obsidian armor and glowing golden energy wings, T-pose, 3D game boss',
  },
  {
    id: 'prop_tree',
    category: 'prop',
    label: 'Vật Thể: Cây Rừng Sồi (Mặc định chung)',
    description: 'Cây tán rộng vùng rừng xanh & dự phòng cho các loại cây khác nếu chưa gán riêng',
    defaultTargetHeight: 4.4,
    defaultMaxFootprint: 3.8,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized lush green forest oak tree with detailed bark trunk and layered foliage canopy, clean game environment 3D prop',
  },
  {
    id: 'prop_tree_palm',
    category: 'prop',
    label: 'Vật Thể: Cây Dừa Nhiệt Đới',
    description: 'Cây dừa xuất hiện tại vùng rừng Amazon, Đồng Bằng Sông Hồng & ven sông',
    defaultTargetHeight: 4.8,
    defaultMaxFootprint: 3.6,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized tropical palm tree with curved textured trunk, coconuts and lush green palm fronds, clean game 3D prop',
  },
  {
    id: 'prop_tree_sakura',
    category: 'prop',
    label: 'Vật Thể: Cây Hoa Anh Đào',
    description: 'Cây anh đào tán hồng xuất hiện tại Thung Lũng Anh Đào',
    defaultTargetHeight: 4.5,
    defaultMaxFootprint: 4.0,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized blooming pink Japanese sakura cherry blossom tree with gnarled dark bark trunk, clean game environment 3D prop',
  },
  {
    id: 'prop_tree_pine',
    category: 'prop',
    label: 'Vật Thể: Cây Thông Xanh',
    description: 'Cây thông lá kim tại Đồng Bằng Châu Âu và đồi núi ôn đới',
    defaultTargetHeight: 5.0,
    defaultMaxFootprint: 3.2,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized tall evergreen pine conifer tree with tiered dark green needle branches, clean game environment 3D prop',
  },
  {
    id: 'prop_tree_snow_pine',
    category: 'prop',
    label: 'Vật Thể: Cây Thông Phủ Tuyết',
    description: 'Cây thông tuyết trắng tại Siberia, Himalaya và 2 Cực Địa Cầu',
    defaultTargetHeight: 5.0,
    defaultMaxFootprint: 3.2,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized snow-covered winter pine tree with frosted white branches and dark conifer needles, clean game 3D prop',
  },
  {
    id: 'prop_cactus',
    category: 'prop',
    label: 'Vật Thể: Xương Rồng Sa Mạc',
    description: 'Xương rồng lớn xuất hiện tại Sa Mạc Sahara và Hẻm Núi Grand Canyon',
    defaultTargetHeight: 2.7,
    defaultMaxFootprint: 1.8,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized desert saguaro cactus with ribbed green arms and small desert blossoms, clean game environment 3D prop',
  },
  {
    id: 'prop_rock',
    category: 'prop',
    label: 'Vật Thể: Đá Rêu Rừng (Mặc định chung)',
    description: 'Đá tảng tự nhiên vùng cỏ xanh & dự phòng cho đá khác nếu chưa gán riêng',
    defaultTargetHeight: 2.2,
    defaultMaxFootprint: 2.8,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized jagged weathered granite boulder rock formation with green moss accents, clean game environment 3D prop',
  },
  {
    id: 'prop_rock_desert',
    category: 'prop',
    label: 'Vật Thể: Đá Sa Mạc & Hẻm Núi',
    description: 'Tảng đá sa thạch đỏ/vàng tại Sahara, Savannah và Grand Canyon',
    defaultTargetHeight: 2.4,
    defaultMaxFootprint: 3.0,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized weathered red-orange desert sandstone boulder formation with wind-carved layers, clean game 3D prop',
  },
  {
    id: 'prop_rock_ice',
    category: 'prop',
    label: 'Vật Thể: Khối Đá Băng & Băng Tinh',
    description: 'Tảng băng lớn tại Siberia, Himalaya, Bắc Cực và Nam Cực',
    defaultTargetHeight: 2.4,
    defaultMaxFootprint: 2.8,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized jagged translucent cyan glacier ice boulder formation with snow caps, clean game environment 3D prop',
  },
  {
    id: 'prop_rock_volcanic',
    category: 'prop',
    label: 'Vật Thể: Đá Núi Lửa & Miệng Nham Thạch',
    description: 'Đá bazan đen và miệng phun dung nham tại Andes & Vành Đai Tận Thế',
    defaultTargetHeight: 2.4,
    defaultMaxFootprint: 2.9,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized dark obsidian volcanic basalt rock formation with glowing orange molten lava cracks, clean game 3D prop',
  },
  {
    id: 'prop_crystal',
    category: 'prop',
    label: 'Vật Thể: Tinh Thể Phát Sáng (Bí Cảnh)',
    description: 'Cụm tinh thể năng lượng phát sáng làm vật cản bên trong Hang Bí Cảnh',
    defaultTargetHeight: 2.5,
    defaultMaxFootprint: 1.9,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized glowing purple-cyan mineral crystal cluster rising from dark cave stone base, clean game dungeon 3D prop',
  },
  {
    id: 'prop_building',
    category: 'prop',
    label: 'Căn Cứ: Lều Chỉ Huy (Mặc định chung)',
    description: 'Lều Chỉ Huy tại Căn Cứ Địa Cầu (dự phòng cho Xưởng Rèn & Trạm Y Tế nếu chưa gán riêng)',
    defaultTargetHeight: 3.2,
    defaultMaxFootprint: 4.0,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized sci-fi military command tent outpost with reinforced metal frame, sloped tactical roof, crimson radar antenna, clean game 3D asset',
  },
  {
    id: 'prop_tent_forge',
    category: 'prop',
    label: 'Căn Cứ: Xưởng Rèn Vũ Khí',
    description: 'Công trình xưởng rèn & nâng cấp trang bị bên cạnh NPC Thợ Rèn',
    defaultTargetHeight: 3.2,
    defaultMaxFootprint: 4.0,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized sci-fi military armory workshop forge pavilion with glowing orange furnace vents, weapon rack awning and steel roof, clean game 3D asset',
  },
  {
    id: 'prop_tent_med',
    category: 'prop',
    label: 'Căn Cứ: Trạm Quân Y',
    description: 'Lều cấp cứu và hồi phục sức khoẻ bên cạnh NPC Bác Sĩ',
    defaultTargetHeight: 3.1,
    defaultMaxFootprint: 3.9,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized futuristic field medical tent clinic with white-emerald canopy, glowing green cross beacon and supply crates, clean game 3D asset',
  },
  {
    id: 'prop_pillar',
    category: 'prop',
    label: 'Vật Thể: Trụ Di Tích Đá Cổ',
    description: 'Trụ đá cổ sa mạc và cột trụ che chắn bên trong Bí Cảnh',
    defaultTargetHeight: 2.9,
    defaultMaxFootprint: 1.5,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized ancient weathered stone ruin pillar column with carved reliefs and broken crown, clean game environment 3D prop',
  },
  {
    id: 'prop_steel_pylon',
    category: 'prop',
    label: 'Vật Thể: Cột Năng Lượng Thép',
    description: 'Trụ phát sóng / cột năng lượng kim loại tại Phế Tích Tokyo & Trạm Rìa Cực',
    defaultTargetHeight: 3.4,
    defaultMaxFootprint: 1.5,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized sci-fi industrial steel power pylon tower with glowing blue energy coils and warning beacon, clean game 3D prop',
  },
  {
    id: 'prop_crate',
    category: 'prop',
    label: 'Vật Thể: Thùng Tiếp Tế (Supply Crate)',
    description: 'Thùng hàng quân sự tiếp tế xuất hiện trong cứ điểm và Bí Cảnh',
    defaultTargetHeight: 1.25,
    defaultMaxFootprint: 1.5,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Heavy sci-fi military armored supply crate box with yellow hazard stripes and metal latches, clean game 3D prop',
  },
  {
    id: 'prop_barricade',
    category: 'prop',
    label: 'Vật Thể: Vật Cản & Lô Cốt Chắn Đạn',
    description: 'Tường chắn bê tông, bao cát và lô cốt thấp làm chỗ nấp bắn súng trong Bí Cảnh',
    defaultTargetHeight: 1.35,
    defaultMaxFootprint: 2.4,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Tactical sci-fi low concrete military barricade wall with sandbags and steel reinforcements for shooter cover, clean game 3D prop',
  },
  {
    id: 'prop_wreck',
    category: 'prop',
    label: 'Vật Thể: Xác Xe & Phế Tích Chiến Trường',
    description: 'Xác xe bọc thép, cơ giáp hư hại nằm rải rác trên chiến trường',
    defaultTargetHeight: 1.45,
    defaultMaxFootprint: 2.6,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Destroyed rusted military armored jeep wreck with broken chassis and battle damage, stylized game environment 3D prop',
  },
  {
    id: 'prop_stump',
    category: 'prop',
    label: 'Vật Thể: Gốc Cây Cưa (Tree Stump)',
    description: 'Gốc cây chặt nằm tự nhiên trong khu rừng xanh và vùng tuyết',
    defaultTargetHeight: 0.75,
    defaultMaxFootprint: 1.1,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized weathered cut tree stump with bark roots and moss patches, clean low-poly game nature 3D prop',
  },
  {
    id: 'prop_campfire',
    category: 'prop',
    label: 'Căn Cứ: Lửa Trại Chiến Trường',
    description: 'Đống lửa trại rực sáng tại trung tâm Căn Cứ Địa Cầu',
    defaultTargetHeight: 0.95,
    defaultMaxFootprint: 1.6,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized tactical military campfire pit ringed with stones, stacked charred logs and bright orange flames, clean game 3D prop',
  },
  {
    id: 'prop_lamp',
    category: 'prop',
    label: 'Vật Thể: Đèn Trại & Cột Đèn Đường',
    description: 'Cột đèn chiếu sáng đặt dọc các góc Căn Cứ Địa Cầu',
    defaultTargetHeight: 3.1,
    defaultMaxFootprint: 1.1,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized sci-fi military outpost street lamp post with dark steel pole and warm glowing LED floodlight head, clean game 3D prop',
  },
  {
    id: 'prop_bush',
    category: 'prop',
    label: 'Vật Thể: Bụi Cây & Bụi Cỏ Rậm',
    description: 'Các bụi cây xanh nhỏ trang trí dày khắp rừng và đồng bằng',
    defaultTargetHeight: 0.95,
    defaultMaxFootprint: 1.5,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized lush green leafy forest bush shrub cluster with small berries, clean low-poly game environment 3D prop',
  },
  {
    id: 'prop_flower',
    category: 'prop',
    label: 'Vật Thể: Khóm Hoa & Thảm Hoa',
    description: 'Khóm hoa dại màu sắc điểm xuyết trên thảm cỏ và Thung Lũng Anh Đào',
    defaultTargetHeight: 0.55,
    defaultMaxFootprint: 1.3,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Stylized colorful wildflower patch tuft with blooming pink yellow petals and green grass blades, clean game nature 3D prop',
  },
  {
    id: 'prop_airdrop',
    category: 'prop',
    label: 'Sự Kiện: Thùng Tiếp Tế Thả Dù (AirDrop)',
    description: 'Thùng hàng tiếp tế rơi từ trên trời trong sự kiện thu thập bản đồ',
    defaultTargetHeight: 1.45,
    defaultMaxFootprint: 1.8,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Heavy military orbital airdrop supply pod crate in high-visibility amber and dark steel with blinking beacon lights, clean game 3D asset',
  },
  {
    id: 'dungeon_portal',
    category: 'prop',
    label: 'Cổng Bí Cảnh (Hang Động)',
    description: 'Cổng vòm hang động phát sáng trên bản đồ Địa Cầu',
    defaultTargetHeight: 4.2,
    defaultMaxFootprint: 3.8,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Ancient glowing stone cave dungeon portal archway with carved runes and mystical purple crystals, 3D game landmark',
  },
  {
    id: 'dungeon_chest',
    category: 'prop',
    label: 'Rương Kho Báu Bí Cảnh',
    description: 'Rương phần thưởng xuất hiện sau khi hạ Boss Bí Cảnh',
    defaultTargetHeight: 1.15,
    defaultMaxFootprint: 1.55,
    supportsRig: false,
    defaultRigType: 'biped',
    suggestedPrompt:
      'Ornate sci-fi golden treasure supply chest with glowing amber crystal lock, 3D game loot prop',
  },
];

export const MODEL_SLOT_MAP: Record<ModelSlotId, ModelSlotMeta> = Object.fromEntries(
  MODEL_SLOT_CATALOG.map((meta) => [meta.id, meta])
) as Record<ModelSlotId, ModelSlotMeta>;

export function createDefaultModelSlot(id: ModelSlotId): ModelSlotConfig {
  const meta = MODEL_SLOT_MAP[id];
  return {
    enabled: false,
    modelUrl: '',
    walkAnimUrl: '',
    runAnimUrl: '',
    attackAnimUrl: '',
    targetHeight: meta.defaultTargetHeight,
    scale: 1.0,
    yOffset: 0,
    rotationYDeg: 0,
    idleClip: '',
    walkClip: '',
    runClip: '',
    attackClip: '',
    assetName: '',
    tripoTaskId: '',
  };
}

export function createDefaultModelSlots(): Record<ModelSlotId, ModelSlotConfig> {
  const result = {} as Record<ModelSlotId, ModelSlotConfig>;
  for (const meta of MODEL_SLOT_CATALOG) {
    result[meta.id] = createDefaultModelSlot(meta.id);
  }
  return result;
}
