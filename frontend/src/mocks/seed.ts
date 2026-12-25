import Decimal from 'decimal.js';
import type {
  Address,
  Alert,
  Cart,
  Category,
  InventoryRow,
  Notification,
  Order,
  SubOrder,
  SupplierProduct,
  SupplyRequest,
  SystemSettings,
  Transfer,
  User,
  Warehouse,
  Wilaya,
} from '@/api/types';

export interface MockUserRecord extends User {
  password: string;
}

export interface MockInventoryRecord extends InventoryRow {
  product_id: string;
  warehouse_id: string;
}

export interface MockOrderRecord extends Order {
  customer_id: string;
  wilaya_code: number;
  local_warehouse_id: string;
  delivery_agent_id: string | null;
  delivery_failed: boolean;
  delivery_fail_reason: string | null;
  pod_photo_url: string | null;
}

export interface MockSubOrderRecord extends SubOrder {
  order_id: string;
  supplier_id: string;
}

export interface MockCartRecord extends Cart {
  customer_id: string;
}

export interface MockNotificationRecord extends Notification {
  user_id: string;
}

export interface MockAddressRecord extends Address {
  customer_id: string;
}

export interface MockSeasonalProduce {
  id: string;
  name_display: string;
  name_normalized: string;
  produce_type: 'FRUIT' | 'VEGETABLE' | 'OTHER';
  months_mask: number;
}

export interface MockDb {
  users: MockUserRecord[];
  wilayas: Wilaya[];
  warehouses: Warehouse[];
  categories: Category[];
  seasonalProduce: MockSeasonalProduce[];
  products: SupplierProduct[];
  inventories: MockInventoryRecord[];
  carts: MockCartRecord[];
  orders: MockOrderRecord[];
  subOrders: MockSubOrderRecord[];
  addresses: MockAddressRecord[];
  notifications: MockNotificationRecord[];
  alerts: Alert[];
  supplyRequests: SupplyRequest[];
  transfers: Transfer[];
  settings: SystemSettings;
  idempotencyKeys: Record<string, string>;
  ratings: Array<{
    id: string;
    order_id: string;
    stars: number;
    comment: string | null;
    created_at: string;
  }>;
  nextOrderSeq: number;
  nextTransferSeq: number;
  nextSupplySeq: number;
}

const SERVED_WILAYAS = new Set([6, 9, 16, 23, 25, 30, 31]);

export const DEMO_IDS = {
  customer: '11111111-1111-4111-8111-111111111101',
  customerMobile: '11111111-1111-4111-8111-111111111109',
  supplier1: '11111111-1111-4111-8111-111111111102',
  supplier2: '11111111-1111-4111-8111-111111111103',
  supplier3: '11111111-1111-4111-8111-111111111104',
  localAlger: '11111111-1111-4111-8111-111111111105',
  regionalNorth: '11111111-1111-4111-8111-111111111106',
  agent: '11111111-1111-4111-8111-111111111107',
  admin: '11111111-1111-4111-8111-111111111108',
  rdcNorth: '22222222-2222-4222-8222-222222222001',
  rdcEast: '22222222-2222-4222-8222-222222222002',
  rdcWest: '22222222-2222-4222-8222-222222222003',
  rdcSouth: '22222222-2222-4222-8222-222222222004',
  locAlger: '22222222-2222-4222-8222-222222222016',
  locBlida: '22222222-2222-4222-8222-222222222009',
  locBejaia: '22222222-2222-4222-8222-222222222006',
  locAnnaba: '22222222-2222-4222-8222-222222222023',
  locConstantine: '22222222-2222-4222-8222-222222222025',
  locOuargla: '22222222-2222-4222-8222-222222222030',
  locOran: '22222222-2222-4222-8222-222222222031',
} as const;

const RAW_WILAYAS: Array<[number, string, string, Wilaya['region']]> = [
  [1, 'Adrar', 'أدرار', 'SOUTH'],
  [2, 'Chlef', 'الشلف', 'NORTH'],
  [3, 'Laghouat', 'الأغواط', 'SOUTH'],
  [4, 'Oum El Bouaghi', 'أم البواقي', 'EAST'],
  [5, 'Batna', 'باتنة', 'EAST'],
  [6, 'Béjaïa', 'بجاية', 'EAST'],
  [7, 'Biskra', 'بسكرة', 'SOUTH'],
  [8, 'Béchar', 'بشار', 'SOUTH'],
  [9, 'Blida', 'البليدة', 'NORTH'],
  [10, 'Bouira', 'البويرة', 'NORTH'],
  [11, 'Tamanrasset', 'تمنراست', 'SOUTH'],
  [12, 'Tébessa', 'تبسة', 'EAST'],
  [13, 'Tlemcen', 'تلمسان', 'WEST'],
  [14, 'Tiaret', 'تيارت', 'WEST'],
  [15, 'Tizi Ouzou', 'تيزي وزو', 'NORTH'],
  [16, 'Alger', 'الجزائر', 'NORTH'],
  [17, 'Djelfa', 'الجلفة', 'SOUTH'],
  [18, 'Jijel', 'جيجل', 'EAST'],
  [19, 'Sétif', 'سطيف', 'EAST'],
  [20, 'Saïda', 'سعيدة', 'WEST'],
  [21, 'Skikda', 'سكيكدة', 'EAST'],
  [22, 'Sidi Bel Abbès', 'سيدي بلعباس', 'WEST'],
  [23, 'Annaba', 'عنابة', 'EAST'],
  [24, 'Guelma', 'قالمة', 'EAST'],
  [25, 'Constantine', 'قسنطينة', 'EAST'],
  [26, 'Médéa', 'المدية', 'NORTH'],
  [27, 'Mostaganem', 'مستغانم', 'WEST'],
  [28, "M'Sila", 'المسيلة', 'EAST'],
  [29, 'Mascara', 'معسكر', 'WEST'],
  [30, 'Ouargla', 'ورقلة', 'SOUTH'],
  [31, 'Oran', 'وهران', 'WEST'],
  [32, 'El Bayadh', 'البيض', 'WEST'],
  [33, 'Illizi', 'إليزي', 'SOUTH'],
  [34, 'Bordj Bou Arréridj', 'برج بوعريريج', 'EAST'],
  [35, 'Boumerdès', 'بومرداس', 'NORTH'],
  [36, 'El Tarf', 'الطارف', 'EAST'],
  [37, 'Tindouf', 'تندوف', 'SOUTH'],
  [38, 'Tissemsilt', 'تيسمسيلت', 'WEST'],
  [39, 'El Oued', 'الوادي', 'SOUTH'],
  [40, 'Khenchela', 'خنشلة', 'EAST'],
  [41, 'Souk Ahras', 'سوق أهراس', 'EAST'],
  [42, 'Tipaza', 'تيبازة', 'NORTH'],
  [43, 'Mila', 'ميلة', 'EAST'],
  [44, 'Aïn Defla', 'عين الدفلى', 'NORTH'],
  [45, 'Naâma', 'النعامة', 'WEST'],
  [46, 'Aïn Témouchent', 'عين تموشنت', 'WEST'],
  [47, 'Ghardaïa', 'غرداية', 'SOUTH'],
  [48, 'Relizane', 'غليزان', 'WEST'],
  [49, 'Timimoun', 'تيميمون', 'SOUTH'],
  [50, 'Bordj Badji Mokhtar', 'برج باجي مختار', 'SOUTH'],
  [51, 'Ouled Djellal', 'أولاد جلال', 'SOUTH'],
  [52, 'Béni Abbès', 'بني عباس', 'SOUTH'],
  [53, 'In Salah', 'عين صالح', 'SOUTH'],
  [54, 'In Guezzam', 'عين قزام', 'SOUTH'],
  [55, 'Touggourt', 'تقرت', 'SOUTH'],
  [56, 'Djanet', 'جانت', 'SOUTH'],
  [57, "El M'Ghair", 'المغير', 'SOUTH'],
  [58, 'El Meniaa', 'المنيعة', 'SOUTH'],
];

const CATEGORIES: Category[] = [
  {
    id: '33333333-3333-4333-8333-333333333001',
    slug: 'legumes',
    name_fr: 'Légumes',
    name_ar: 'خضر',
    parent_id: null,
    sort_order: 1,
  },
  {
    id: '33333333-3333-4333-8333-333333333002',
    slug: 'fruits',
    name_fr: 'Fruits',
    name_ar: 'فواكه',
    parent_id: null,
    sort_order: 2,
  },
  {
    id: '33333333-3333-4333-8333-333333333003',
    slug: 'huile-olive',
    name_fr: "Huile d'Olive",
    name_ar: 'زيت الزيتون',
    parent_id: null,
    sort_order: 3,
  },
  {
    id: '33333333-3333-4333-8333-333333333004',
    slug: 'dattes',
    name_fr: 'Dattes & Terroir',
    name_ar: 'التمور والمنتجات المحلية',
    parent_id: null,
    sort_order: 4,
  },
  {
    id: '33333333-3333-4333-8333-333333333005',
    slug: 'miel',
    name_fr: 'Miel & Ruche',
    name_ar: 'العسل ومشتقاته',
    parent_id: null,
    sort_order: 5,
  },
  {
    id: '33333333-3333-4333-8333-333333333006',
    slug: 'produits-laitiers',
    name_fr: 'Produits Laitiers',
    name_ar: 'منتجات الألبان',
    parent_id: null,
    sort_order: 6,
  },
  {
    id: '33333333-3333-4333-8333-333333333007',
    slug: 'cereales',
    name_fr: 'Céréales & Couscous',
    name_ar: 'الحبوب والكسكس',
    parent_id: null,
    sort_order: 7,
  },
  {
    id: '33333333-3333-4333-8333-333333333008',
    slug: 'epices',
    name_fr: 'Épices & Herbes',
    name_ar: 'التوابل والأعشاب',
    parent_id: null,
    sort_order: 8,
  },
];

export function createSeedDb(): MockDb {
  const now = new Date();
  const nowIso = now.toISOString();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();

  const wilayas: Wilaya[] = RAW_WILAYAS.map(([code, name_fr, name_ar, region]) => ({
    code,
    name_fr,
    name_ar,
    region,
    is_served: SERVED_WILAYAS.has(code),
  }));

  const warehouses: Warehouse[] = [
    {
      id: DEMO_IDS.rdcNorth,
      code: 'RDC-N',
      name_fr: 'RDC Nord (Rouiba)',
      name_ar: 'المركز الجهوي شمال (الرويبة)',
      type: 'REGIONAL_DC',
      region: 'NORTH',
      wilaya_code: 16,
      parent_rdc_id: null,
      address: 'Zone Industrielle Rouiba, Alger',
      latitude: '36.738000',
      longitude: '3.285000',
      is_active: true,
    },
    {
      id: DEMO_IDS.rdcEast,
      code: 'RDC-E',
      name_fr: 'RDC Est (El Khroub)',
      name_ar: 'المركز الجهوي شرق (الخروب)',
      type: 'REGIONAL_DC',
      region: 'EAST',
      wilaya_code: 25,
      parent_rdc_id: null,
      address: 'Zone Logistique El Khroub, Constantine',
      latitude: '36.263000',
      longitude: '6.693000',
      is_active: true,
    },
    {
      id: DEMO_IDS.rdcWest,
      code: 'RDC-W',
      name_fr: 'RDC Ouest (Es Sénia)',
      name_ar: 'المركز الجهوي غرب (السانية)',
      type: 'REGIONAL_DC',
      region: 'WEST',
      wilaya_code: 31,
      parent_rdc_id: null,
      address: 'Parc Logistique Es Sénia, Oran',
      latitude: '35.647000',
      longitude: '-0.624000',
      is_active: true,
    },
    {
      id: DEMO_IDS.rdcSouth,
      code: 'RDC-S',
      name_fr: 'RDC Sud (Ouargla)',
      name_ar: 'المركز الجهوي جنوب (ورقلة)',
      type: 'REGIONAL_DC',
      region: 'SOUTH',
      wilaya_code: 30,
      parent_rdc_id: null,
      address: 'Route Nationale 49, Ouargla',
      latitude: '31.953000',
      longitude: '5.325000',
      is_active: true,
    },
    {
      id: DEMO_IDS.locAlger,
      code: 'LOC-ALG',
      name_fr: 'Entrepôt Alger',
      name_ar: 'مستودع الجزائر',
      type: 'LOCAL_WILAYA',
      region: 'NORTH',
      wilaya_code: 16,
      parent_rdc_id: DEMO_IDS.rdcNorth,
      address: 'Bir Mourad Raïs, Alger',
      latitude: '36.741000',
      longitude: '3.048000',
      is_active: true,
    },
    {
      id: DEMO_IDS.locBlida,
      code: 'LOC-BLI',
      name_fr: 'Entrepôt Blida',
      name_ar: 'مستودع البليدة',
      type: 'LOCAL_WILAYA',
      region: 'NORTH',
      wilaya_code: 9,
      parent_rdc_id: DEMO_IDS.rdcNorth,
      address: 'Boufarik, Blida',
      latitude: '36.574000',
      longitude: '2.912000',
      is_active: true,
    },
    {
      id: DEMO_IDS.locBejaia,
      code: 'LOC-BJA',
      name_fr: 'Entrepôt Béjaïa',
      name_ar: 'مستودع بجاية',
      type: 'LOCAL_WILAYA',
      region: 'EAST',
      wilaya_code: 6,
      parent_rdc_id: DEMO_IDS.rdcEast,
      address: 'Ihaddaden, Béjaïa',
      latitude: '36.750000',
      longitude: '5.056000',
      is_active: true,
    },
    {
      id: DEMO_IDS.locAnnaba,
      code: 'LOC-AAE',
      name_fr: 'Entrepôt Annaba',
      name_ar: 'مستودع عنابة',
      type: 'LOCAL_WILAYA',
      region: 'EAST',
      wilaya_code: 23,
      parent_rdc_id: DEMO_IDS.rdcEast,
      address: 'El Bouni, Annaba',
      latitude: '36.872000',
      longitude: '7.743000',
      is_active: true,
    },
    {
      id: DEMO_IDS.locConstantine,
      code: 'LOC-CZL',
      name_fr: 'Entrepôt Constantine',
      name_ar: 'مستودع قسنطينة',
      type: 'LOCAL_WILAYA',
      region: 'EAST',
      wilaya_code: 25,
      parent_rdc_id: DEMO_IDS.rdcEast,
      address: 'Ali Mendjeli, Constantine',
      latitude: '36.245000',
      longitude: '6.571000',
      is_active: true,
    },
    {
      id: DEMO_IDS.locOran,
      code: 'LOC-ORN',
      name_fr: 'Entrepôt Oran',
      name_ar: 'مستودع وهران',
      type: 'LOCAL_WILAYA',
      region: 'WEST',
      wilaya_code: 31,
      parent_rdc_id: DEMO_IDS.rdcWest,
      address: 'Bir El Djir, Oran',
      latitude: '35.720000',
      longitude: '-0.548000',
      is_active: true,
    },
    {
      id: DEMO_IDS.locOuargla,
      code: 'LOC-OGX',
      name_fr: 'Entrepôt Ouargla',
      name_ar: 'مستودع ورقلة',
      type: 'LOCAL_WILAYA',
      region: 'SOUTH',
      wilaya_code: 30,
      parent_rdc_id: DEMO_IDS.rdcSouth,
      address: 'Mekhadma, Ouargla',
      latitude: '31.964000',
      longitude: '5.318000',
      is_active: true,
    },
  ];

  const users: MockUserRecord[] = [
    {
      id: DEMO_IDS.customer,
      full_name: 'Amine Benali',
      email: 'customer@demo.dz',
      phone: '0550123456',
      password: 'zadna2026',
      role: 'CUSTOMER',
      preferred_lang: 'fr',
      is_active: true,
      is_available: null,
      assigned_warehouse: null,
      supplier_profile: null,
      created_at: hoursAgo(240),
      last_login_at: hoursAgo(2),
    },
    {
      id: DEMO_IDS.customerMobile,
      full_name: 'Nour Bensaid',
      email: 'client.mobile@demo.dz',
      phone: '0550123457',
      password: 'zadna2026',
      role: 'CUSTOMER',
      preferred_lang: 'ar',
      is_active: true,
      is_available: null,
      assigned_warehouse: null,
      supplier_profile: null,
      created_at: hoursAgo(48),
      last_login_at: null,
    },
    {
      id: DEMO_IDS.supplier1,
      full_name: 'Mourad Ziane',
      email: 'supplier1@demo.dz',
      phone: '0661234501',
      password: 'zadna2026',
      role: 'SUPPLIER',
      preferred_lang: 'fr',
      is_active: true,
      is_available: null,
      assigned_warehouse: null,
      supplier_profile: {
        farm_name_fr: 'Coopérative El Amel',
        farm_name_ar: 'تعاونية الأمل',
        wilaya_code: 7,
        address: 'Route de Tolga, Biskra',
        description_fr: 'Producteur de dattes Deglet Nour et légumes de serre de Biskra.',
        description_ar: 'إنتاج تمور دقلة نور وخضر البيوت المحمية ببسكرة.',
        logo_url: null,
        is_verified: true,
      },
      created_at: hoursAgo(480),
      last_login_at: hoursAgo(5),
    },
    {
      id: DEMO_IDS.supplier2,
      full_name: 'Kahina Ait Ali',
      email: 'supplier2@demo.dz',
      phone: '0661234502',
      password: 'zadna2026',
      role: 'SUPPLIER',
      preferred_lang: 'fr',
      is_active: true,
      is_available: null,
      assigned_warehouse: null,
      supplier_profile: {
        farm_name_fr: 'Huilerie Kabylie',
        farm_name_ar: 'معصرة القبائل',
        wilaya_code: 6,
        address: 'Akbou, Béjaïa',
        description_fr: "Huile d'olive vierge extra, figues sèches et miel de montagne.",
        description_ar: 'زيت زيتون بكر ممتاز، تين مجفف وعسل الجبل.',
        logo_url: null,
        is_verified: true,
      },
      created_at: hoursAgo(460),
      last_login_at: hoursAgo(8),
    },
    {
      id: DEMO_IDS.supplier3,
      full_name: 'Hakim Mansouri',
      email: 'supplier3@demo.dz',
      phone: '0661234503',
      password: 'zadna2026',
      role: 'SUPPLIER',
      preferred_lang: 'fr',
      is_active: true,
      is_available: null,
      assigned_warehouse: null,
      supplier_profile: {
        farm_name_fr: 'Ferme Mitidja Bio',
        farm_name_ar: 'مزرعة متيجة بيو',
        wilaya_code: 9,
        address: 'Boufarik, Blida',
        description_fr: 'Agrumes de la Mitidja et plantes aromatiques.',
        description_ar: 'حوامض متيجة ونباتات عطرية.',
        logo_url: null,
        is_verified: false,
      },
      created_at: hoursAgo(24),
      last_login_at: hoursAgo(1),
    },
    {
      id: DEMO_IDS.localAlger,
      full_name: 'Yacine Merabet',
      email: 'local.alger@demo.dz',
      phone: '0661001616',
      password: 'zadna2026',
      role: 'LOCAL_MGR',
      preferred_lang: 'fr',
      is_active: true,
      is_available: null,
      assigned_warehouse: {
        id: DEMO_IDS.locAlger,
        code: 'LOC-ALG',
        name_fr: 'Entrepôt Alger',
        type: 'LOCAL_WILAYA',
      },
      supplier_profile: null,
      created_at: hoursAgo(720),
      last_login_at: hoursAgo(3),
    },
    {
      id: DEMO_IDS.regionalNorth,
      full_name: 'Samir Bouzid',
      email: 'regional.north@demo.dz',
      phone: '0661000016',
      password: 'zadna2026',
      role: 'REGIONAL_MGR',
      preferred_lang: 'fr',
      is_active: true,
      is_available: null,
      assigned_warehouse: {
        id: DEMO_IDS.rdcNorth,
        code: 'RDC-N',
        name_fr: 'RDC Nord (Rouiba)',
        type: 'REGIONAL_DC',
      },
      supplier_profile: null,
      created_at: hoursAgo(720),
      last_login_at: hoursAgo(4),
    },
    {
      id: DEMO_IDS.agent,
      full_name: 'Karim Benyoucef',
      email: 'agent@demo.dz',
      phone: '0661998877',
      password: 'zadna2026',
      role: 'DELIVERY_AGENT',
      preferred_lang: 'fr',
      is_active: true,
      is_available: true,
      assigned_warehouse: {
        id: DEMO_IDS.locAlger,
        code: 'LOC-ALG',
        name_fr: 'Entrepôt Alger',
        type: 'LOCAL_WILAYA',
      },
      supplier_profile: null,
      created_at: hoursAgo(500),
      last_login_at: hoursAgo(1),
    },
    {
      id: DEMO_IDS.admin,
      full_name: 'Nadia Cherif',
      email: 'admin@demo.dz',
      phone: '0550000001',
      password: 'zadna2026',
      role: 'ADMIN',
      preferred_lang: 'fr',
      is_active: true,
      is_available: null,
      assigned_warehouse: {
        id: DEMO_IDS.rdcNorth,
        code: 'RDC-N',
        name_fr: 'RDC Nord (Rouiba)',
        type: 'REGIONAL_DC',
      },
      supplier_profile: null,
      created_at: hoursAgo(900),
      last_login_at: hoursAgo(1),
    },
  ];

  // Current month bitmask (all-year = 4095, current month bit = 1 << now.getMonth())
  const currentMonthBit = 1 << now.getUTCMonth();
  const offSeasonMask = currentMonthBit === 1 ? 2 : 1;

  const seasonalProduce: MockSeasonalProduce[] = [
    {
      id: '44444444-4444-4444-8444-444444444001',
      name_display: 'Tomate',
      name_normalized: 'tomate',
      produce_type: 'VEGETABLE',
      months_mask: 4095,
    },
    {
      id: '44444444-4444-4444-8444-444444444002',
      name_display: 'Orange Thomson',
      name_normalized: 'orange thomson',
      produce_type: 'FRUIT',
      months_mask: currentMonthBit,
    },
    {
      id: '44444444-4444-4444-8444-444444444003',
      name_display: 'Deglet Nour',
      name_normalized: 'deglet nour',
      produce_type: 'FRUIT',
      months_mask: currentMonthBit,
    },
    {
      id: '44444444-4444-4444-8444-444444444004',
      name_display: 'Fraises',
      name_normalized: 'fraises',
      produce_type: 'FRUIT',
      months_mask: offSeasonMask,
    },
  ];

  const supplierRefs: Record<
    string,
    { id: string; farm_name_fr: string; farm_name_ar: string; wilaya_code: number }
  > = {
    [DEMO_IDS.supplier1]: {
      id: DEMO_IDS.supplier1,
      farm_name_fr: 'Coopérative El Amel',
      farm_name_ar: 'تعاونية الأمل',
      wilaya_code: 7,
    },
    [DEMO_IDS.supplier2]: {
      id: DEMO_IDS.supplier2,
      farm_name_fr: 'Huilerie Kabylie',
      farm_name_ar: 'معصرة القبائل',
      wilaya_code: 6,
    },
    [DEMO_IDS.supplier3]: {
      id: DEMO_IDS.supplier3,
      farm_name_fr: 'Ferme Mitidja Bio',
      farm_name_ar: 'مزرعة متيجة بيو',
      wilaya_code: 9,
    },
  };

  const makeProduct = (
    idx: number,
    supplierId: string,
    categoryId: string,
    sku: string,
    nameFr: string,
    nameAr: string,
    unitType: 'UNIT' | 'WEIGHT_KG',
    basePrice: string,
    qtyStep: string,
    minOrderQty: string,
    isFresh: boolean,
    threshold: string,
    seasonalId: string | null,
    isActive = true,
  ): SupplierProduct => ({
    id: `55555555-5555-4555-8555-5555555550${String(idx).padStart(2, '0')}`,
    sku,
    name_fr: nameFr,
    name_ar: nameAr,
    description_fr: `${nameFr} — récolte locale algérienne en circuit court.`,
    description_ar: `${nameAr} — منتج جزائري محلي طازج من المزرعة مباشرة.`,
    category_id: categoryId,
    unit_type: unitType,
    base_price_dzd: basePrice,
    qty_step: qtyStep,
    min_order_qty: minOrderQty,
    is_fresh: isFresh,
    antigaspi_stock_threshold: threshold,
    seasonal_produce_id: seasonalId,
    image_url: `/products/${sku.toLowerCase()}.jpg`,
    is_active: isActive,
    created_at: hoursAgo(200),
    updated_at: hoursAgo(24),
    supplier: supplierRefs[supplierId],
  });

  const s1 = DEMO_IDS.supplier1;
  const s2 = DEMO_IDS.supplier2;
  const s3 = DEMO_IDS.supplier3;

  const products: SupplierProduct[] = [
    makeProduct(
      1,
      s1,
      CATEGORIES[0].id,
      'TOM-001',
      'Tomates grappes de Biskra',
      'طماطم عنقودية بسكرة',
      'WEIGHT_KG',
      '120.00',
      '0.250',
      '0.500',
      true,
      '10.000',
      seasonalProduce[0].id,
    ),
    makeProduct(
      2,
      s1,
      CATEGORIES[3].id,
      'DAT-001',
      'Dattes Deglet Nour Tolga',
      'تمور دقلة نور طولقة',
      'WEIGHT_KG',
      '780.00',
      '0.500',
      '0.500',
      false,
      '10.000',
      seasonalProduce[2].id,
    ),
    makeProduct(
      3,
      s2,
      CATEGORIES[2].id,
      'HUI-001',
      "Huile d'olive vierge Kabylie 1L",
      'زيت زيتون بكر القبائل 1 لتر',
      'UNIT',
      '1250.00',
      '1',
      '1',
      false,
      '20',
      null,
    ),
    makeProduct(
      4,
      s2,
      CATEGORIES[4].id,
      'MIE-001',
      'Miel de montagne pur 500g',
      'عسل الجبل الحر 500 غ',
      'UNIT',
      '2900.00',
      '1',
      '1',
      false,
      '20',
      null,
    ),
    makeProduct(
      5,
      s2,
      CATEGORIES[1].id,
      'FIG-001',
      'Figues sèches de Béni Maouche',
      'تين مجفف بني معوش',
      'WEIGHT_KG',
      '950.00',
      '0.250',
      '0.500',
      false,
      '10.000',
      null,
    ),
    makeProduct(
      6,
      s1,
      CATEGORIES[0].id,
      'PDT-001',
      'Pommes de terre primeur',
      'بطاطا موسمية طازجة',
      'WEIGHT_KG',
      '95.00',
      '0.500',
      '1.000',
      true,
      '10.000',
      null,
    ),
    makeProduct(
      7,
      s1,
      CATEGORIES[0].id,
      'POIV-001',
      'Poivrons verts doux',
      'فلفل أخضر حلو',
      'WEIGHT_KG',
      '160.00',
      '0.250',
      '0.500',
      true,
      '10.000',
      null,
    ),
    makeProduct(
      8,
      s1,
      CATEGORIES[0].id,
      'COUR-001',
      'Courgettes tendres',
      'كوسة طازجة',
      'WEIGHT_KG',
      '140.00',
      '0.250',
      '0.500',
      true,
      '10.000',
      null,
    ),
    makeProduct(
      9,
      s1,
      CATEGORIES[1].id,
      'ORA-001',
      'Oranges Thomson de la Mitidja',
      'برتقال طومسون متيجة',
      'WEIGHT_KG',
      '180.00',
      '0.500',
      '1.000',
      true,
      '10.000',
      seasonalProduce[1].id,
    ),
    makeProduct(
      10,
      s1,
      CATEGORIES[1].id,
      'CIT-001',
      'Citrons jaunes de Blida',
      'ليمون البليدة الطازج',
      'WEIGHT_KG',
      '220.00',
      '0.250',
      '0.500',
      true,
      '10.000',
      null,
    ),
    makeProduct(
      11,
      s2,
      CATEGORIES[5].id,
      'LBN-001',
      'Lben fermier 1L',
      'لبن بلدي 1 لتر',
      'UNIT',
      '150.00',
      '1',
      '1',
      true,
      '20',
      null,
    ),
    makeProduct(
      12,
      s2,
      CATEGORIES[5].id,
      'JBN-001',
      'Jben traditionnel aux herbes',
      'جبن تقليدي بالأعشاب',
      'UNIT',
      '320.00',
      '1',
      '1',
      true,
      '20',
      null,
    ),
    makeProduct(
      13,
      s2,
      CATEGORIES[6].id,
      'COU-001',
      'Couscous roulé à la main 1kg',
      'كسكس مفتول باليد 1 كغ',
      'UNIT',
      '380.00',
      '1',
      '1',
      false,
      '20',
      null,
    ),
    makeProduct(
      14,
      s2,
      CATEGORIES[6].id,
      'FRI-001',
      'Frik vert concassé 500g',
      'فريك أخضر مجروش 500 غ',
      'UNIT',
      '450.00',
      '1',
      '1',
      false,
      '20',
      null,
    ),
    makeProduct(
      15,
      s1,
      CATEGORIES[3].id,
      'ROB-001',
      'Robb de dattes naturel 350g',
      'رب التمر الطبيعي 350 غ',
      'UNIT',
      '650.00',
      '1',
      '1',
      false,
      '20',
      null,
    ),
    makeProduct(
      16,
      s1,
      CATEGORIES[7].id,
      'MEN-001',
      'Menthe fraîche en botte',
      'نعناع طازج',
      'UNIT',
      '90.00',
      '1',
      '1',
      true,
      '20',
      null,
    ),
    makeProduct(
      17,
      s1,
      CATEGORIES[7].id,
      'COR-001',
      'Coriandre fraîche (Kosbor)',
      'كسبر طازج',
      'UNIT',
      '80.00',
      '1',
      '1',
      true,
      '20',
      null,
    ),
    makeProduct(
      18,
      s2,
      CATEGORIES[7].id,
      'RAS-001',
      'Ras el Hanout artisanal 200g',
      'رأس الحانوت تقليدي 200 غ',
      'UNIT',
      '420.00',
      '1',
      '1',
      false,
      '20',
      null,
    ),
    makeProduct(
      19,
      s1,
      CATEGORIES[0].id,
      'OIG-001',
      'Oignons secs rouges',
      'بصل أحمر جاف',
      'WEIGHT_KG',
      '85.00',
      '0.500',
      '1.000',
      false,
      '10.000',
      null,
    ),
    makeProduct(
      20,
      s1,
      CATEGORIES[0].id,
      'CAR-001',
      'Carottes sucrées de Mascara',
      'جزر معسكر الحلو',
      'WEIGHT_KG',
      '110.00',
      '0.500',
      '0.500',
      true,
      '10.000',
      null,
    ),
    makeProduct(
      21,
      s2,
      CATEGORIES[4].id,
      'JJU-001',
      'Miel de jujubier (Sidr) 250g',
      'عسل السدر الملكي 250 غ',
      'UNIT',
      '3200.00',
      '1',
      '1',
      false,
      '20',
      null,
    ),
    makeProduct(
      22,
      s1,
      CATEGORIES[1].id,
      'FRA-001',
      'Fraises de Jijel',
      'فراولة جيجل',
      'WEIGHT_KG',
      '480.00',
      '0.250',
      '0.500',
      true,
      '10.000',
      seasonalProduce[3].id,
    ),
    makeProduct(
      23,
      s2,
      CATEGORIES[2].id,
      'OLN-001',
      'Olives noires de Sig 500g',
      'زيتون أسود سيق 500 غ',
      'UNIT',
      '340.00',
      '1',
      '1',
      false,
      '20',
      null,
    ),
    makeProduct(
      24,
      s3,
      CATEGORIES[1].id,
      'CLE-001',
      'Clémentines de Boufarik (en attente)',
      'كليمنتين بوفاريك',
      'WEIGHT_KG',
      '170.00',
      '0.500',
      '1.000',
      true,
      '10.000',
      null,
      false,
    ),
  ];

  const localWarehouses = warehouses.filter(
    (warehouse) => warehouse.type === 'LOCAL_WILAYA' && warehouse.is_active,
  );
  const regionalWarehouses = warehouses.filter(
    (warehouse) => warehouse.type === 'REGIONAL_DC' && warehouse.is_active,
  );

  // Seed stock throughout served regions so catalog availability follows the selected wilaya.
  const inventories: MockInventoryRecord[] = products
    .filter((product) => product.is_active)
    .flatMap((p, i) => {
      const isUnit = p.unit_type === 'UNIT';
      // Product 1 (Tomates): anti-gaspi active (>48h, fresh, >10kg)
      // Product 7 (Poivrons): anti-gaspi active (>60h, fresh, >10kg)
      // Product 5 (Figues): LOW_STOCK (<= min_threshold)
      // Product 12 (Jben): COMING_SOON (local 0, RDC-N > 0)
      // Product 22 (Fraises): UNAVAILABLE (local 0, RDC-N 0)
      let localAvail = isUnit ? '35' : '42.500';
      let rdcAvail = isUnit ? '120' : '250.000';
      let status: InventoryRow['status'] = 'AVAILABLE';
      let harvestedAt: string | null = p.is_fresh ? hoursAgo(12) : null;
      let antigaspi = false;

      if (i === 0 || i === 6) {
        harvestedAt = hoursAgo(58);
        antigaspi = true;
        localAvail = '38.000';
      } else if (i === 4) {
        localAvail = '4.500';
        status = 'LOW_STOCK';
      } else if (i === 11) {
        localAvail = '0';
        status = 'OUT_OF_STOCK';
      } else if (i === 21) {
        localAvail = '0.000';
        rdcAvail = '0.000';
        status = 'OUT_OF_STOCK';
      }

      const minThreshold = isUnit ? '10' : '10.000';
      const reorderQty = isUnit ? '50' : '50.000';

      const productRef = { id: p.id, sku: p.sku, name_fr: p.name_fr, unit_type: p.unit_type };
      const localInventory = localWarehouses.map((warehouse, warehouseIndex) => ({
        id: `66666666-6666-4666-8666-${String(666666661000 + warehouseIndex * 10_000 + i + 1).padStart(12, '0')}`,
        warehouse_id: warehouse.id,
        product_id: p.id,
        warehouse: { id: warehouse.id, code: warehouse.code, name_fr: warehouse.name_fr },
        product: productRef,
        available_qty: localAvail,
        reserved_qty:
          warehouse.id === DEMO_IDS.locAlger ? (i === 0 ? '2.000' : i === 2 ? '1' : '0') : '0',
        incoming_qty: warehouse.id === DEMO_IDS.locAlger && i === 11 ? '40' : '0',
        min_threshold: minThreshold,
        reorder_qty: reorderQty,
        harvested_at: harvestedAt,
        status,
        antigaspi_active: antigaspi,
        updated_at: nowIso,
      }));
      const regionalInventory = regionalWarehouses.map((warehouse, warehouseIndex) => ({
        id: `66666666-6666-4666-8666-${String(666666662000 + warehouseIndex * 10_000 + i + 1).padStart(12, '0')}`,
        warehouse_id: warehouse.id,
        product_id: p.id,
        warehouse: { id: warehouse.id, code: warehouse.code, name_fr: warehouse.name_fr },
        product: productRef,
        available_qty: rdcAvail,
        reserved_qty: '0',
        incoming_qty: '0',
        min_threshold: isUnit ? '25' : '30.000',
        reorder_qty: isUnit ? '100' : '150.000',
        harvested_at: harvestedAt,
        status: new Decimal(rdcAvail).gt(0) ? 'AVAILABLE' : 'OUT_OF_STOCK',
        antigaspi_active: false,
        updated_at: nowIso,
      }));

      return [...localInventory, ...regionalInventory];
    });

  const orderId = '77777777-7777-4777-8777-777777777001';
  const subOrder1Id = '88888888-8888-4888-8888-888888888001';
  const subOrder2Id = '88888888-8888-4888-8888-888888888002';

  const subOrders: MockSubOrderRecord[] = [
    {
      id: subOrder1Id,
      order_id: orderId,
      supplier_id: DEMO_IDS.supplier1,
      sub_order_number: 'ZDN-000123-1',
      supplier: { id: DEMO_IDS.supplier1, farm_name_fr: 'Coopérative El Amel' },
      status: 'CONFIRMED',
      subtotal_dzd: '240.00',
      discount_total_dzd: '96.00',
      total_dzd: '144.00',
      confirmed_at: hoursAgo(1),
      ready_at: null,
      delivered_at: null,
      rejection_reason: null,
      allowed_transitions: ['PREPARING', 'CANCELLED'],
      items: [
        {
          product_id: products[0].id,
          product_name_fr: products[0].name_fr,
          unit_type: 'WEIGHT_KG',
          quantity: '2.000',
          unit_price: '120.00',
          discount_pct: '40.00',
          discount_applied: '96.00',
          line_total: '144.00',
          is_antigaspi: true,
        },
      ],
    },
    {
      id: subOrder2Id,
      order_id: orderId,
      supplier_id: DEMO_IDS.supplier2,
      sub_order_number: 'ZDN-000123-2',
      supplier: { id: DEMO_IDS.supplier2, farm_name_fr: 'Huilerie Kabylie' },
      status: 'PENDING',
      subtotal_dzd: '1250.00',
      discount_total_dzd: '0.00',
      total_dzd: '1250.00',
      confirmed_at: null,
      ready_at: null,
      delivered_at: null,
      rejection_reason: null,
      allowed_transitions: ['CANCELLED'],
      items: [
        {
          product_id: products[2].id,
          product_name_fr: products[2].name_fr,
          unit_type: 'UNIT',
          quantity: '1',
          unit_price: '1250.00',
          discount_pct: '0.00',
          discount_applied: '0.00',
          line_total: '1250.00',
          is_antigaspi: false,
        },
      ],
    },
  ];

  const orders: MockOrderRecord[] = [
    {
      id: orderId,
      order_number: 'ZDN-000123',
      customer_id: DEMO_IDS.customer,
      wilaya_code: 16,
      local_warehouse_id: DEMO_IDS.locAlger,
      delivery_agent_id: null,
      status: 'PENDING',
      subtotal_dzd: '1490.00',
      discount_total_dzd: '96.00',
      delivery_fee_dzd: '300.00',
      total_dzd: '1694.00',
      payment_method: 'COD',
      delivery_address: '12 rue Didouche Mourad, Alger Centre',
      delivery_phone: '0550123456',
      customer_note: 'Sonner au 2e étage svp',
      delivery_code: '7K2P9X',
      delivery_agent: null,
      delivery_failed: false,
      delivery_fail_reason: null,
      pod_photo_url: null,
      created_at: hoursAgo(2),
      delivered_at: null,
      sub_orders: subOrders,
    },
  ];

  const addresses: MockAddressRecord[] = [
    {
      id: '99999999-9999-4999-8999-999999999001',
      customer_id: DEMO_IDS.customer,
      label: 'Maison',
      wilaya_code: 16,
      address: '12 rue Didouche Mourad, Alger Centre',
      phone: '0550123456',
      is_default: true,
      created_at: hoursAgo(120),
    },
  ];

  const notifications: MockNotificationRecord[] = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa001',
      user_id: DEMO_IDS.customer,
      type: 'SUB_ORDER_CONFIRMED',
      title: 'Sous-commande confirmée',
      body: 'Coopérative El Amel a confirmé votre sous-commande ZDN-000123-1.',
      reference_type: 'SUB_ORDER',
      reference_id: subOrder1Id,
      is_read: false,
      created_at: hoursAgo(1),
    },
  ];

  const alerts: Alert[] = [
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbb001',
      warehouse_id: DEMO_IDS.locAlger,
      product: { id: products[4].id, name_fr: products[4].name_fr },
      alert_type: 'LOW_STOCK',
      message: 'Figues sèches de Béni Maouche: 4.500 kg restants (seuil 10.000)',
      is_resolved: false,
      created_at: hoursAgo(3),
      resolved_at: null,
    },
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbb002',
      warehouse_id: DEMO_IDS.locAlger,
      product: { id: products[11].id, name_fr: products[11].name_fr },
      alert_type: 'OUT_OF_STOCK',
      message: 'Jben traditionnel aux herbes: rupture locale (0 restant)',
      is_resolved: false,
      created_at: hoursAgo(5),
      resolved_at: null,
    },
  ];

  const supplyRequests: SupplyRequest[] = [
    {
      id: 'cccccccc-cccc-4ccc-8ccc-ccccccccc001',
      request_number: 'SUP-000045',
      origin: 'SUPPLIER_PROPOSAL',
      status: 'REQUESTED',
      product: { id: products[1].id, name_fr: products[1].name_fr, unit_type: 'WEIGHT_KG' },
      supplier: { id: DEMO_IDS.supplier1, farm_name_fr: 'Coopérative El Amel' },
      dest_warehouse: { id: DEMO_IDS.rdcNorth, code: 'RDC-N', name_fr: 'RDC Nord (Rouiba)' },
      qty_requested: '200.000',
      qty_received: null,
      quality_approved: null,
      qa_note: null,
      harvested_at: hoursAgo(10),
      delivery_info: { date: '2026-12-23', vehicle: 'Renault Master 12345 118 07' },
      quality_photo_url: null,
      supplier_invoice_url: null,
      created_at: hoursAgo(6),
      approved_at: null,
      shipped_at: null,
      received_at: null,
    },
    {
      id: 'cccccccc-cccc-4ccc-8ccc-ccccccccc002',
      request_number: 'SUP-000046',
      origin: 'SUPPLIER_PROPOSAL',
      status: 'REQUESTED',
      product: {
        id: products[2].id,
        name_fr: products[2].name_fr,
        unit_type: products[2].unit_type,
      },
      supplier: { id: DEMO_IDS.supplier2, farm_name_fr: 'Huilerie Kabylie' },
      dest_warehouse: { id: DEMO_IDS.rdcNorth, code: 'RDC-N', name_fr: 'RDC Nord (Rouiba)' },
      qty_requested: '12',
      qty_received: null,
      quality_approved: null,
      qa_note: null,
      harvested_at: null,
      delivery_info: null,
      quality_photo_url: null,
      supplier_invoice_url: null,
      created_at: hoursAgo(4),
      approved_at: null,
      shipped_at: null,
      received_at: null,
    },
  ];

  const transfers: Transfer[] = [
    {
      id: 'dddddddd-dddd-4ddd-8ddd-ddddddddd001',
      transfer_number: 'TRF-000012',
      transfer_type: 'RDC_TO_LOCAL',
      status: 'IN_TRANSIT',
      source_warehouse: { id: DEMO_IDS.rdcNorth, code: 'RDC-N', name_fr: 'RDC Nord (Rouiba)' },
      dest_warehouse: { id: DEMO_IDS.locAlger, code: 'LOC-ALG', name_fr: 'Entrepôt Alger' },
      items: [
        {
          product: { id: products[11].id, name_fr: products[11].name_fr },
          qty_requested: '40',
          qty_shipped: '40',
          qty_received: null,
        },
      ],
      estimated_arrival_at: new Date(now.getTime() + 4 * 3600_000).toISOString(),
      created_at: hoursAgo(4),
      approved_at: hoursAgo(3),
      shipped_at: hoursAgo(2),
      received_at: null,
    },
  ];

  return {
    users,
    wilayas,
    warehouses,
    categories: CATEGORIES,
    seasonalProduce,
    products,
    inventories,
    carts: [],
    orders,
    subOrders,
    addresses,
    notifications,
    alerts,
    supplyRequests,
    transfers,
    settings: {
      antigaspi_hours: 48,
      antigaspi_discount_pct: 40,
      delivery_fee_dzd: 300,
    },
    idempotencyKeys: {},
    ratings: [],
    nextOrderSeq: 124,
    nextTransferSeq: 13,
    nextSupplySeq: 47,
  };
}
