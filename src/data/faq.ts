export type FaqCategory = 'all' | 'zincir' | 'cuzdan' | 'takvim' | 'bildirim';

export interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  question: string;
  answer: string;
  keywords: string[];
}

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'faq_chain_score',
    category: 'zincir',
    question: 'Zincir skoru (0–100) nasıl hesaplanır?',
    answer:
      'İki parçadan oluşur: Son 30 günlük ortalama tamamlanma oranın en fazla 80 puan, günlük hedeflerin en az %50’sini tamamladığın kesintisiz seri ise (21 günde tavan) en fazla 20 bonus puan getirir. Uygulamayı yüklemeden önceki günler puanını düşürmez.',
    keywords: ['skor', 'puan', 'hesaplama', 'istikrar', 'seri', 'zincir'],
  },
  {
    id: 'faq_freeze',
    category: 'zincir',
    question: 'Mola Günü (❄) nedir, zinciri nasıl korur?',
    answer:
      'Hasta olduğun, seyahatte olduğun veya yetişemediğin günlerde zincirini kırmamak için ayda 2 mola hakkın vardır. Seçili günde "Mola" hapına dokunduğunda o halka buz mavisi görünür; serini ve 30 günlük puanını kırmaz.',
    keywords: ['mola', 'freeze', 'dondur', 'izin', 'kırılma', 'hasta', 'tatil'],
  },
  {
    id: 'faq_interval_habits',
    category: 'zincir',
    question: 'Her gün değil de 3 günde bir veya 17 günde bir tekrarlayan iş nasıl eklenir?',
    answer:
      'Ortadaki + butonundan "Alışkanlık / Rutin" açtığında Günlük sekmesindeki tekrar sayacını 1 ile 365 gün arasında ayarlayabilirsin (ör. çiçek sulama 3 günde bir, genel temizlik 17 günde bir). Takvimde de yalnızca o günlerde planlı görünür.',
    keywords: ['tekrar', 'günde bir', 'sayaç', 'çiçek', 'rutin', 'alt adım', '365'],
  },
  {
    id: 'faq_habit_edit_swipe',
    category: 'zincir',
    question: 'Alışkanlıkları nasıl düzenlerim veya zincir görünümleri arasında nasıl kaydırırım?',
    answer:
      'Herhangi bir alışkanlık veya rutin kartına basılı tutarak adını, sıklığını ve alt adımlarını düzenleyebilir ya da silebilirsin. Zincir grafiğinin içinden sağa-sola kaydırarak Haftalık ↔ Aylık ↔ Yıllık arasında gezebilir, ekranın en sağ/sol kenarından çekerek yan sekmeye geçebilirsin.',
    keywords: ['düzenle', 'sil', 'uzun bas', 'kaydır', 'swipe', 'haftalık', 'aylık', 'yıllık'],
  },
  {
    id: 'faq_income_vs_savings',
    category: 'cuzdan',
    question: 'Gelir ile Birikim Kumbarası aynı para mı, 500 gelir + 300 birikim 800 mü olur?',
    answer:
      'Hayır, asla çift sayılmaz. Kumbaraya para atarken "Bu ayın bakiyesinden düş" anahtarı varsayılan olarak açıktır: 500 ₺ gelir + 300 ₺ birikim eklediğinde Gelir 500 ₺, Birikim 300 ₺ ve harcanabilir Kalan 200 ₺ görünür. Eldeki eski/harici birikimi eklerken bu anahtarı kapatabilirsin.',
    keywords: ['gelir', 'birikim', 'kumbara', 'kalan', 'bakiye', 'düş', 'aylık'],
  },
  {
    id: 'faq_kumbara_overflow',
    category: 'cuzdan',
    question: 'Birikim hedefim tamamlanınca nereye gider, fazla para atarsam ne olur?',
    answer:
      'Hedef %100’e ulaştığında Cüzdan ekranını kalabalık tutmaması için otomatik olarak Profil › Ayarlar › Cüzdan › Birikim Hedefleri altına taşınır. Hedef tutarının üstüne çıktığında kumbara kapağından altın paralar ve banknot taşar. Atılan tutarın hedefe oranına göre madeni para veya kağıt para animasyonu oynar.',
    keywords: ['kumbara', 'taşıyor', 'tamamlanan', 'animasyon', 'kağıt para', 'hedef'],
  },
  {
    id: 'faq_recurring_nth_income',
    category: 'cuzdan',
    question: 'Taksitli ödeme, "her ayın 3. Pazartesisi" veya düzenli maaş/gelir nasıl eklenir?',
    answer:
      '+ › Düzenli İşlem modalında üstten "Düzenli Gider" veya "Düzenli Gelir" seçebilirsin. Tekrar Zamanı kısmında Ayın Günü, Haftalık veya Ayın Haftası (ör. 3. Pazartesi / son Cuma) seçilebilir; Süre / Taksit alanıyla kaç ay süreceğini belirleyebilirsin. Günü gelince tıpkı rutin gibi onayladığında gider veya gelir listesine işlenir.',
    keywords: ['taksit', 'düzenli gelir', 'maaş', 'kira', 'pazartesi', 'abonelik', 'ödeme'],
  },
  {
    id: 'faq_budget_and_past_expense',
    category: 'cuzdan',
    question: 'Bütçe limiti, geçmiş güne harcama ekleme ve pasta grafik nerede?',
    answer:
      'Cüzdan ekranının sağ üstündeki "Limit" butonuyla aylık toplam ve kategori bazlı limit koyabilirsin (%80’de yumuşak uyarı çıkar). Harcama Ekle penceresinin üstünden Bugün / Dün / 2 Gün Önce seçilebilir; pasta grafik ve tüm hareketler ise Profil › Ayarlar › Cüzdan › Cüzdan Özeti & Grafik altındadır.',
    keywords: ['limit', 'bütçe', 'pasta', 'grafik', 'dün', 'geçmiş', 'harcama', 'gelir geçmişi'],
  },
  {
    id: 'faq_categories_groups',
    category: 'cuzdan',
    question: 'Kendi harcama kategorimi veya üst ödeme grubumu ekleyebilir miyim?',
    answer:
      'Evet. Profil › Ayarlar › Cüzdan altından "Harcama Kategorileri" ve "Üst Ödeme Grupları" bölümlerinde Düzenle’ye basarak istediğin ikonla yeni kategori veya platform grubu (YouTube, Apple vb.) ekleyip düzenleyebilirsin.',
    keywords: ['kategori', 'ikon', 'grup', 'youtube', 'abonelik', 'özelleştir'],
  },
  {
    id: 'faq_calendar_modes_hide',
    category: 'takvim',
    question: 'Takvimde istemediğim alışkanlıkları veya harcama kategorilerini nasıl gizlerim?',
    answer:
      'Takvim ekranının sağ üstündeki filtre ikonundan veya Profil › Ayarlar › Takvim üzerinden istediğin alışkanlıkları, harcama kategorilerini, düzenli işlemleri, gelir/kumbara satırlarını ve mola rozetlerini gizleyebilirsin. Gizlediklerin sadece takvimde görünmez; skor ve bakiyen etkilenmez.',
    keywords: ['takvim', 'gizle', 'filtre', 'göster', 'sakla', 'temiz'],
  },
  {
    id: 'faq_calendar_switch',
    category: 'takvim',
    question: 'Takvimde Cüzdan ve Zincir görünümü arasında nasıl geçerim?',
    answer:
      'Takvim ekranının sağ altındaki yuvarlak mod butonuyla Cüzdan (ödemeler, harcamalar, gelirler, kumbara) ve Zincir (tamamlanan/planlı alışkanlıklar ve mola günleri) takvimleri arasında anında geçiş yapabilirsin. Önceki/sonraki ayın soluk günlerine dokununca o aya zıplar.',
    keywords: ['takvim', 'mod', 'geçiş', 'ay', 'gün'],
  },
  {
    id: 'faq_notifications',
    category: 'bildirim',
    question: 'Bildirim panelinden uygulamayı açmadan tik atabilir miyim? Sesleri ayırabilir miyim?',
    answer:
      'Evet! Profil › Günlük Hatırlatıcılar altından Rutinler ve Ödemeler için ayrı saatler ve ayrı bildirim sesleri (Kristal, Su Damlası, Zen Çanı, Modern Tık) seçebilirsin. Gelen bildirimde alttaki ☐/☑ butonlarına dokunduğunda bildirim sessizce yerinde güncellenir ve sen kaydırıp kapatana kadar ekranda kalır.',
    keywords: ['bildirim', 'ses', 'hatırlatıcı', 'kristal', 'panel', 'sessiz', 'test'],
  },
  {
    id: 'faq_backup_apk',
    category: 'bildirim',
    question: 'Verilerim nerede tutuluyor? Telefon değiştirirsem veya yeni APK kurarsam silinir mi?',
    answer:
      'Tüm verilerin %100 çevrimdışı olarak yalnızca kendi cihazında saklanır; internet veya sunucu gerekmez. Yeni APK sürümünü eskisini silmeden üstüne kurduğunda verilerin korunur. Telefon değiştirmeden önce Profil › Veri Yedekleme › Dışa Aktar ile tek .json yedeği alıp yeni cihazda Geri Yükle yapabilirsin.',
    keywords: ['yedek', 'json', 'offline', 'çevrimdışı', 'apk', 'güncelleme', 'silinir'],
  },
  {
    id: 'faq_reset_wipe',
    category: 'bildirim',
    question: 'Demo verilerini veya tüm verilerimi nasıl temizlerim?',
    answer:
      'Profil ekranının en altında iki seçenek bulunur: Kırmızı çerçeveli "Demo Verilerini Sil" örnek kayıtları temizler; kırmızı arka planlı "Bütün Verileri Temizle" ise yanlışlıkla basmayı önlemek için kullanıcı adını yazarak onay aldıktan sonra tüm verileri sıfırlar.',
    keywords: ['demo', 'sil', 'sıfırla', 'temizle', 'başlangıç'],
  },
];
