import type { ShopPresetTemplate, ShopType, MenuItem } from '../types/shop';

export const BUILTIN_PRESET_IDS = ['pakoda_soup', 'tea_bakery', 'tiffin_eatery', 'custom'] as const;

export const SHOP_PRESETS: Record<string, ShopPresetTemplate> = {
  pakoda_soup: {
    type: 'pakoda_soup',
    labelTa: 'சிக்கன் பக்கோடா & சூப் கடை',
    labelEn: 'Chicken Pakoda & Soup Shop',
    subtitleTa: 'பக்கோடா, சிக்கன் 65, காடை, சூப் வகைகள்',
    subtitleEn: 'Pakoda, Chicken 65, Kaadai & hot soups',
    defaultShopNameTa: 'அம்மா சிக்கன் பக்கோடா & சூப்',
    defaultShopNameEn: 'Amma Chicken Pakoda & Soup',
    categories: [
      { id: 'pakoda_fry', nameTa: 'பக்கோடா & போண்டா', nameEn: 'Pakoda & Bonda' },
      { id: 'soup', nameTa: 'சூப்', nameEn: 'Soup' },
    ],
    products: [
      { id: 'pk_100', nameTa: 'சிக்கன் பக்கோடா 100g', nameEn: 'Chicken Pakoda 100g', price: 60, category: 'pakoda_fry' },
      { id: 'pk_250', nameTa: 'சிக்கன் பக்கோடா 250g', nameEn: 'Chicken Pakoda 250g', price: 130, category: 'pakoda_fry' },
      { id: 'sp_soup', nameTa: 'சூப்', nameEn: 'Soup', price: 40, category: 'soup' },
      { id: 'sp_parcel', nameTa: 'சூப் பார்சல்', nameEn: 'Soup Parcel', price: 50, category: 'soup' },
      { id: 'pk_eggbonda', nameTa: 'முட்டை போண்டா', nameEn: 'Egg Bonda', price: 15, category: 'pakoda_fry' },
    ],
    expenseCategories: [
      { id: 'exp_chicken', nameTa: 'சிக்கன் / கோழி', nameEn: 'Raw Chicken' },
      { id: 'exp_oil', nameTa: 'சமையல் எண்ணெய்', nameEn: 'Cooking Oil' },
      { id: 'exp_masala', nameTa: 'மசாலா & மாவு', nameEn: 'Masala & Flour' },
      { id: 'exp_soup_mat', nameTa: 'சூப் எலும்பு & கீரை', nameEn: 'Soup Bones & Herbs' },
      { id: 'exp_onion', nameTa: 'வெங்காயம் & எலுமிச்சை', nameEn: 'Onion & Lemon' },
      { id: 'exp_gas', nameTa: 'கேஸ் சிலிண்டர்', nameEn: 'Gas Cylinder' },
      { id: 'exp_parcel', nameTa: 'பார்சல் கவர் & கப்', nameEn: 'Parcel Covers & Cups' },
      { id: 'exp_wages', nameTa: 'வேலையாள் சம்பளம்', nameEn: 'Staff Wages' },
      { id: 'exp_rent_eb', nameTa: 'வாடகை & மின்சாரம்', nameEn: 'Rent & EB Bill' },
      { id: 'exp_other', nameTa: 'இதர செலவு', nameEn: 'Other Expense' },
    ],
  },

  tea_bakery: {
    type: 'tea_bakery',
    labelTa: 'டீ கடை & பேக்கரி',
    labelEn: 'Tea Shop & Bakery',
    subtitleTa: 'டீ, காபி, வடை, சமோசா, பப்ஸ், பன்',
    subtitleEn: 'Tea, Coffee, Vada, Samosa, Puffs & Bun',
    defaultShopNameTa: 'செல்வம் டீ & பேக்கரி',
    defaultShopNameEn: 'Selvam Tea & Bakery',
    categories: [
      { id: 'hot', nameTa: 'டீ & காபி', nameEn: 'Hot Drinks' },
      { id: 'snacks', nameTa: 'வடை & ஸ்நாக்ஸ்', nameEn: 'Snacks' },
      { id: 'bakery', nameTa: 'பேக்கரி', nameEn: 'Bakery' },
      { id: 'cold', nameTa: 'கூல் டிரிங்க்ஸ்', nameEn: 'Cold Drinks' },
    ],
    products: [
      { id: 'tb_tea', nameTa: 'டீ', nameEn: 'Tea', price: 12, category: 'hot' },
      { id: 'tb_coffee', nameTa: 'காபி', nameEn: 'Filter Coffee', price: 18, category: 'hot' },
      { id: 'tb_milk', nameTa: 'பால்', nameEn: 'Hot Milk', price: 15, category: 'hot' },
      { id: 'tb_lemon_tea', nameTa: 'லெமன் டீ', nameEn: 'Lemon Tea', price: 15, category: 'hot' },
      { id: 'tb_medu_vada', nameTa: 'மெது வடை', nameEn: 'Medu Vada', price: 10, category: 'snacks' },
      { id: 'tb_masal_vada', nameTa: 'மசால் வடை', nameEn: 'Masal Vada', price: 10, category: 'snacks' },
      { id: 'tb_samosa', nameTa: 'சமோசா', nameEn: 'Samosa', price: 15, category: 'snacks' },
      { id: 'tb_bajji', nameTa: 'பஜ்ஜி / போண்டா', nameEn: 'Bajji / Bonda', price: 10, category: 'snacks' },
      { id: 'tb_egg_puff', nameTa: 'முட்டை பப்ஸ்', nameEn: 'Egg Puff', price: 25, category: 'bakery' },
      { id: 'tb_veg_puff', nameTa: 'வெஜ் பப்ஸ்', nameEn: 'Veg Puff', price: 20, category: 'bakery' },
      { id: 'tb_bun_jam', nameTa: 'பன் பட்டர் ஜாம்', nameEn: 'Bun Butter Jam', price: 25, category: 'bakery' },
      { id: 'tb_cake', nameTa: 'டீ கேக்', nameEn: 'Tea Cake', price: 15, category: 'bakery' },
      { id: 'tb_cool', nameTa: 'கூல் டிரிங்க்ஸ்', nameEn: 'Cool Drinks', price: 20, category: 'cold' },
      { id: 'tb_water', nameTa: 'தண்ணீர் பாட்டில்', nameEn: 'Water Bottle', price: 20, category: 'cold' },
    ],
    expenseCategories: [
      { id: 'exp_milk', nameTa: 'பால்', nameEn: 'Milk' },
      { id: 'exp_tea_powder', nameTa: 'டீத்தூள் & காபி', nameEn: 'Tea & Coffee Powder' },
      { id: 'exp_sugar', nameTa: 'சர்க்கரை', nameEn: 'Sugar' },
      { id: 'exp_oil_flour', nameTa: 'எண்ணெய் & மாவு', nameEn: 'Oil & Flour' },
      { id: 'exp_bakery_stock', nameTa: 'பேக்கரி சரக்கு', nameEn: 'Bakery Stock' },
      { id: 'exp_gas', nameTa: 'கேஸ் சிலிண்டர்', nameEn: 'Gas Cylinder' },
      { id: 'exp_cups', nameTa: 'பேப்பர் கப் & கவர்', nameEn: 'Paper Cups & Covers' },
      { id: 'exp_wages', nameTa: 'வேலையாள் சம்பளம்', nameEn: 'Staff Wages' },
      { id: 'exp_rent_eb', nameTa: 'வாடகை & மின்சாரம்', nameEn: 'Rent & EB Bill' },
      { id: 'exp_other', nameTa: 'இதர செலவு', nameEn: 'Other Expense' },
    ],
  },

  tiffin_eatery: {
    type: 'tiffin_eatery',
    labelTa: 'டிபன் & சிற்றுண்டி கடை',
    labelEn: 'Tiffin & Small Eatery',
    subtitleTa: 'இட்லி, தோசை, பரோட்டா, ஆம்லெட்',
    subtitleEn: 'Idli, Dosa, Parotta & Omelette',
    defaultShopNameTa: 'அன்னபூரணி சிற்றுண்டி கடை',
    defaultShopNameEn: 'Annapoorani Tiffin Center',
    categories: [
      { id: 'tiffin', nameTa: 'டிபன்', nameEn: 'Tiffin' },
      { id: 'parotta_egg', nameTa: 'பரோட்டா & முட்டை', nameEn: 'Parotta & Egg' },
      { id: 'drinks', nameTa: 'பானங்கள்', nameEn: 'Drinks' },
    ],
    products: [
      { id: 'tf_idli', nameTa: 'இட்லி (2 எண்ணம்)', nameEn: 'Idli (2 pcs)', price: 20, category: 'tiffin' },
      { id: 'tf_dosa', nameTa: 'தோசை', nameEn: 'Plain Dosa', price: 35, category: 'tiffin' },
      { id: 'tf_roast', nameTa: 'நெய் ரோஸ்ட்', nameEn: 'Ghee Roast', price: 55, category: 'tiffin' },
      { id: 'tf_egg_dosa', nameTa: 'முட்டை தோசை', nameEn: 'Egg Dosa', price: 50, category: 'tiffin' },
      { id: 'tf_pongal', nameTa: 'வெண் பொங்கல்', nameEn: 'Ven Pongal', price: 40, category: 'tiffin' },
      { id: 'tf_parotta', nameTa: 'பரோட்டா (2 எண்ணம்)', nameEn: 'Parotta (2 pcs)', price: 35, category: 'parotta_egg' },
      { id: 'tf_kothu', nameTa: 'கொத்து பரோட்டா', nameEn: 'Kothu Parotta', price: 90, category: 'parotta_egg' },
      { id: 'tf_omelette', nameTa: 'ஆம்லெட்', nameEn: 'Omelette', price: 20, category: 'parotta_egg' },
      { id: 'tf_kalaki', nameTa: 'கலகி', nameEn: 'Kalaki', price: 25, category: 'parotta_egg' },
      { id: 'tf_tea', nameTa: 'டீ / காபி', nameEn: 'Tea / Coffee', price: 15, category: 'drinks' },
      { id: 'tf_water', nameTa: 'தண்ணீர் பாட்டில்', nameEn: 'Water Bottle', price: 20, category: 'drinks' },
    ],
    expenseCategories: [
      { id: 'exp_rice_dal', nameTa: 'அரிசி & பருப்பு', nameEn: 'Rice & Dal' },
      { id: 'exp_veggies', nameTa: 'காய்கறிகள் & தேங்காய்', nameEn: 'Vegetables & Coconut' },
      { id: 'exp_egg_meat', nameTa: 'முட்டை & சால்னா பொருட்கள்', nameEn: 'Eggs & Salna Stock' },
      { id: 'exp_oil', nameTa: 'சமையல் எண்ணெய்', nameEn: 'Cooking Oil' },
      { id: 'exp_gas', nameTa: 'கேஸ் சிலிண்டர்', nameEn: 'Gas Cylinder' },
      { id: 'exp_parcel', nameTa: 'பார்சல் இலை & கவர்', nameEn: 'Parcel Leaves & Covers' },
      { id: 'exp_wages', nameTa: 'வேலையாள் சம்பளம்', nameEn: 'Staff Wages' },
      { id: 'exp_rent_eb', nameTa: 'வாடகை & மின்சாரம்', nameEn: 'Rent & EB Bill' },
      { id: 'exp_other', nameTa: 'இதர செலவு', nameEn: 'Other Expense' },
    ],
  },

  custom: {
    type: 'custom',
    labelTa: 'சுய கடை (வெற்று)',
    labelEn: 'Custom Shop (Blank)',
    subtitleTa: 'உங்கள் பொருட்களை நீங்களே சேர்க்கலாம்',
    subtitleEn: 'Start clean and add your own products',
    defaultShopNameTa: 'என் கடை கணக்கு',
    defaultShopNameEn: 'My Shop Ledger',
    categories: [
      { id: 'main', nameTa: 'முக்கிய பொருட்கள்', nameEn: 'Main Items' },
      { id: 'special', nameTa: 'ஸ்பெஷல்', nameEn: 'Specials' },
      { id: 'drinks', nameTa: 'பானங்கள்', nameEn: 'Drinks' },
      { id: 'other', nameTa: 'மற்றவை', nameEn: 'Others' },
    ],
    products: [],
    expenseCategories: [
      { id: 'exp_stock', nameTa: 'சரக்கு கொள்முதல்', nameEn: 'Stock Purchase' },
      { id: 'exp_raw', nameTa: 'மூலப்பொருட்கள்', nameEn: 'Raw Materials' },
      { id: 'exp_gas_eb', nameTa: 'கேஸ் & மின்சாரம்', nameEn: 'Gas & EB Bill' },
      { id: 'exp_parcel', nameTa: 'பார்சல் பொருட்கள்', nameEn: 'Packaging' },
      { id: 'exp_wages', nameTa: 'சம்பளம்', nameEn: 'Staff Wages' },
      { id: 'exp_rent', nameTa: 'கடை வாடகை', nameEn: 'Shop Rent' },
      { id: 'exp_other', nameTa: 'இதர செலவு', nameEn: 'Other Expense' },
    ],
  },
};

export function createMenuItemsFromPreset(
  shopType: ShopType,
  presetsMap: Record<string, ShopPresetTemplate> = SHOP_PRESETS
): MenuItem[] {
  const preset = presetsMap[shopType] || SHOP_PRESETS[shopType] || SHOP_PRESETS.pakoda_soup;
  const now = Date.now();
  return preset.products.map((item, idx) => ({
    ...item,
    active: true,
    sortOrder: idx,
    updatedAt: now,
  }));
}
