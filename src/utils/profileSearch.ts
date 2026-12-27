import { FAQ_ITEMS } from '@/data/faq';
import {
  CURRENCY_OPTIONS,
  EXPENSE_CATEGORIES,
  NOTIFICATION_SOUND_OPTIONS,
  type AppPersistedState,
  type IoniconsName,
} from '@/types/app';

export type ProfileSearchAction =
  | { type: 'toggleTheme' }
  | { type: 'openCurrency' }
  | { type: 'openZincir' }
  | { type: 'openChainReport' }
  | { type: 'openScoreGuide' }
  | { type: 'openCuzdan'; focus?: 'savings' | 'groups' | 'categories' }
  | { type: 'openWalletSummary' }
  | { type: 'openCalendar'; mode?: 'habits' | 'finance' }
  | { type: 'openFaq'; faqId?: string }
  | { type: 'openUsageGuide' }
  | { type: 'openReminderModal' }
  | { type: 'testNotification'; target: 'habits' | 'payments' }
  | { type: 'exportBackup' }
  | { type: 'importBackup' }
  | { type: 'editName' }
  | { type: 'openDemoReset' }
  | { type: 'openWipeAll' };

export interface ProfileSearchResult {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  icon: IoniconsName;
  score: number;
  action: ProfileSearchAction;
}

interface IndexedEntry {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  icon: IoniconsName;
  keywords: string;
  action: ProfileSearchAction;
}

/** Turkish-aware lowercase + diacritic folding so 'Cüzdan', 'cuzdan', 'İ', 'ı' all match seamlessly. */
export function normalizeTR(input: string): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Fast bounded Levenshtein distance (<= 2) for elastic typo tolerance (e.g. 'grafk' -> 'grafik'). */
function isFuzzyClose(a: string, b: string): boolean {
  if (a.length < 3 || b.length < 3) return false;
  if (Math.abs(a.length - b.length) > 2) return false;
  const maxDist = a.length >= 6 ? 2 : 1;
  const m = a.length;
  const n = b.length;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return false;
    [prev, curr] = [curr, prev];
  }
  return prev[n] <= maxDist;
}

function scoreEntry(queryNorm: string, tokens: string[], entry: IndexedEntry): number {
  const titleNorm = normalizeTR(entry.title);
  const subNorm = normalizeTR(entry.subtitle);
  const kwNorm = normalizeTR(entry.keywords);
  const combined = `${titleNorm} ${subNorm} ${kwNorm}`;
  const combinedWords = combined.split(' ');

  let totalScore = 0;
  if (titleNorm === queryNorm) totalScore += 120;
  else if (titleNorm.startsWith(queryNorm)) totalScore += 75;
  else if (titleNorm.includes(queryNorm)) totalScore += 52;

  for (const tok of tokens) {
    if (!tok) continue;
    if (titleNorm.startsWith(tok) || titleNorm.includes(` ${tok}`)) {
      totalScore += 36;
    } else if (titleNorm.includes(tok)) {
      totalScore += 26;
    } else if (kwNorm.includes(tok)) {
      totalScore += 22;
    } else if (subNorm.includes(tok)) {
      totalScore += 16;
    } else if (tok.length >= 3 && combinedWords.some((w) => isFuzzyClose(tok, w))) {
      totalScore += 14;
    } else {
      // Every query token must match at least fuzzily so multi-word queries stay sharp
      return 0;
    }
  }
  return totalScore;
}

const STATIC_ENTRIES: IndexedEntry[] = [
  {
    id: 'act_theme',
    title: 'Koyu / Açık Tema',
    subtitle: 'Uygulama görünüm modunu anında değiştir',
    badge: 'Ayar',
    icon: 'moon-outline',
    keywords: 'tema dark light karanlik aydinlik renk gorunum mod gece',
    action: { type: 'toggleTheme' },
  },
  {
    id: 'act_currency',
    title: 'Para Birimi',
    subtitle: CURRENCY_OPTIONS.map((c) => `${c.code} (${c.symbol})`).join(' · '),
    badge: 'Ayar',
    icon: 'cash-outline',
    keywords:
      'para birimi kur tl try dolar usd euro eur sterlin gbp egp misir aed sar chf doviz',
    action: { type: 'openCurrency' },
  },
  {
    id: 'act_zincir',
    title: 'Zincir Ayarları & Özet',
    subtitle: 'İstikrar oranı, mola hakkı, skor rehberi ve rapor',
    badge: 'Zincir',
    icon: 'link-outline',
    keywords: 'zincir aliskanlik rutin seri istikrar mola freeze puan',
    action: { type: 'openZincir' },
  },
  {
    id: 'act_chain_report',
    title: 'Zincir Raporu & Analiz',
    subtitle: '35 günlük ritim haritası, alışkanlık oranı ve hedef arşivi',
    badge: 'Rapor',
    icon: 'stats-chart-outline',
    keywords: 'zincir raporu analiz isi haritasi ritim haftalik aylik yillik arsiv wrapped',
    action: { type: 'openChainReport' },
  },
  {
    id: 'act_score_guide',
    title: 'Zincir Skoru Nasıl Hesaplanır?',
    subtitle: '80 puan istikrar + 20 puan seri bonusu açıklaması',
    badge: 'Rehber',
    icon: 'help-circle-outline',
    keywords: 'zincir skoru hesaplama puan halka kirmizi yesil mavi',
    action: { type: 'openScoreGuide' },
  },
  {
    id: 'act_cuzdan',
    title: 'Cüzdan Ayarları & Yönetim',
    subtitle: 'Aylık kalan, birikim hedefleri, ödeme grupları ve kategoriler',
    badge: 'Cüzdan',
    icon: 'wallet-outline',
    keywords: 'cuzdan harcama finans butce gelir gider sabit odeme abonelik',
    action: { type: 'openCuzdan' },
  },
  {
    id: 'act_wallet_summary',
    title: 'Cüzdan Özeti & Pasta Grafik',
    subtitle: 'Kategori pasta grafiği, toplam gelir/gider ve tüm hareketler',
    badge: 'Rapor',
    icon: 'pie-chart-outline',
    keywords:
      'cuzdan ozeti pasta dilimi grafik donut kategori dagilimi hareketler gelir gider toplam',
    action: { type: 'openWalletSummary' },
  },
  {
    id: 'act_savings',
    title: 'Birikim Hedefleri & Kumbara',
    subtitle: 'Aktif ve tamamlanan tüm birikim hedeflerini yönet',
    badge: 'Cüzdan',
    icon: 'sparkles-outline',
    keywords: 'birikim kumbara hedef para at cek tasiyor tasarruf',
    action: { type: 'openCuzdan', focus: 'savings' },
  },
  {
    id: 'act_groups',
    title: 'Üst Ödeme Grupları',
    subtitle: 'YouTube, Apple, Netflix gibi abonelik platform grupları',
    badge: 'Cüzdan',
    icon: 'layers-outline',
    keywords: 'ust odeme gruplari platform abonelik youtube apple netflix spotify',
    action: { type: 'openCuzdan', focus: 'groups' },
  },
  {
    id: 'act_categories',
    title: 'Harcama Kategorileri',
    subtitle: 'Yeni harcama kategorisi ve ikonu ekle veya düzenle',
    badge: 'Cüzdan',
    icon: 'pricetags-outline',
    keywords: 'harcama kategorileri kategori ikon duzenle ekle market yemek kahve fatura',
    action: { type: 'openCuzdan', focus: 'categories' },
  },
  {
    id: 'act_calendar',
    title: 'Takvim Görünüm Ayarları',
    subtitle: 'Takvimde gizlenecek alışkanlık, kategori ve ödemeleri seç',
    badge: 'Takvim',
    icon: 'calendar-outline',
    keywords: 'takvim gizle filtre goster sakla mola harcama gelir kumbara',
    action: { type: 'openCalendar' },
  },
  {
    id: 'act_faq',
    title: 'Sıkça Sorulan Sorular (SSS)',
    subtitle: 'Uygulamada yapabileceğin her şey, kısayollar ve ipuçları',
    badge: 'Yardım',
    icon: 'chatbubble-ellipses-outline',
    keywords: 'sss sikca sorulan sorular yardim nasil kullanilir ipucu faq destek',
    action: { type: 'openFaq' },
  },
  {
    id: 'act_usage_guide',
    title: 'Kullanım Rehberi',
    subtitle: '4 ekranlık hızlı başlangıç tanıtım kartlarını tekrar gör',
    badge: 'Rehber',
    icon: 'book-outline',
    keywords: 'kullanim rehberi tanitim onboarding baslangic kilavuz',
    action: { type: 'openUsageGuide' },
  },
  {
    id: 'act_add_reminder',
    title: 'Yeni Hatırlatıcı Ekle',
    subtitle: 'Rutinler veya Ödemeler için günlük saatli bildirim kur',
    badge: 'Bildirim',
    icon: 'notifications-outline',
    keywords:
      'hatirlatici bildirim saat alarm ses kristal su damlasi zen modern tik ' +
      NOTIFICATION_SOUND_OPTIONS.map((s) => s.label).join(' '),
    action: { type: 'openReminderModal' },
  },
  {
    id: 'act_test_habit_notif',
    title: 'Test: Rutin Bildirimi Gönder',
    subtitle: 'Seçili rutin sesiyle canlı interaktif test bildirimi dene',
    badge: 'Bildirim',
    icon: 'sparkles-outline',
    keywords: 'test bildirimi rutin ses dene',
    action: { type: 'testNotification', target: 'habits' },
  },
  {
    id: 'act_test_pay_notif',
    title: 'Test: Ödeme Bildirimi Gönder',
    subtitle: 'Seçili cüzdan sesiyle canlı ödeme test bildirimi dene',
    badge: 'Bildirim',
    icon: 'wallet-outline',
    keywords: 'test bildirimi odeme cuzdan ses dene',
    action: { type: 'testNotification', target: 'payments' },
  },
  {
    id: 'act_backup_export',
    title: 'Veri Yedekleme — Dışa Aktar (.json)',
    subtitle: 'Tüm verilerini çevrimdışı tek JSON dosyasına kaydet',
    badge: 'Veri',
    icon: 'share-outline',
    keywords: 'yedek backup disa aktar json kaydet export offline cevrimdisi',
    action: { type: 'exportBackup' },
  },
  {
    id: 'act_backup_import',
    title: 'Veri Yedekleme — Geri Yükle',
    subtitle: 'Daha önce aldığın .json yedek dosyasından geri dön',
    badge: 'Veri',
    icon: 'folder-open-outline',
    keywords: 'geri yukle import restore yedek kurtar json',
    action: { type: 'importBackup' },
  },
  {
    id: 'act_edit_name',
    title: 'Kullanıcı Adını Düzenle',
    subtitle: 'Profil ismini değiştir (maks. 28 karakter)',
    badge: 'Profil',
    icon: 'create-outline',
    keywords: 'kullanici adi isim profil degistir kalem',
    action: { type: 'editName' },
  },
  {
    id: 'act_demo_reset',
    title: 'Demo Verilerini Sil',
    subtitle: 'Örnek başlangıç kayıtlarını temizle',
    badge: 'Veri',
    icon: 'refresh-outline',
    keywords: 'demo verilerini sil sifirla ornek temizle',
    action: { type: 'openDemoReset' },
  },
  {
    id: 'act_wipe_all',
    title: 'Bütün Verileri Temizle',
    subtitle: 'Kullanıcı adı onayıyla tüm verileri sıfırla',
    badge: 'Veri',
    icon: 'trash-outline',
    keywords: 'butun verileri temizle fabrika sifirla hepsini sil',
    action: { type: 'openWipeAll' },
  },
];

export function searchProfileEverything(
  query: string,
  state: AppPersistedState
): ProfileSearchResult[] {
  const qNorm = normalizeTR(query);
  if (!qNorm) return [];
  const tokens = qNorm.split(' ').filter(Boolean);

  const dynamicEntries: IndexedEntry[] = [];

  // Index all FAQ questions & answers
  for (const faq of FAQ_ITEMS) {
    dynamicEntries.push({
      id: `srch_${faq.id}`,
      title: faq.question,
      subtitle: faq.answer,
      badge: 'SSS',
      icon: 'help-circle-outline',
      keywords: `sss soru ${faq.category} ${faq.keywords.join(' ')}`,
      action: { type: 'openFaq', faqId: faq.id },
    });
  }

  // Index live user habits -> opens Zincir hub / Calendar filter
  for (const h of state.habits) {
    dynamicEntries.push({
      id: `srch_h_${h.id}`,
      title: h.title,
      subtitle: 'Alışkanlık / Rutin · Zincir & Takvim görünümünde yönet',
      badge: 'Alışkanlık',
      icon: 'link-outline',
      keywords: `aliskanlik rutin zincir takvim ${h.tag ?? ''}`,
      action: { type: 'openCalendar', mode: 'habits' },
    });
  }

  // Index live user savings goals
  for (const g of state.savingsGoals ?? []) {
    dynamicEntries.push({
      id: `srch_sg_${g.id}`,
      title: g.title,
      subtitle: `Birikim hedefi · ${g.saved} / ${g.target}`,
      badge: 'Kumbara',
      icon: 'sparkles-outline',
      keywords: 'birikim kumbara hedef cuzdan',
      action: { type: 'openCuzdan', focus: 'savings' },
    });
  }

  // Index live user expense categories
  const cats =
    state.expenseCategories && state.expenseCategories.length > 0
      ? state.expenseCategories
      : EXPENSE_CATEGORIES;
  for (const c of cats) {
    dynamicEntries.push({
      id: `srch_cat_${c.id}`,
      title: c.label,
      subtitle: 'Harcama kategorisi · Cüzdan altında düzenle',
      badge: 'Kategori',
      icon: c.icon,
      keywords: 'kategori harcama cuzdan takvim',
      action: { type: 'openCuzdan', focus: 'categories' },
    });
  }

  // Index live user payment groups
  for (const grp of state.paymentGroups) {
    dynamicEntries.push({
      id: `srch_grp_${grp}`,
      title: grp,
      subtitle: 'Üst ödeme grubu · Cüzdan altında yönet',
      badge: 'Grup',
      icon: 'layers-outline',
      keywords: 'ust odeme grubu abonelik cuzdan',
      action: { type: 'openCuzdan', focus: 'groups' },
    });
  }

  const allEntries = [...STATIC_ENTRIES, ...dynamicEntries];
  const scored: ProfileSearchResult[] = [];
  for (const entry of allEntries) {
    const sc = scoreEntry(qNorm, tokens, entry);
    if (sc > 0) {
      scored.push({
        id: entry.id,
        title: entry.title,
        subtitle: entry.subtitle,
        badge: entry.badge,
        icon: entry.icon,
        score: sc,
        action: entry.action,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 10);
}
