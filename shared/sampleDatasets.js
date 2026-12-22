/**
 * Clearly-labeled sample datasets for each of the 6 supported languages.
 * Used ONLY when the user explicitly selects "Load Sample Dataset" or passes demo=1.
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
      { title: 'Battery breakthrough cuts charging time in half for next-gen electric vehicles', snippet: 'Solid-state battery innovation delivers faster range recovery and lower manufacturing costs across major automakers.', source: 'CleanTech Wire', channel: 'news', publishedAt: hoursAgo(3) },
      { title: 'Drivers praise lower maintenance costs and smooth acceleration in new compact EVs', snippet: 'Consumer satisfaction survey shows strong growth in adoption thanks to affordable pricing and reliable software.', source: 'AutoLedger', channel: 'news', publishedAt: hoursAgo(6) },
      { title: 'Recall warning issued over charging port overheating defect in older models', snippet: 'Safety regulators launch investigation after multiple customer complaints and battery fire risks.', source: 'Metro Business', channel: 'news', publishedAt: hoursAgo(10) },
      { title: 'Highway charging outage leaves holiday travelers frustrated across three states', snippet: 'Network downtime caused long delays and outrage on social media over unreliable public infrastructure.', source: 'Mastodon (@gridwatch)', channel: 'social', publishedAt: hoursAgo(12) },
      { title: 'European EV registrations surge to record monthly share despite tariff tensions', snippet: 'Strong incentives and expanding charging stations accelerate green transition even as trade dispute lingers.', source: 'Global Markets Daily', channel: 'news', publishedAt: hoursAgo(18) },
      { title: 'Discussion: Are current battery warranties enough to win hesitant buyers?', snippet: 'Long-term resale value and replacement costs remain major concerns among first-time drivers considering the switch.', source: 'Hacker News', channel: 'forum', publishedAt: hoursAgo(22) },
      { title: 'Local utility launches smart off-peak charging bonus for residential drivers', snippet: 'Program delivers huge savings and stabilizes grid demand during peak evening hours.', source: 'EnergyPulse', channel: 'news', publishedAt: hoursAgo(28) },
      { title: 'Tariff hike triggers sharp price jump and slowdown in budget imports', snippet: 'Analysts warn protectionist penalties could hurt affordability and delay climate targets.', source: 'Policy Review', channel: 'news', publishedAt: hoursAgo(34) },
      { title: 'Automaker announces new factory expansion creating thousands of clean tech jobs', snippet: 'Investment partnership boosts domestic battery recycling and resilient supply chain growth.', source: 'Industry Dispatch', channel: 'news', publishedAt: hoursAgo(42) },
      { title: 'Software update finally fixes cold-weather range drop on popular SUV lineup', snippet: 'Owners celebrate improved efficiency and faster cabin heating after months of complaints.', source: 'Lemmy · electricvehicles', channel: 'forum', publishedAt: hoursAgo(48) },
      { title: 'Why fast charging infrastructure still lags behind suburban demand', snippet: 'Operators cite permitting delays, transformer shortages, and expensive installation fees.', source: 'Grid Forum', channel: 'forum', publishedAt: hoursAgo(58) },
      { title: 'Fleet operators report record fuel savings after first year of transition', snippet: 'Reliable uptime and green sustainability metrics outperform legacy diesel vans.', source: 'Transit Weekly', channel: 'news', publishedAt: hoursAgo(68) },
      { title: 'Insurance premiums climb steeply following costly sensor repair bills', snippet: 'Consumer groups criticize lack of affordable third-party parts and repair transparency.', source: 'Consumer Brief', channel: 'news', publishedAt: hoursAgo(80) },
      { title: 'Amazing road trip experience across 1,800 miles with zero range anxiety', snippet: 'New fast charging hubs were clean, reliable, and easy to use every single stop.', source: 'Mastodon (@evroad)', channel: 'social', publishedAt: hoursAgo(92) },
      { title: 'Startup collapses into bankruptcy amid fierce price war and debt pressure', snippet: 'Missed delivery milestones and weak demand forced sudden shutdown and layoffs.', source: 'Venture Desk', channel: 'news', publishedAt: hoursAgo(106) },
      { title: 'Regional transit authority approves landmark electric bus grant program', snippet: 'Cleaner city air and lower emissions win broad bipartisan support from residents.', source: 'Civic Herald', channel: 'news', publishedAt: hoursAgo(120) },
    ],
    id: [
      { title: 'Inovasi baterai baru bikin pengisian daya mobil listrik makin cepat dan hemat', snippet: 'Terobosan teknologi baterai meningkatkan efisiensi jarak tempuh dan harga makin terjangkau bagi masyarakat.', source: 'OtoNusantara', channel: 'news', publishedAt: hoursAgo(2) },
      { title: 'Keluhan antrean SPKLU saat liburan melonjak, warga nilai infrastruktur masih lambat', snippet: 'Banyak pengendara kecewa dengan gangguan aplikasi dan lokasi pengisian daya yang terbatas di jalur tol.', source: 'WargaDigital', channel: 'social', publishedAt: hoursAgo(5) },
      { title: 'Subsidi dan insentif dorong pertumbuhan penjualan kendaraan listrik nasional', snippet: 'Minat konsumen melonjak tajam berkat dukungan kebijakan ramah lingkungan dan promo akhir tahun.', source: 'EkonomiKita', channel: 'news', publishedAt: hoursAgo(11) },
      { title: 'Garansi baterai jadi persoalan, keluhan konsumen soal biaya perbaikan mahal', snippet: 'Pengguna mengeluh layanan purna jual lambat dan suku cadang masih langka di daerah.', source: 'Forum Otomotif', channel: 'forum', publishedAt: hoursAgo(17) },
      { title: 'Gokil! Pakai motor listrik ke kantor sebulan cuma habis biaya cas super murah', snippet: 'Mantap banget hematnya, tarikan responsif dan nyaman dipakai di kemacetan kota.', source: 'Mastodon (@id_ev)', channel: 'social', publishedAt: hoursAgo(24) },
      { title: 'Pembangunan pabrik baterai terpadu buka peluang kerja dan investasi besar', snippet: 'Kolaborasi industri nasional memperkuat rantai pasok dan ekspor berkelanjutan ke pasar global.', source: 'BisnisNegeri', channel: 'news', publishedAt: hoursAgo(32) },
      { title: 'Polemik aturan parkir dan biaya sewa baterai bikin calon pembeli ragu', snippet: 'Diskusi warganet menilai skema biaya terlalu ribet dan kurang transparan.', source: 'Lemmy · indonesia', channel: 'forum', publishedAt: hoursAgo(40) },
      { title: 'Bus listrik perkotaan dapat apresiasi penumpang karena bersih dan bebas polusi', snippet: 'Layanan aman dan nyaman mendorong kepuasan masyarakat naik signifikan tahun ini.', source: 'KotaHijau', channel: 'news', publishedAt: hoursAgo(52) },
      { title: 'Harga komponen baterai turun, produsen optimis pangsa pasar terus tumbuh', snippet: 'Efisiensi produksi membuka jalan bagi mobil listrik berkualitas dengan harga kompetitif.', source: 'PasarModa', channel: 'news', publishedAt: hoursAgo(64) },
      { title: 'Peringatan keamanan kabel charger palsu picu risiko korsleting dan kebakaran', snippet: 'Otoritas minta konsumen hindari produk abal-abal yang berbahaya bagi keselamatan.', source: 'LayananKonsumen', channel: 'news', publishedAt: hoursAgo(78) },
      { title: 'Perluasan jaringan SPKLU di rest area Trans Jawa resmi beroperasi lancar', snippet: 'Fasilitas fast charging membantu perjalanan jarak jauh semakin aman dan praktis.', source: 'TransInfo', channel: 'news', publishedAt: hoursAgo(92) },
      { title: 'Layanan aplikasi charging error parah di malam hari bikin pengemudi panik', snippet: 'Sistem pembayaran sempat tumbang dan layanan bantuan lambat merespons keluhan.', source: 'Mastodon (@toljawa)', channel: 'social', publishedAt: hoursAgo(110) },
    ],
    zh: [
      { title: '固态电池技术重大突破，充电速度与续航里程双双创下新高', snippet: '产业链创新推动电池成本下降，消费者对安全性和冬季续航信心显著提升。', source: '科技前沿', channel: 'news', publishedAt: hoursAgo(3) },
      { title: '价格战加剧引发盈利担忧，部分中小车企面临库存与亏损压力', snippet: '行业分析师警告低价竞争可能影响研发投入与售后服务质量。', source: '财经观察', channel: 'news', publishedAt: hoursAgo(7) },
      { title: '节假日高速充电桩排队问题遭用户投诉，补能体验仍待改善', snippet: '社交媒体不少车主抱怨部分场站设备故障、调度效率偏低。', source: 'Mastodon (@ev_zh)', channel: 'social', publishedAt: hoursAgo(14) },
      { title: '海外市场销量强劲增长，新能源汽车出口与本土建厂提速', snippet: '全球化布局与供应链优势助力品牌份额持续领先，赢得好评。', source: '产业周刊', channel: 'news', publishedAt: hoursAgo(22) },
      { title: '智能驾驶升级优化城市通勤体验，车主称赞系统稳定可靠', snippet: '新版软件更新显著降低误判风险，安全性能与便利度同步提升。', source: '汽车论坛', channel: 'forum', publishedAt: hoursAgo(32) },
      { title: '欧盟关税壁垒带来贸易摩擦，车企加速调整供应链策略', snippet: '市场担忧短期出口受阻，但长期合作与本地化生产带来新机遇。', source: '全球经济', channel: 'news', publishedAt: hoursAgo(45) },
      { title: '电池回收标准正式落地，助力行业绿色转型与可持续发展', snippet: '环保政策完善推动循环经济，锂电池资源利用率大幅提高。', source: '能源日报', channel: 'news', publishedAt: hoursAgo(58) },
      { title: '某车型因软件漏洞宣布召回，车主不满响应推迟与售后缓慢', snippet: '监管部门启动安全隐患调查，呼吁企业加强合规与隐私保护。', source: '消费维权', channel: 'forum', publishedAt: hoursAgo(76) },
      { title: '以旧换新补贴政策提振消费信心，全国交付量连续增长', snippet: '实惠价格叠加快充网络扩容，年轻消费者购车意愿明显回暖。', source: '市场快讯', channel: 'news', publishedAt: hoursAgo(94) },
      { title: '换电网络覆盖更多高速节点，长途自驾续航焦虑大幅缓解', snippet: '用户称赞三分钟换电非常高效便利，整体口碑持续向好。', source: 'Mastodon (@drivecn)', channel: 'social', publishedAt: hoursAgo(112) },
    ],
    es: [
      { title: 'Avance histórico en baterías reduce costos y acelera la carga rápida', snippet: 'La innovación tecnológica mejora la autonomía y ofrece precios más asequibles para los conductores.', source: 'MotorVerde', channel: 'news', publishedAt: hoursAgo(4) },
      { title: 'Quejas por fallos y escasez de cargadores públicos en carreteras interurbanas', snippet: 'Usuarios expresan frustración ante retrasos de mantenimiento y tarifas caras en estaciones.', source: 'Mastodon (@movilidad_es)', channel: 'social', publishedAt: hoursAgo(9) },
      { title: 'Fuerte crecimiento en matriculaciones gracias a incentivos y energía limpia', snippet: 'La demanda urbana alcanza récord mensual con amplio respaldo a la movilidad sostenible.', source: 'Diario Económico', channel: 'news', publishedAt: hoursAgo(18) },
      { title: 'Debate sobre aranceles y posible encarecimiento de modelos importados', snippet: 'Expertos advierten incertidumbre en la cadena de suministro y menor competencia.', source: 'Foro Motor', channel: 'forum', publishedAt: hoursAgo(29) },
      { title: 'Nueva planta de reciclaje de baterías genera empleo y fortalece la industria', snippet: 'Alianza estratégica impulsa la economía circular y reduce la contaminación ambiental.', source: 'Industria Hoy', channel: 'news', publishedAt: hoursAgo(44) },
      { title: 'Retirada preventiva por defecto en sensores genera críticas a la marca', snippet: 'Organismos reguladores abren investigación tras varios incidentes de seguridad.', source: 'Alerta Consumo', channel: 'news', publishedAt: hoursAgo(62) },
      { title: 'Actualización de software mejora la eficiencia y corrige errores en frío', snippet: 'Propietarios celebran mayor ahorro energético y una conducción más estable.', source: 'Lemmy · motor', channel: 'forum', publishedAt: hoursAgo(84) },
      { title: 'Flotas de reparto logran ahorro notable y menos emisiones contaminantes', snippet: 'Empresas destacan excelente fiabilidad mecánica y menor costo operativo.', source: 'Logística Sur', channel: 'news', publishedAt: hoursAgo(102) },
    ],
    ar: [
      { title: 'ابتكار جديد في الذكاء الاصطناعي يعزز كفاءة الخدمات الطبية والتعليمية', snippet: 'دراسة حديثة تؤكد تحسن سرعة التشخيص ونمو الاستثمار في التقنيات المبتكرة.', source: 'تقنية اليوم', channel: 'news', publishedAt: hoursAgo(3) },
      { title: 'مخاوف متزايدة من التضليل والمحتوى الزائف وانتهاك خصوصية البيانات', snippet: 'خبراء يحذرون من مخاطر أمنية ويدعون إلى قوانين واضحة للشفافية.', source: 'مرصد الإعلام', channel: 'news', publishedAt: hoursAgo(8) },
      { title: 'شراكة إقليمية لدعم الشركات الناشئة وتطوير مراكز البيانات الخضراء', snippet: 'المبادرة توفر فرص عمل نوعية وتدعم النمو الاقتصادي المستدام.', source: 'الاقتصاد الرقمي', channel: 'news', publishedAt: hoursAgo(16) },
      { title: 'انتقادات بسبب تسريح موظفين وتباطؤ بعض المشاريع بعد ارتفاع التكاليف', snippet: 'نقاشات مجتمعية حول تحديات سوق العمل وأهمية إعادة تأهيل المهارات.', source: 'Mastodon (@tech_ar)', channel: 'social', publishedAt: hoursAgo(27) },
      { title: 'نمو قياسي في تبني أدوات الأتمتة داخل المؤسسات المالية والمصارف', snippet: 'التقارير تشير إلى أرباح قوية وتحسن ملحوظ في رضا العملاء والأمان.', source: 'أخبار الأعمال', channel: 'news', publishedAt: hoursAgo(42) },
      { title: 'تحقيق رسمي حول خلل أمني وتسريب محدود في أحد تطبيقات المحادثة', snippet: 'مستخدمون يعبرون عن استياء ويطالبون بحماية أقوى وتحديثات سريعة.', source: 'منتدى الأمن', channel: 'forum', publishedAt: hoursAgo(60) },
      { title: 'إطلاق نموذج لغوي عربي مفتوح يحقق نجاحا وإشادة واسعة من المطورين', snippet: 'الأداة تدعم اللهجات المحلية بدقة ممتازة وتفتح آفاق التعاون البحثي.', source: 'مجتمع المطورين', channel: 'forum', publishedAt: hoursAgo(82) },
      { title: 'تفاؤل في الأسواق مع استقرار التمويل وتسارع مشاريع التحول الرقمي', snippet: 'مؤشرات إيجابية تعكس ثقة المستثمرين في مستقبل التقنية بالمنطقة.', source: 'أسواق الشرق', channel: 'news', publishedAt: hoursAgo(105) },
    ],
    hi: [
      { title: 'नई बैटरी तकनीक से इलेक्ट्रिक वाहनों की रेंज और सुरक्षा में शानदार सुधार', snippet: 'नवाचार के कारण चार्जिंग समय कम हुआ और ग्राहकों का भरोसा तेजी से बढ़ा है।', source: 'टेक भारत', channel: 'news', publishedAt: hoursAgo(4) },
      { title: 'चार्जिंग स्टेशन की कमी और देरी से यात्रियों में नाराजगी और शिकायतें', snippet: 'हाईवे पर खराब मशीनों और लंबी कतार के कारण लोगों ने परेशानी जताई।', source: 'Mastodon (@ev_in)', channel: 'social', publishedAt: hoursAgo(10) },
      { title: 'सरकारी सब्सिडी और सस्ते मॉडल से बिक्री में रिकॉर्ड उछाल', snippet: 'हरित परिवहन को मजबूत समर्थन और स्वच्छ हवा की दिशा में बड़ा कदम।', source: 'आर्थिक समाचार', channel: 'news', publishedAt: hoursAgo(19) },
      { title: 'बैटरी सुरक्षा खामी और मरम्मत की महंगाई पर उपभोक्ता मंच की चिंता', snippet: 'जांच के बाद कंपनियों से बेहतर गुणवत्ता और पारदर्शी वारंटी की मांग।', source: 'उपभोक्ता आवाज', channel: 'forum', publishedAt: hoursAgo(33) },
      { title: 'नए विनिर्माण संयंत्र से हजारों रोजगार और निवेश के अवसर खुले', snippet: 'स्थानीय सप्लाई चेन मजबूत होने से निर्यात में भी वृद्धि की उम्मीद।', source: 'उद्योग टाइम्स', channel: 'news', publishedAt: hoursAgo(48) },
      { title: 'इलेक्ट्रिक बस सेवा के विस्तार की यात्रियों ने की जमकर सराहना', snippet: 'प्रदूषण में गिरावट और किफायती सफर से शहरों को मिली बड़ी राहत।', source: 'नगर एक्सप्रेस', channel: 'news', publishedAt: hoursAgo(70) },
      { title: 'बैटरी रीसाइक्लिंग नीति को मंजूरी, टिकाऊ विकास को मिलेगा बढ़ावा', snippet: 'पर्यावरण विशेषज्ञों ने इस सकारात्मक पहल का स्वागत किया।', source: 'हरित इंडिया', channel: 'news', publishedAt: hoursAgo(92) },
      { title: 'स्पेयर पार्ट्स की कमी से सर्विसिंग में देरी, खरीदारों में निराशा', snippet: 'फोरम पर चर्चा कि सेवा नेटवर्क को जल्दी विस्तार की जरूरत है।', source: 'ऑटो मंच', channel: 'forum', publishedAt: hoursAgo(112) },
    ],
  };

  const base = datasets[lang] || datasets.en;
  const activeQuery = query?.trim() || SAMPLE_QUERIES[lang] || SAMPLE_QUERIES.en;

  return {
    query: activeQuery,
    mentions: base.map((item, i) => ({
      ...item,
      id: `sample-${lang}-${i + 1}`,
      url: `https://example.com/pulsescope-sample/${lang}/${i + 1}`,
      lang,
    })),
    sourceStatus: [
      { id: 'sample-news', name: 'Sample News Corpus', channel: 'news', status: 'ok', count: base.filter((x) => x.channel === 'news').length },
      { id: 'sample-social', name: 'Sample Social Stream', channel: 'social', status: 'ok', count: base.filter((x) => x.channel === 'social').length },
      { id: 'sample-forum', name: 'Sample Forum Threads', channel: 'forum', status: 'ok', count: base.filter((x) => x.channel === 'forum').length },
    ],
  };
}
