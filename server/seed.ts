import { DAY } from '../shared/rules.ts';
import { checkCsv, creditCompany } from './business.ts';
import { type Ctx, newId, now } from './ctx.ts';
import { post } from './ledger.ts';
import { hashPassword } from './vault.ts';

export const DEMO_PASSWORD = 'avalan-demo';
/** Every shop here is invented. Replace with signed partners. */
const SHOPS: [string, string, string, string, string, string, number, number][] = [
  ['rakwa', 'ركوة', 'Rakwa', 'coffee', 'قهوة سعودية ومختصة', 'Saudi and speciality coffee', 25, 1000],
  ['tamra', 'تمرة وفستق', 'Tamra & Pistachio', 'sweets', 'تمور محشية وحلويات', 'Stuffed dates and sweets', 25, 1000],
  ['dukhoon', 'دخون الدار', 'Dukhoon Aldar', 'perfume', 'عود وبخور وعطور', 'Oud, incense and perfume', 50, 1200],
  ['nasij', 'نسيج', 'Naseej', 'fashion', 'عبايات وأزياء يومية', 'Abayas and everyday wear', 50, 1000],
  ['warraq', 'الورّاق', 'Alwarraq', 'books', 'كتب وقرطاسية', 'Books and stationery', 25, 800],
  ['mezan', 'ميزان المطبخ', 'Mizan Kitchen', 'home', 'أدوات مطبخ ومفارش', 'Kitchenware and linen', 50, 900],
  ['dawlab', 'دولاب الألعاب', 'Toy Dolab', 'kids', 'ألعاب ومستلزمات مواليد', 'Toys and newborn essentials', 25, 900],
  ['shahin', 'شاحن', 'Shahin', 'electronics', 'أجهزة وإكسسوارات', 'Devices and accessories', 50, 500],
  ['wadi', 'وادي للرحلات', 'Wadi Trips', 'travel', 'رحلات بر وكشتات', 'Desert camps and day trips', 100, 800],
  ['saha', 'ساحة', 'Saha', 'sport', 'أندية وملابس رياضية', 'Gyms and sportswear', 50, 800],
];

export function seed(c: Ctx) {
  if (c.db.get('SELECT 1 x FROM merchants LIMIT 1')) return;
  c.db.tx(() => {
    for (const [id, name_ar, name_en, category, about_ar, about_en, min, commission_bps] of SHOPS)
      c.db.insert('merchants', { id, name_ar, name_en, category, about_ar, about_en, min: min * 100, commission_bps });
    c.db.insert('orgs', { id: 'org_sadeem', name_ar: 'شركة سديم التقنية', name_en: 'Sadeem Technology', vat_no: '311111111100003' });
    const pass = hashPassword(DEMO_PASSWORD);
    const staff: [string, string, string, string, string, string | null, string | null][] = [
      ['stf_khalid', 'khalid@sadeem.example', 'خالد، الموارد البشرية', 'Khalid, HR', 'maker', 'org_sadeem', null],
      ['stf_maha', 'maha@sadeem.example', 'مها، المالية', 'Maha, Finance', 'approver', 'org_sadeem', null],
      ['stf_sami', 'sami@rakwa.example', 'سامي، كاشير ركوة', 'Sami, cashier at Rakwa', 'cashier', null, 'rakwa'],
      ['stf_ops', 'ops@avalan.example', 'عمليات أفالان', 'Avalan operations', 'ops', null, null],
    ];
    for (const [id, email, name_ar, name_en, role, org_id, merchant_id] of staff) c.db.insert('staff', { id, email, name_ar, name_en, role, org_id, merchant_id, pass });
    creditCompany(c, 'org_sadeem', 25_000_00);

    const k = checkCsv('نورة العتيبي,0501112201,250\nفهد الحربي,0501112202,250\nلمى الشمري,0501112203,400\nعبدالله القحطاني,0501112204,250\nجود الدوسري,0501112205,600');
    const id = newId('bat');
    c.db.insert('batches', { id, org_id: 'org_sadeem', title: 'موظفو الربع الرابع', occasion: 'thanks', message: 'شكراً على ربع استثنائي. تستاهلون.', send_at: now(c) + 5 * 60_000, face: k.face, fee: k.fee, vat: k.vat, created_by: 'stf_khalid', created_at: now(c) });
    for (const r of k.rows) c.db.insert('batch_rows', { batch_id: id, ...r });

    const pot = newId('pot');
    c.db.insert('pots', { id: pot, token: 'demo-qattah', manage_hash: 'none', title: 'مولودة ريم', occasion: 'newborn', for_name: 'ريم', for_phone: '966501112233', organiser_name: 'هند', organiser_phone: '966501112244', target: 1500_00, closes_at: now(c) + 6 * DAY, created_at: now(c) });
    const shares: [string, string, number][] = [['هند', 'ألف مبروك يا ريم، تتربى بعزكم.', 300], ['أبو سعود', 'الله يجعلها قرة عين لكم.', 200], ['سارة من التسويق', 'بانتظار الصور كل يوم!', 150], ['الفريق الليلي', 'مبروك، ونامي متى ما قدرتي.', 220]];
    shares.forEach(([name, wish, sar], i) => {
      c.db.insert('intents', { id: newId('pay'), purpose: 'share', idem: `seed-share-${i}`, print: 'seed', amount: sar * 100, state: 'used', ref: `sbx_seed_${i}`, at: now(c) });
      c.db.insert('shares', { id: newId('shr'), pot_id: pot, name, wish, amount: sar * 100, payment_ref: `sbx_seed_${i}`, at: now(c) - (4 - i) * 3_600_000 });
      post(c, 'qattah share', pot, [['cash', sar * 100], ['pots_owed', -sar * 100]]);
    });
  });
}
