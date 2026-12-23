/**
 * Clearly-labeled sample datasets for each of the 6 supported languages.
 * Every language includes realistic mentions across all 7 platforms:
 * YouTube, Instagram, Threads, X, Reddit, TikTok, and News Portals.
 * Used ONLY when the user explicitly clicks Sample or passes demo=1.
 */

function hoursAgo(h) {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

export const SAMPLE_QUERIES = {
  en: 'Electric Vehicles',
  id: 'Kendaraan Listrik',
  zh: '新能源汽车',
  es: 'Autos Eléctricos',
  ar: 'الذكاء الاصطناعي',
  hi: 'इलेक्ट्रिक वाहन',
};

export function getSampleDataset(lang = 'en', query = '') {
  const datasets = {
    en: [
      { title: 'Battery breakthrough cuts charging time in half for next-gen EVs', snippet: 'Solid-state battery innovation delivers faster range recovery and lower costs across major automakers.', source: 'YouTube', platform: 'youtube', channel: 'social', publishedAt: hoursAgo(2) },
      { title: 'Highway charging outage leaves holiday travelers frustrated across three states', snippet: 'Drivers share downtime delays and outrage over unreliable public fast chargers.', source: 'X · CivicPulse', platform: 'x', channel: 'social', publishedAt: hoursAgo(4) },
      { title: 'First-year ownership review: lower maintenance costs and smooth acceleration', snippet: 'Real buyers celebrate affordable electricity bills and reliable winter software updates.', source: 'Reddit · r/electricvehicles', platform: 'reddit', channel: 'social', publishedAt: hoursAgo(7) },
      { title: 'Quick range test comparing compact electric SUVs in freezing rain', snippet: 'Battery efficiency surprised viewers with strong highway stability and fast cabin heat.', source: 'TikTok · AutoClips', platform: 'tiktok', channel: 'social', publishedAt: hoursAgo(9) },
      { title: 'Inside the newest solar-powered charging plaza opening downtown', snippet: 'Clean architecture, coffee lounge, and affordable off-peak rates win broad community praise.', source: 'Instagram · UrbanMobility', platform: 'instagram', channel: 'social', publishedAt: hoursAgo(12) },
      { title: 'Bluesky thread: home charging tariffs finally dropping across suburbs', snippet: 'Owners celebrate cheaper overnight off-peak electricity plans.', source: 'Bluesky (@gridwatch.bsky.social)', platform: 'open_social', channel: 'social', publishedAt: hoursAgo(14) },
      { title: 'Are battery warranties enough to convince hesitant first-time buyers?', snippet: 'Resale value and replacement expenses spark balanced debate among commuters.', source: 'Threads · EVTalk', platform: 'threads', channel: 'social', publishedAt: hoursAgo(16) },
      { title: 'Recall warning issued over overheating charging port defect in older models', snippet: 'Safety regulators launch investigation following customer complaints and fire risks.', source: 'Metro Business', platform: 'news', channel: 'news', publishedAt: hoursAgo(20) },
      { title: 'European registrations surge to record monthly share despite tariff tensions', snippet: 'Strong incentives accelerate green transition even as trade dispute lingers.', source: 'Global Markets Daily', platform: 'news', channel: 'news', publishedAt: hoursAgo(26) },
      { title: 'Long road trip video vlog: 1,800 miles with zero range anxiety', snippet: 'Every hub along the corridor was clean, fast, and easy to use.', source: 'YouTube', platform: 'youtube', channel: 'social', publishedAt: hoursAgo(32) },
      { title: 'Tariff hike triggers sharp price jump and slowdown in budget imports', snippet: 'Analysts warn penalties could hurt affordability and delay climate targets.', source: 'X · TradeWire', platform: 'x', channel: 'social', publishedAt: hoursAgo(40) },
      { title: 'Insurance premiums climb steeply after costly sensor repair bills', snippet: 'Owners criticize shortage of affordable third-party parts and repair delays.', source: 'Reddit · r/cars', platform: 'reddit', channel: 'social', publishedAt: hoursAgo(48) },
      { title: 'Dealership markup scandal frustrates buyers chasing affordable models', snippet: 'Viewers warn against hidden fees and confusing financing terms.', source: 'TikTok · CarFacts', platform: 'tiktok', channel: 'social', publishedAt: hoursAgo(58) },
      { title: 'Automaker expands domestic battery recycling factory creating 2,000 jobs', snippet: 'Investment partnership strengthens resilient clean supply chain growth.', source: 'Industry Dispatch', platform: 'news', channel: 'news', publishedAt: hoursAgo(68) },
      { title: 'Visual guide: home Level-2 charger setup cuts monthly fuel spending', snippet: 'Smart overnight scheduling delivers massive savings for suburban families.', source: 'Instagram · HomeEnergy', platform: 'instagram', channel: 'social', publishedAt: hoursAgo(82) },
      { title: 'Software update fixes cold-weather range drop on flagship crossover', snippet: 'Drivers celebrate improved efficiency and accurate trip routing estimates.', source: 'Threads · DriveClean', platform: 'threads', channel: 'social', publishedAt: hoursAgo(96) },
      { title: 'Startup collapses into bankruptcy amid fierce price war and debt pressure', snippet: 'Missed delivery milestones and weak demand forced sudden shutdown and layoffs.', source: 'Venture Desk', platform: 'news', channel: 'news', publishedAt: hoursAgo(114) },
    ],
    id: [
      { title: 'Uji jarak tempuh baterai baru: pengisian makin cepat, biaya super hemat', snippet: 'Terobosan teknologi baterai meningkatkan efisiensi dan harga kian terjangkau.', source: 'YouTube', platform: 'youtube', channel: 'social', publishedAt: hoursAgo(2) },
      { title: 'Keluhan antrean SPKLU saat liburan melonjak, aplikasi sempat gangguan parah', snippet: 'Pengendara kecewa dengan lokasi pengisian terbatas di rest area jalur tol.', source: 'X · InfoLalin', platform: 'x', channel: 'social', publishedAt: hoursAgo(5) },
      { title: 'Gokil! Pakai motor listrik ke kantor sebulan biaya cas super murah', snippet: 'Mantap banget hematnya, tarikan responsif dan nyaman untuk kemacetan kota.', source: 'TikTok · OtoHarian', platform: 'tiktok', channel: 'social', publishedAt: hoursAgo(8) },
      { title: 'Stasiun pengisian daya tenaga surya baru resmi hadir di pusat kota', snippet: 'Fasilitas bersih, aman, dan ramah lingkungan mendapat apresiasi masyarakat.', source: 'Instagram · KotaHijau', platform: 'instagram', channel: 'social', publishedAt: hoursAgo(12) },
      { title: 'Polemik skema sewa baterai bikin calon pembeli masih ragu dan bingung', snippet: 'Diskusi menilai syarat garansi kurang transparan dan terasa ribet.', source: 'Threads · ForumOto', platform: 'threads', channel: 'social', publishedAt: hoursAgo(17) },
      { title: 'Perbandingan biaya servis mobil listrik vs bensin setelah satu tahun', snippet: 'Pemilik berbagi pengalaman positif perawatan ringan namun suku cadang masih langka.', source: 'Reddit · r/indonesia', platform: 'reddit', channel: 'social', publishedAt: hoursAgo(22) },
      { title: 'Subsidi dan insentif dorong pertumbuhan penjualan kendaraan listrik nasional', snippet: 'Minat konsumen melonjak berkat dukungan kebijakan dan promo akhir tahun.', source: 'EkonomiKita', platform: 'news', channel: 'news', publishedAt: hoursAgo(30) },
      { title: 'Peringatan bahaya kabel charger palsu picu risiko korsleting dan kebakaran', snippet: 'Otoritas minta konsumen hindari produk abal-abal demi keselamatan.', source: 'LayananKonsumen', platform: 'news', channel: 'news', publishedAt: hoursAgo(42) },
      { title: 'Pabrik baterai terpadu buka peluang kerja dan investasi ekspor besar', snippet: 'Kolaborasi industri memperkuat rantai pasok berkelanjutan ke pasar global.', source: 'BisnisNegeri', platform: 'news', channel: 'news', publishedAt: hoursAgo(58) },
      { title: 'Bus listrik perkotaan dapat pujian penumpang karena nyaman tanpa polusi', snippet: 'Kepuasan masyarakat naik signifikan seiring perluasan rute baru.', source: 'Instagram · TransKota', platform: 'instagram', channel: 'social', publishedAt: hoursAgo(74) },
      { title: 'Garansi baterai jadi persoalan utama akibat biaya perbaikan mahal', snippet: 'Keluhan purna jual lambat di beberapa daerah kembali jadi sorotan.', source: 'X · KonsumenID', platform: 'x', channel: 'social', publishedAt: hoursAgo(92) },
      { title: 'Jaringan fast charging Trans Jawa diperluas jelang arus mudik', snippet: 'Perjalanan jarak jauh makin aman dan praktis tanpa khawatir kehabisan daya.', source: 'YouTube', platform: 'youtube', channel: 'social', publishedAt: hoursAgo(110) },
    ],
    zh: [
      { title: '固态电池实测突破：充电时间大幅缩短，冬季续航显著提升', snippet: '产业链创新推动电池成本下降，消费者安全性信心增强。', source: 'YouTube', platform: 'youtube', channel: 'social', publishedAt: hoursAgo(3) },
      { title: '节假日高速充电桩排队遭吐槽，部分场站设备故障影响出行', snippet: '车主抱怨调度效率低、维护响应偏慢。', source: 'X · DriveCN', platform: 'x', channel: 'social', publishedAt: hoursAgo(6) },
      { title: '价格战加剧引发盈利担忧，中小车企面临库存与亏损压力', snippet: '分析师警告过度低价竞争可能影响研发投入与售后体验。', source: '财经观察', platform: 'news', channel: 'news', publishedAt: hoursAgo(11) },
      { title: '海外交付量强劲增长，绿色转型与本土建厂提速获好评', snippet: '全球供应链优势助力市场份额持续领先。', source: 'Instagram · AutoAsia', platform: 'instagram', channel: 'social', publishedAt: hoursAgo(18) },
      { title: '城市智能驾驶更新后通勤更顺畅，车主称赞系统稳定可靠', snippet: '软件升级明显改善安全性与驾驶便利度。', source: 'Threads · TechTalk', platform: 'threads', channel: 'social', publishedAt: hoursAgo(26) },
      { title: '长途自驾换电体验短视频：三分钟补能缓解续航焦虑', snippet: '网络覆盖更广，年轻消费者购买意愿回暖。', source: 'TikTok · EVLife', platform: 'tiktok', channel: 'social', publishedAt: hoursAgo(38) },
      { title: '欧盟关税壁垒带来贸易摩擦，社区热议供应链本地化趋势', snippet: '短期出口承压，但合作创新仍带来新机遇。', source: 'Reddit · r/chinacars', platform: 'reddit', channel: 'social', publishedAt: hoursAgo(52) },
      { title: '电池回收标准正式落地，助力循环经济与可持续发展', snippet: '环保政策完善推动锂资源利用率大幅提高。', source: '能源日报', platform: 'news', channel: 'news', publishedAt: hoursAgo(72) },
      { title: '某车型因软件漏洞召回，车主不满响应推迟与售后缓慢', snippet: '监管部门介入安全隐患调查，呼吁强化合规。', source: '市场快讯', platform: 'news', channel: 'news', publishedAt: hoursAgo(96) },
    ],
    es: [
      { title: 'Avance histórico en baterías reduce costos y acelera la carga rápida', snippet: 'La innovación mejora la autonomía y ofrece precios más asequibles.', source: 'YouTube', platform: 'youtube', channel: 'social', publishedAt: hoursAgo(3) },
      { title: 'Quejas por fallos y escasez de cargadores rápidos en autopistas', snippet: 'Usuarios reportan retrasos de mantenimiento y tarifas elevadas.', source: 'X · MovilidadHoy', platform: 'x', channel: 'social', publishedAt: hoursAgo(7) },
      { title: 'Prueba real en ciudad: ahorro notable y conducción suave sin emisiones', snippet: 'La comunidad celebra bajos costos de mantenimiento y fiabilidad.', source: 'TikTok · MotorES', platform: 'tiktok', channel: 'social', publishedAt: hoursAgo(12) },
      { title: 'Nueva estación solar de carga recibe gran respaldo de los vecinos', snippet: 'Espacio limpio y energía sostenible fortalecen la adopción urbana.', source: 'Instagram · EcoRuta', platform: 'instagram', channel: 'social', publishedAt: hoursAgo(20) },
      { title: 'Debate abierto sobre aranceles y posible alza en modelos importados', snippet: 'Expertos señalan incertidumbre en la cadena de suministro.', source: 'Threads · AutoForo', platform: 'threads', channel: 'social', publishedAt: hoursAgo(30) },
      { title: 'Experiencia anual: ¿compensa la garantía de batería actual?', snippet: 'Conductores comparan valor de reventa y cobertura de servicio.', source: 'Reddit · r/coches', platform: 'reddit', channel: 'social', publishedAt: hoursAgo(44) },
      { title: 'Fuerte crecimiento en matriculaciones gracias a incentivos verdes', snippet: 'La demanda alcanza récord mensual en las principales capitales.', source: 'Diario Económico', platform: 'news', channel: 'news', publishedAt: hoursAgo(64) },
      { title: 'Retirada preventiva por defecto en sensores genera críticas a la marca', snippet: 'Reguladores abren investigación tras varios incidentes de seguridad.', source: 'Alerta Consumo', platform: 'news', channel: 'news', publishedAt: hoursAgo(92) },
    ],
    ar: [
      { title: 'ابتكار جديد في الذكاء الاصطناعي يعزز كفاءة التشخيص الطبي والتعليم', snippet: 'دراسة حديثة تؤكد تحسن السرعة ونمو الاستثمار في التقنيات المبتكرة.', source: 'YouTube', platform: 'youtube', channel: 'social', publishedAt: hoursAgo(3) },
      { title: 'مخاوف متزايدة من التضليل والمحتوى الزائف وانتهاك خصوصية البيانات', snippet: 'نقاش واسع يدعو إلى قوانين واضحة للشفافية والأمان الرقمي.', source: 'X · TechWatchAR', platform: 'x', channel: 'social', publishedAt: hoursAgo(6) },
      { title: 'شراكة إقليمية لدعم الشركات الناشئة وتطوير مراكز البيانات الخضراء', snippet: 'المبادرة توفر فرص عمل نوعية وتدعم النمو المستدام.', source: 'الاقتصاد الرقمي', platform: 'news', channel: 'news', publishedAt: hoursAgo(12) },
      { title: 'انتقادات بسبب تسريح موظفين وتباطؤ مشاريع بعد ارتفاع التكاليف', snippet: 'تحديات سوق العمل تتصدر اهتمام المتابعين والشباب.', source: 'Threads · ArabTech', platform: 'threads', channel: 'social', publishedAt: hoursAgo(22) },
      { title: 'مراجعة سريعة لأفضل أدوات الأتمتة التي توفر الوقت للشركات الصغيرة', snippet: 'إشادة واسعة بسهولة الاستخدام وزيادة الإنتاجية.', source: 'TikTok · TechTipsAR', platform: 'tiktok', channel: 'social', publishedAt: hoursAgo(34) },
      { title: 'تحقيق حول خلل أمني وتسريب محدود في أحد تطبيقات المحادثة', snippet: 'مستخدمون يعبرون عن استياء ويطالبون بحماية أقوى وتحديثات سريعة.', source: 'Reddit · r/technology', platform: 'reddit', channel: 'social', publishedAt: hoursAgo(48) },
      { title: 'إطلاق نموذج لغوي عربي مفتوح يحقق نجاحا وإشادة واسعة من المطورين', snippet: 'الأداة تدعم اللهجات المحلية بدقة ممتازة وتعزز التعاون البحثي.', source: 'Instagram · DevMENA', platform: 'instagram', channel: 'social', publishedAt: hoursAgo(70) },
      { title: 'تفاؤل في الأسواق مع استقرار التمويل وتسارع التحول الرقمي', snippet: 'مؤشرات إيجابية تعكس ثقة المستثمرين في مستقبل القطاع.', source: 'أسواق الشرق', platform: 'news', channel: 'news', publishedAt: hoursAgo(96) },
    ],
    hi: [
      { title: 'नई बैटरी तकनीक से रेंज और सुरक्षा में शानदार सुधार, चार्जिंग समय आधा', snippet: 'नवाचार से ग्राहकों का भरोसा तेजी से बढ़ा है।', source: 'YouTube', platform: 'youtube', channel: 'social', publishedAt: hoursAgo(3) },
      { title: 'हाईवे चार्जिंग स्टेशन की कमी और देरी से यात्रियों में नाराजगी और शिकायतें', snippet: 'खराब मशीनों और लंबी कतार से लोगों को परेशानी हुई।', source: 'X · RoadAlertIN', platform: 'x', channel: 'social', publishedAt: hoursAgo(7) },
      { title: 'एक साल बाद ओनरशिप रिव्यू: बेहद कम खर्च और शानदार ड्राइविंग अनुभव', snippet: 'सस्ते चार्जिंग शुल्क और स्वच्छ सफर से लोग संतुष्ट हैं।', source: 'TikTok · AutoIN', platform: 'tiktok', channel: 'social', publishedAt: hoursAgo(13) },
      { title: 'सौर ऊर्जा आधारित नए चार्जिंग हब को शहरवासियों की भरपूर सराहना', snippet: 'प्रदूषण में गिरावट और सुरक्षित सुविधा से बड़ी राहत मिली।', source: 'Instagram · GreenIndia', platform: 'instagram', channel: 'social', publishedAt: hoursAgo(22) },
      { title: 'वारंटी और मरम्मत की महंगाई पर उपभोक्ताओं की गंभीर चिंता', snippet: 'स्पेयर पार्ट्स की कमी और देरी पर फोरम में चर्चा तेज।', source: 'Reddit · r/CarsIndia', platform: 'reddit', channel: 'social', publishedAt: hoursAgo(36) },
      { title: 'क्या सरकारी सब्सिडी से इस साल बिक्री में रिकॉर्ड उछाल बना रहेगा?', snippet: 'बजट मॉडल आने से मांग और मजबूत होने की उम्मीद।', source: 'Threads · EVIndia', platform: 'threads', channel: 'social', publishedAt: hoursAgo(50) },
      { title: 'नए बैटरी संयंत्र से हजारों रोजगार और निवेश के अवसर खुले', snippet: 'स्थानीय सप्लाई चेन मजबूत होने से निर्यात में वृद्धि की उम्मीद।', source: 'उद्योग टाइम्स', platform: 'news', channel: 'news', publishedAt: hoursAgo(72) },
      { title: 'बैटरी रीसाइक्लिंग नीति को मंजूरी, टिकाऊ विकास को मिलेगा बढ़ावा', snippet: 'पर्यावरण विशेषज्ञों ने सकारात्मक पहल का स्वागत किया।', source: 'हरित इंडिया', platform: 'news', channel: 'news', publishedAt: hoursAgo(98) },
    ],
  };

  const base = datasets[lang] || datasets.en;
  const activeQuery = query?.trim() || SAMPLE_QUERIES[lang] || SAMPLE_QUERIES.en;

  const platformNames = {
    youtube: 'YouTube',
    instagram: 'Instagram',
    threads: 'Threads',
    x: 'X',
    reddit: 'Reddit',
    tiktok: 'TikTok',
    open_social: 'Social Web',
    news: 'News',
  };

  const mentions = base.map((item, i) => ({
    ...item,
    id: `sample-${lang}-${i + 1}`,
    url: `https://example.com/pulsescope-sample/${lang}/${item.platform}/${i + 1}`,
    lang,
  }));

  const sourceStatus = Object.keys(platformNames).map((p) => {
    const count = mentions.filter((m) => m.platform === p).length;
    return {
      id: p,
      name: platformNames[p],
      platform: p,
      channel: p === 'news' ? 'news' : 'social',
      status: count > 0 ? 'ok' : 'empty',
      count,
    };
  });

  return { query: activeQuery, mentions, sourceStatus };
}
