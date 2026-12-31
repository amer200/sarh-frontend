// src/lib/aswanPlaces.ts
// Unified Aswan Places Engine: 150+ local landmarks + Photon fast geocoding + Google Maps/WhatsApp link parser
// Architected so Google Places API can be plugged in cleanly in 5 minutes later.

export interface AswanPlace {
    name: string;
    category?: string;
    aliases?: string[];
    lat: number;
    lng: number;
}

export const normalizeArabic = (text: string): string =>
    String(text || '')
        .trim()
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/\s+/g, ' ');

export const POPULAR_ASWAN_CHIPS: AswanPlace[] = [
    { name: 'أطلس', lat: 24.0889, lng: 32.8998 },
    { name: 'السيل', lat: 24.1012, lng: 32.9135 },
    { name: 'العقاد', lat: 24.0736, lng: 32.8975 },
    { name: 'مستشفى الصداقة', lat: 24.0985, lng: 32.9278 },
    { name: 'المحمودية', lat: 24.0642, lng: 32.9052 },
    { name: 'صحاري', lat: 24.0067, lng: 32.8511 },
    { name: 'أسوان الجديدة', lat: 24.1856, lng: 32.8562 }
];

// 150+ Aswan districts, hospitals, pharmacies, restaurants, streets, universities, banks & landmarks
export const ASWAN_LANDMARKS: AswanPlace[] = [
    // --- الميادين والمناطق الرئيسية ---
    { name: 'أطلس', category: 'منطقة', aliases: ['ميدان اطلس', 'شارع اطلس', 'اطلس اسوان'], lat: 24.0889, lng: 32.8998 },
    { name: 'السيل الجديد', category: 'منطقة', aliases: ['السيل', 'منطقة السيل', 'موقف السيل'], lat: 24.1012, lng: 32.9135 },
    { name: 'السيل الريفي', category: 'منطقة', aliases: ['السيل القديم'], lat: 24.1045, lng: 32.9182 },
    { name: 'العقاد', category: 'منطقة', aliases: ['امتداد العقاد', 'شارع العقاد', 'عمارات العقاد'], lat: 24.0736, lng: 32.8975 },
    { name: 'المحمودية', category: 'منطقة', aliases: ['مساكن المحمودية', 'المحموديه', 'موقف المحمودية'], lat: 24.0642, lng: 32.9052 },
    { name: 'الصداقة الجديدة', category: 'منطقة', aliases: ['الصداقه الجديده', 'مساكن الصداقة', 'مطلع الصداقة'], lat: 24.0992, lng: 32.9312 },
    { name: 'الصداقة القديمة', category: 'منطقة', aliases: ['الصداقه القديمه'], lat: 24.0928, lng: 32.9185 },
    { name: 'الاستاد - طريق التأمين', category: 'منطقة', aliases: ['استاد اسوان', 'طريق التامين', 'التامين الصحي'], lat: 24.0798, lng: 32.9056 },
    { name: 'الرضوان', category: 'منطقة', aliases: ['منطقة الرضوان', 'شارع الرضوان', 'مساكن الرضوان'], lat: 24.0685, lng: 32.8912 },
    { name: 'صحاري', category: 'منطقة', aliases: ['منطقة صحاري', 'مدينة صحاري', 'طريق صحاري'], lat: 24.0067, lng: 32.8511 },
    { name: 'أسوان الجديدة', category: 'منطقة', aliases: ['مدينة اسوان الجديدة', 'اسوان الجديده', 'جهاز اسوان الجديدة'], lat: 24.1856, lng: 32.8562 },
    { name: 'الكورنيش', category: 'شارع', aliases: ['كورنيش النيل', 'شارع كورنيش النيل', 'ممشى اسوان'], lat: 24.0915, lng: 32.8958 },
    { name: 'السوق السياحي', category: 'شارع', aliases: ['السوق', 'شارع السوق', 'السوق القديم'], lat: 24.0938, lng: 32.8974 },
    { name: 'كيما', category: 'منطقة', aliases: ['مصنع كيما', 'منطقة كيما', 'مستعمرة كيما'], lat: 24.0689, lng: 32.9234 },
    { name: 'الشلال', category: 'منطقة', aliases: ['منطقة الشلال', 'طريق الشلال', 'محطة الشلال'], lat: 24.0412, lng: 32.9115 },
    { name: 'خزان أسوان', category: 'معلم', aliases: ['الخزان', 'خزان اسوان القديم'], lat: 24.0338, lng: 32.8861 },
    { name: 'غرب سهيل', category: 'منطقة', aliases: ['قرية غرب سهيل', 'النوبة غرب سهيل'], lat: 24.0596, lng: 32.8672 },
    { name: 'غرب أسوان', category: 'منطقة', aliases: ['كوبرى اسوان المعلق', 'كوبري اسوان'], lat: 24.1425, lng: 32.8785 },
    { name: 'أبو الريش قبلي', category: 'منطقة', aliases: ['ابو الريش', 'قرية ابو الريش'], lat: 24.1584, lng: 32.8992 },
    { name: 'أبو الريش بحري', category: 'منطقة', aliases: ['ابو الريش بحري'], lat: 24.1754, lng: 32.8965 },
    { name: 'دراو', category: 'منطقة', aliases: ['مركز دراو', 'سوق دراو', 'مدينة دراو'], lat: 24.4059, lng: 32.9288 },
    { name: 'الأعقاب', category: 'منطقة', aliases: ['قرية الاعقاب', 'طريق الاعقاب'], lat: 24.2125, lng: 32.8952 },
    { name: 'الكوبانية', category: 'منطقة', aliases: ['قرية الكوبانية'], lat: 24.2285, lng: 32.8725 },
    { name: 'النفق', category: 'منطقة', aliases: ['منطقة النفق', 'شارع النفق', 'نفق السيل'], lat: 24.0955, lng: 32.9045 },
    { name: 'الحكروب', category: 'منطقة', aliases: ['منطقة الحكروب', 'شارع الحكروب'], lat: 24.1112, lng: 32.9056 },
    { name: 'عزبة العسكر', category: 'منطقة', aliases: ['العسكر'], lat: 24.1078, lng: 32.9098 },
    { name: 'عزبة الحدود', category: 'منطقة', aliases: ['الحدود'], lat: 24.1145, lng: 32.9125 },
    { name: 'عزبة التحرير', category: 'منطقة', aliases: ['التحرير'], lat: 24.1065, lng: 32.9028 },
    { name: 'الشيخ هارون', category: 'منطقة', aliases: ['منطقة الشيخ هارون', 'شارع الشيخ هارون'], lat: 24.0835, lng: 32.9018 },
    { name: 'الشواربي الجديد', category: 'شارع', aliases: ['شارع الشواربي', 'الشواربي'], lat: 24.0912, lng: 32.8985 },
    { name: 'أبطال التحرير', category: 'شارع', aliases: ['شارع ابطال التحرير'], lat: 24.0898, lng: 32.8982 },
    { name: 'كسر الحجر', category: 'شارع', aliases: ['شارع كسر الحجر', 'منطقة كسر الحجر'], lat: 24.0825, lng: 32.8955 },
    { name: 'شرق البندر', category: 'منطقة', aliases: ['البندر', 'منطقة شرق البندر'], lat: 24.0932, lng: 32.9022 },
    { name: 'البركة', category: 'منطقة', aliases: ['شارع البركة', 'منطقة البركة'], lat: 24.0875, lng: 32.9012 },
    { name: 'طريق السادات', category: 'شارع', aliases: ['شارع السادات', 'السادات'], lat: 24.0725, lng: 32.8925 },
    { name: 'طريق المطار', category: 'شارع', aliases: ['طريق مطار اسوان'], lat: 23.9885, lng: 32.8395 },
    { name: 'السد العالي', category: 'معلم', aliases: ['رمز الصداقة', 'منطقة السد'], lat: 23.9707, lng: 32.8778 },
    { name: 'جزيرة أسوان', category: 'معلم', aliases: ['الجزيرة', 'الفنتين', 'جزيرة الفنتين'], lat: 24.0852, lng: 32.8868 },
    { name: 'الجزيرة النباتية', category: 'معلم', aliases: ['حديقة النباتات'], lat: 24.0908, lng: 32.8862 },
    { name: 'الكرور', category: 'منطقة', aliases: ['منطقة الكرور', 'شارع الكرور'], lat: 24.0615, lng: 32.8965 },
    { name: 'خور عواضة', category: 'منطقة', aliases: ['خور عواضه', 'منطقة خور عواضة'], lat: 24.1025, lng: 32.9225 },
    { name: 'الناصرية', category: 'منطقة', aliases: ['منطقة الناصرية', 'شارع الناصرية'], lat: 24.0942, lng: 32.9112 },
    { name: 'عزبة الدابودية', category: 'منطقة', aliases: ['الدابودية'], lat: 24.0752, lng: 32.9135 },
    { name: 'عزبة الفرن', category: 'منطقة', aliases: ['الفرن'], lat: 24.0712, lng: 32.9165 },
    { name: 'الكوكاكولا', category: 'منطقة', aliases: ['منطقة الكوكاكولا', 'موقف الكوكاكولا'], lat: 24.0695, lng: 32.9022 },
    { name: 'المسلة الناقصة', category: 'معلم', aliases: ['المسلة', 'ميدان المسلة'], lat: 24.0768, lng: 32.8952 },
    { name: 'ميدان المحطة', category: 'ميدان', aliases: ['محطة قطار اسوان', 'محطة القطار', 'المحطة'], lat: 24.0984, lng: 32.9001 },
    { name: 'موقف الأقاليم', category: 'موقف', aliases: ['الموقف الجديد', 'موقف اسوان', 'موقف الميكروباص'], lat: 24.1048, lng: 32.9068 },
    { name: 'ميدان مجدي يعقوب', category: 'ميدان', aliases: ['ميدان الشهداء', 'ميدان الحديقة'], lat: 24.0948, lng: 32.8968 },
    { name: 'ميدان العقاد', category: 'ميدان', aliases: ['دوران العقاد'], lat: 24.0755, lng: 32.8968 },
    { name: 'ميدان الطابية', category: 'ميدان', aliases: ['مسجد الطابية', 'الطابية'], lat: 24.0882, lng: 32.8988 },
    { name: 'ميدان الصداقة', category: 'ميدان', aliases: ['دوران الصداقة'], lat: 24.0975, lng: 32.9255 },

    // --- المستشفيات والمراكز الطبية ---
    { name: 'مستشفى الصداقة التخصصي', category: 'مستشفى', aliases: ['مستشفى الصداقة', 'مستشفي الصداقه'], lat: 24.0985, lng: 32.9278 },
    { name: 'مستشفى أسوان الجامعي', category: 'مستشفى', aliases: ['المستشفى الجامعي', 'الجامعي', 'طوارئ الجامعي'], lat: 24.0846, lng: 32.8979 },
    { name: 'مركز مجدي يعقوب للقلب', category: 'مستشفى', aliases: ['مستشفى مجدي يعقوب', 'مركز القلب'], lat: 24.0935, lng: 32.8952 },
    { name: 'مستشفى أسوان التخصصي', category: 'مستشفى', aliases: ['التخصصي', 'مستشفى العسكري'], lat: 24.0895, lng: 32.9015 },
    { name: 'مستشفى التأمين الصحي', category: 'مستشفى', aliases: ['التامين الصحي', 'مستشفى التامين'], lat: 24.0805, lng: 32.9048 },
    { name: 'مستشفى الرمد أسوان', category: 'مستشفى', aliases: ['الرمد', 'مستشفى العيون'], lat: 24.0858, lng: 32.8972 },
    { name: 'مستشفى الحميات أسوان', category: 'مستشفى', aliases: ['الحميات'], lat: 24.0965, lng: 32.9125 },
    { name: 'مستشفى الصدر أسوان', category: 'مستشفى', aliases: ['مستشفى الصدر'], lat: 24.0958, lng: 32.9142 },
    { name: 'مستشفى النيل التخصصي', category: 'مستشفى', aliases: ['مستشفى النيل'], lat: 24.0868, lng: 32.8965 },
    { name: 'مستشفى الفؤاد التخصصي', category: 'مستشفى', aliases: ['الفؤاد'], lat: 24.0885, lng: 32.9005 },
    { name: 'مستشفى السلام أسوان', category: 'مستشفى', aliases: ['السلام'], lat: 24.0762, lng: 32.8982 },
    { name: 'مستشفى العسكري أسوان', category: 'مستشفى', aliases: ['المستشفى العسكري'], lat: 24.0715, lng: 32.8895 },
    { name: 'معهد الأورام أسوان', category: 'مستشفى', aliases: ['مركز الاورام', 'الاورام'], lat: 24.0815, lng: 32.8962 },
    { name: 'مستشفى المسلة التخصصي', category: 'مستشفى', aliases: ['مستشفى المسلة'], lat: 24.0782, lng: 32.8958 },
    { name: 'معمل البرج أسوان', category: 'طبي', aliases: ['البرج للتحاليل'], lat: 24.0902, lng: 32.8972 },
    { name: 'معمل المختبر أسوان', category: 'طبي', aliases: ['المختبر للتحاليل'], lat: 24.0918, lng: 32.8968 },
    { name: 'معمل ألفا أسوان', category: 'طبي', aliases: ['الفا للتحاليل'], lat: 24.0892, lng: 32.8978 },

    // --- الصيدليات المشهورة ---
    { name: 'صيدلية العزبي - الكورنيش', category: 'صيدلية', aliases: ['العزبي اسوان', 'صيدلية العزبي'], lat: 24.0922, lng: 32.8956 },
    { name: 'صيدلية الطرشوبي أسوان', category: 'صيدلية', aliases: ['الطرشوبي'], lat: 24.0905, lng: 32.8975 },
    { name: 'صيدلية د. هيثم - أطلس', category: 'صيدلية', aliases: ['صيدلية اطلس'], lat: 24.0891, lng: 32.8995 },
    { name: 'صيدلية الإسعاف - المحطة', category: 'صيدلية', aliases: ['صيدلية الاسعاف'], lat: 24.0978, lng: 32.8998 },
    { name: 'صيدلية السيل الكبرى', category: 'صيدلية', aliases: ['صيدلية السيل'], lat: 24.1015, lng: 32.9128 },
    { name: 'صيدلية العقاد الجديدة', category: 'صيدلية', aliases: ['صيدلية العقاد'], lat: 24.0742, lng: 32.8978 },
    { name: 'صيدلية الشفاء - المحمودية', category: 'صيدلية', aliases: ['صيدلية الشفاء'], lat: 24.0648, lng: 32.9045 },
    { name: 'صيدلية الحياة - الصداقة', category: 'صيدلية', aliases: ['صيدلية الصداقة'], lat: 24.0988, lng: 32.9295 },
    { name: 'صيدلية النيل - أبطال التحرير', category: 'صيدلية', aliases: ['صيدلية النيل'], lat: 24.0896, lng: 32.8986 },
    { name: 'صيدلية الأمل - كسر الحجر', category: 'صيدلية', aliases: ['صيدلية الامل'], lat: 24.0828, lng: 32.8959 },

    // --- الجامعات والمدارس والمعاهد ---
    { name: 'جامعة أسوان - صحاري', category: 'جامعة', aliases: ['جامعة اسوان', 'حرم صحاري'], lat: 24.0008, lng: 32.8598 },
    { name: 'جامعة أسوان - أسوان الجديدة', category: 'جامعة', aliases: ['جامعة اسوان الجديدة'], lat: 24.1912, lng: 32.8515 },
    { name: 'الأكاديمية العربية للعلوم والتكنولوجيا', category: 'جامعة', aliases: ['الاكاديمية البحرية', 'الاكاديميه البحريه', 'الاكاديمية'], lat: 24.0628, lng: 32.8855 },
    { name: 'كلية الهندسة - أبو الريش', category: 'جامعة', aliases: ['هندسة اسوان', 'هندسة ابو الريش'], lat: 24.1545, lng: 32.8985 },
    { name: 'كلية الطب - أسوان الجديدة', category: 'جامعة', aliases: ['طب اسوان'], lat: 24.1895, lng: 32.8532 },
    { name: 'كلية التربية - أسوان', category: 'جامعة', aliases: ['تربية اسوان'], lat: 24.0752, lng: 32.8942 },
    { name: 'كلية الهندسة والطاقة - صحاري', category: 'جامعة', aliases: ['هندسة الطاقة'], lat: 24.0025, lng: 32.8582 },
    { name: 'المعهد العالي للخدمة الاجتماعية', category: 'جامعة', aliases: ['خدمة اجتماعية اسوان'], lat: 24.0792, lng: 32.8965 },
    { name: 'مدرسة العقاد الثانوية', category: 'مدرسة', aliases: ['ثانوية العقاد'], lat: 24.0748, lng: 32.8988 },
    { name: 'مدرسة أسوان الثانوية بنات', category: 'مدرسة', aliases: ['ثانوية بنات'], lat: 24.0912, lng: 32.8992 },
    { name: 'مدرسة السلام أكاديمي', category: 'مدرسة', aliases: ['السلام اكاديمي'], lat: 24.0715, lng: 32.8955 },
    { name: 'مدرسة الفرنسيسكان أسوان', category: 'مدرسة', aliases: ['الفرنسيسكان'], lat: 24.0938, lng: 32.8962 },

    // --- المطاعم والكافيهات والسوبر ماركت ---
    { name: 'ماكدونالدز أسوان - الكورنيش', category: 'مطعم', aliases: ['ماكدونالدز', 'ماك اسوان'], lat: 24.0925, lng: 32.8952 },
    { name: 'كنتاكي أسوان - الكورنيش', category: 'مطعم', aliases: ['كنتاكي', 'kfc اسوان'], lat: 24.0928, lng: 32.8954 },
    { name: 'مطعم المصري أسوان', category: 'مطعم', aliases: ['المصري', 'كبابجي المصري'], lat: 24.0908, lng: 32.8978 },
    { name: 'مطعم الدوكة النوبي', category: 'مطعم', aliases: ['الدوكة'], lat: 24.0885, lng: 32.8925 },
    { name: 'مطعم مكة للمشويات', category: 'مطعم', aliases: ['مكة', 'مشويات مكة'], lat: 24.0895, lng: 32.8988 },
    { name: 'مطعم الشيف السوري - أطلس', category: 'مطعم', aliases: ['الشيف السوري', 'شاورما اطلس'], lat: 24.0892, lng: 32.8996 },
    { name: 'مطعم الدمشقي - العقاد', category: 'مطعم', aliases: ['الدمشقي'], lat: 24.0738, lng: 32.8972 },
    { name: 'مطعم بلبن أسوان', category: 'مطعم', aliases: ['بلبن', 'ب لبن'], lat: 24.0915, lng: 32.8965 },
    { name: 'مطعم كشري التحرير أسوان', category: 'مطعم', aliases: ['كشري التحرير'], lat: 24.0905, lng: 32.8982 },
    { name: 'مطعم أرابياتا أسوان', category: 'مطعم', aliases: ['ارابياتا'], lat: 24.0921, lng: 32.8958 },
    { name: 'بازوكا أسوان', category: 'مطعم', aliases: ['بازوكا فرايد تشيكن'], lat: 24.0912, lng: 32.8962 },
    { name: 'هارت أتاك أسوان', category: 'مطعم', aliases: ['هارت اتاك'], lat: 24.0745, lng: 32.8976 },
    { name: 'بيتزا هت أسوان', category: 'مطعم', aliases: ['بيتزا هت'], lat: 24.0924, lng: 32.8955 },
    { name: 'حلواني العبد / إيتوال أسوان', category: 'مطعم', aliases: ['حلواني الكورنيش'], lat: 24.0919, lng: 32.8961 },
    { name: 'أسماك أسوان - الكورنيش', category: 'مطعم', aliases: ['اسماك النيل'], lat: 24.0942, lng: 32.8958 },
    { name: 'كافيه الفريال - حديقة فريال', category: 'كافيه', aliases: ['حديقة فريال', 'فريال'], lat: 24.0835, lng: 32.8918 },
    { name: 'مقهى الكورنيش', category: 'كافيه', aliases: ['كافيهات الكورنيش'], lat: 24.0932, lng: 32.8955 },
    { name: 'كارفور / هايبر أسوان', category: 'سوبر ماركت', aliases: ['هايبر اسوان', 'كارفور'], lat: 24.0758, lng: 32.8965 },
    { name: 'كازيون ماركت - العقاد', category: 'سوبر ماركت', aliases: ['كازيون العقاد', 'كازيون'], lat: 24.0732, lng: 32.8979 },
    { name: 'كازيون ماركت - السيل', category: 'سوبر ماركت', aliases: ['كازيون السيل'], lat: 24.1008, lng: 32.9125 },
    { name: 'بيم ماركت أسوان', category: 'سوبر ماركت', aliases: ['بيم اسوان'], lat: 24.0878, lng: 32.9005 },
    { name: 'الراية ماركت أسوان', category: 'سوبر ماركت', aliases: ['الراية ماركت'], lat: 24.0862, lng: 32.8992 },
    { name: 'أولاد رجب / أسواق العثيم أسوان', category: 'سوبر ماركت', aliases: ['سوبر ماركت اطلس'], lat: 24.0894, lng: 32.8991 },

    // --- الفنادق والأندية والمعالم السياحية ---
    { name: 'فندق أولد كتراكت (سوفيتيل)', category: 'فندق', aliases: ['كتراكت', 'اولد كتراكت', 'سوفيتيل'], lat: 24.0825, lng: 32.8885 },
    { name: 'فندق موفنبيك أسوان', category: 'فندق', aliases: ['موفنبيك', 'مرسى موفنبيك'], lat: 24.0912, lng: 32.8882 },
    { name: 'فندق توليب أسوان', category: 'فندق', aliases: ['توليب', 'فندق توليب'], lat: 24.0762, lng: 32.8895 },
    { name: 'فندق بسمة أسوان', category: 'فندق', aliases: ['بسمة'], lat: 24.0802, lng: 32.8898 },
    { name: 'فندق إيزيس كورنيش', category: 'فندق', aliases: ['ايزيس', 'فندق ايزيس'], lat: 24.0998, lng: 32.8982 },
    { name: 'فندق بيراميزا إيزيس', category: 'فندق', aliases: ['بيراميزا'], lat: 24.0865, lng: 32.8902 },
    { name: 'فندق سيتي ماكس أسوان', category: 'فندق', aliases: ['سيتي ماكس'], lat: 24.0938, lng: 32.8959 },
    { name: 'فندق كليوباترا أسوان', category: 'فندق', aliases: ['كليوباترا'], lat: 24.0942, lng: 32.8975 },
    { name: 'فندق فيلة أسوان', category: 'فندق', aliases: ['فندق فيلة'], lat: 24.0955, lng: 32.8962 },
    { name: 'متحف النوبة', category: 'معلم', aliases: ['المتحف النوبي'], lat: 24.0794, lng: 32.8891 },
    { name: 'مرسى معبد فيلة', category: 'معلم', aliases: ['معبد فيلة', 'فيلة'], lat: 24.0258, lng: 32.8842 },
    { name: 'نادي أسوان الرياضي', category: 'نادي', aliases: ['نادي اسوان'], lat: 24.0968, lng: 32.8972 },
    { name: 'نادي التجديف أسوان', category: 'نادي', aliases: ['التجديف', 'نادي التجديف'], lat: 24.0882, lng: 32.8942 },
    { name: 'نادي الضباط أسوان', category: 'نادي', aliases: ['نادي القوات المسلحة'], lat: 24.0858, lng: 32.8935 },
    { name: 'نادي الشرطة أسوان', category: 'نادي', aliases: ['نادي الشرطة'], lat: 24.0975, lng: 32.8968 },
    { name: 'نادي المهندسين أسوان', category: 'نادي', aliases: ['المهندسين'], lat: 24.0982, lng: 32.8975 },
    { name: 'نادي الأطباء أسوان', category: 'نادي', aliases: ['الاطباء'], lat: 24.0962, lng: 32.8965 },
    { name: 'نادي المعلمين أسوان', category: 'نادي', aliases: ['المعلمين'], lat: 24.0952, lng: 32.8961 },
    { name: 'مركز شباب بدر', category: 'نادي', aliases: ['شباب بدر'], lat: 24.0812, lng: 32.9015 },
    { name: 'قصر ثقافة أسوان', category: 'معلم', aliases: ['قصر الثقافة'], lat: 24.0928, lng: 32.8962 },
    { name: 'قصر ثقافة العقاد', category: 'معلم', aliases: ['ثقافة العقاد'], lat: 24.0742, lng: 32.8968 },

    // --- البنوك والمصالح الحكومية ---
    { name: 'ديوان عام محافظة أسوان', category: 'حكومي', aliases: ['المحافظة', 'مبنى المحافظة'], lat: 24.0918, lng: 32.8961 },
    { name: 'مديرية أمن أسوان', category: 'حكومي', aliases: ['مديرية الامن'], lat: 24.0902, lng: 32.8958 },
    { name: 'قسم شرطة أول أسوان', category: 'حكومي', aliases: ['قسم اول'], lat: 24.0925, lng: 32.8975 },
    { name: 'قسم شرطة ثان أسوان', category: 'حكومي', aliases: ['قسم ثان', 'قسم السيل'], lat: 24.1018, lng: 32.9112 },
    { name: 'مجمع المحاكم أسوان', category: 'حكومي', aliases: ['المحكمة'], lat: 24.0885, lng: 32.8968 },
    { name: 'مبنى البريد الرئيسي أسوان', category: 'حكومي', aliases: ['البريد الرئيسي', 'بوسطه اسوان'], lat: 24.0915, lng: 32.8968 },
    { name: 'البنك الأهلي المصري - الكورنيش', category: 'بنك', aliases: ['البنك الاهلي'], lat: 24.0912, lng: 32.8958 },
    { name: 'بنك مصر - الكورنيش', category: 'بنك', aliases: ['بنك مصر'], lat: 24.0922, lng: 32.8962 },
    { name: 'بنك CIB أسوان', category: 'بنك', aliases: ['التجاري الدولي', 'cib'], lat: 24.0935, lng: 32.8958 },
    { name: 'بنك QNB أسوان', category: 'بنك', aliases: ['qnb', 'قطر الوطني'], lat: 24.0928, lng: 32.8961 },
    { name: 'بنك القاهرة أسوان', category: 'بنك', aliases: ['بنك القاهرة'], lat: 24.0908, lng: 32.8968 },
    { name: 'بنك الإسكندرية أسوان', category: 'بنك', aliases: ['بنك الاسكندرية'], lat: 24.0918, lng: 32.8965 },
    { name: 'إدارة مرور أسوان', category: 'حكومي', aliases: ['المرور', 'وحدة المرور'], lat: 24.0665, lng: 32.9012 },
    { name: 'السجل المدني أسوان', category: 'حكومي', aliases: ['السجل المدني'], lat: 24.0895, lng: 32.8975 },
    { name: 'مطار أسوان الدولي', category: 'معلم', aliases: ['مطار اسوان', 'المطار'], lat: 23.9644, lng: 32.8199 },
    { name: 'محطة بنزين وطنية - طريق السادات', category: 'بنزين', aliases: ['وطنية السادات', 'بنزينة وطنية'], lat: 24.0695, lng: 32.8915 },
    { name: 'محطة بنزين التعاون - السيل', category: 'بنزين', aliases: ['بنزينة السيل'], lat: 24.1005, lng: 32.9118 },
    { name: 'مول بلازا أسوان', category: 'مول', aliases: ['اسوان بلازا', 'بلازا مول'], lat: 24.0915, lng: 32.8965 },
    { name: 'سنترال أسوان الرئيسي', category: 'حكومي', aliases: ['السنترال', 'وي اسوان'], lat: 24.0905, lng: 32.8972 },
    { name: 'مسجد النصر أسوان', category: 'معلم', aliases: ['جامع النصر'], lat: 24.0925, lng: 32.8988 },
    { name: 'كاتدرائية رئيس الملائكة ميخائيل', category: 'معلم', aliases: ['الكاتدرائية', 'كنيسة الكورنيش'], lat: 24.0842, lng: 32.8928 }
];

// Extract { lat, lng } from pasted Google Maps / WhatsApp location links or raw "lat, lng"
export const parseCoordsFromMapLink = (input: string): { lat: number; lng: number; label: string } | null => {
    const raw = String(input || '').trim();
    if (!raw) return null;

    const patterns = [
        /@(-?\d+\.\d+),(-?\d+\.\d+)/,
        /[?&](?:q|ll|destination|origin)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i,
        /\/place\/(-?\d+\.\d+),(-?\d+\.\d+)/,
        /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/
    ];

    for (const regex of patterns) {
        const match = raw.match(regex);
        if (match) {
            const lat = Number(match[1]);
            const lng = Number(match[2]);
            if (lat >= 23.5 && lat <= 25.0 && lng >= 32.0 && lng <= 33.6) {
                const nearest = findNearestAswanPlace(lat, lng);
                return {
                    lat: Math.round(lat * 100000) / 100000,
                    lng: Math.round(lng * 100000) / 100000,
                    label: nearest ? `قرب ${nearest.name}` : `موقع محدد (${lat.toFixed(4)}, ${lng.toFixed(4)})`
                };
            }
        }
    }
    return null;
};

// Instant 0ms reverse geocoding for Center Pin Drag
export const findNearestAswanPlace = (lat: number, lng: number): AswanPlace | null => {
    let best: AswanPlace | null = null;
    let bestDist = Infinity;
    for (const p of ASWAN_LANDMARKS) {
        const d = Math.hypot(p.lat - lat, p.lng - lng);
        if (d < bestDist) {
            bestDist = d;
            best = p;
        }
    }
    return best;
};

let dynamicApprovedPlaces: AswanPlace[] = [];

export const setDynamicApprovedPlaces = (places: AswanPlace[]) => {
    dynamicApprovedPlaces = Array.isArray(places) ? places : [];
};

export const searchLocalAswanPlaces = (query: string): AswanPlace[] => {
    const q = normalizeArabic(query);
    if (q.length < 2) return [];
    const pool = [...dynamicApprovedPlaces, ...ASWAN_LANDMARKS];
    return pool.filter((place) => {
        if (normalizeArabic(place.name).includes(q)) return true;
        return (place.aliases || []).some((a) => normalizeArabic(a).includes(q));
    }).slice(0, 6);
};

// Detect short Google Maps share links (e.g. https://maps.app.goo.gl/xxxx)
export const isShortGoogleMapsLink = (input: string): boolean => {
    return /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\/[^\s]+/i.test(String(input || '').trim());
};

// Resolve short Google Maps links safely via backend SSRF-protected endpoint
export const resolveShortMapLink = async (
    input: string,
    apiBase: string
): Promise<{ lat: number; lng: number; label: string } | null> => {
    const match = String(input || '').trim().match(/https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\/[^\s]+/i);
    if (!match) return null;
    try {
        const res = await fetch(`${apiBase}/riders/public/resolve-map-link`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: match[0] })
        });
        if (!res.ok) return null;
        const data = await res.json();
        const lat = Number(data?.lat);
        const lng = Number(data?.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        const nearest = findNearestAswanPlace(lat, lng);
        return {
            lat,
            lng,
            label: nearest ? `قرب ${nearest.name}` : `موقع محدد (${lat.toFixed(4)}, ${lng.toFixed(4)})`
        };
    } catch {
        return null;
    }
};

// Free ArcGIS World Geocoder bounded to Greater Aswan (no API key or credit card required)
export const searchArcGisAswan = async (query: string): Promise<AswanPlace[]> => {
    const q = query.trim();
    if (q.length < 2) return [];
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2800);
        const url = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&SingleLine=${encodeURIComponent(q)}&searchExtent=32.70,23.95,33.05,24.45&countryCode=EGY&langCode=ar&maxLocations=6`;
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) return [];
        const data = await res.json();
        const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
        return candidates
            .map((c: { address?: string; location?: { x?: number; y?: number } }) => {
                const lat = Number(c?.location?.y);
                const lng = Number(c?.location?.x);
                const label = String(c?.address || '').trim();
                if (!label || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
                if (lat < 23.8 || lat > 24.6 || lng < 32.6 || lng > 33.2) return null;
                return {
                    name: label,
                    lat: Math.round(lat * 100000) / 100000,
                    lng: Math.round(lng * 100000) / 100000
                };
            })
            .filter(Boolean) as AswanPlace[];
    } catch {
        return [];
    }
};

// Parallel Geocoder: ArcGIS (Arabic Aswan POIs) + Photon, deduplicated & bounded to Greater Aswan
export const searchPhotonAswan = async (query: string): Promise<AswanPlace[]> => {
    const q = query.trim();
    if (q.length < 3) return [];

    const runPhoton = async (): Promise<AswanPlace[]> => {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 2500);
            const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=24.0889&lon=32.8998&bbox=32.70,23.90,33.10,24.48&limit=5`;
            const res = await fetch(url, { signal: controller.signal });
            clearTimeout(timer);
            if (!res.ok) return [];
            const data = await res.json();
            const features = Array.isArray(data?.features) ? data.features : [];
            return features
                .map((f: { properties?: { name?: string; street?: string; district?: string }; geometry?: { coordinates?: [number, number] } }) => {
                    const coords = f.geometry?.coordinates;
                    if (!coords || coords.length < 2) return null;
                    const lat = Number(coords[1]);
                    const lng = Number(coords[0]);
                    if (lat < 23.8 || lat > 24.6 || lng < 32.6 || lng > 33.2) return null;
                    const label = [f.properties?.name, f.properties?.street, f.properties?.district]
                        .filter(Boolean)
                        .slice(0, 2)
                        .join(' - ');
                    if (!label) return null;
                    return {
                        name: label,
                        lat: Math.round(lat * 100000) / 100000,
                        lng: Math.round(lng * 100000) / 100000
                    };
                })
                .filter(Boolean) as AswanPlace[];
        } catch {
            return [];
        }
    };

    const [arcgis, photon] = await Promise.all([searchArcGisAswan(q), runPhoton()]);
    const merged: AswanPlace[] = [];
    const seen = new Set<string>();
    for (const item of [...arcgis, ...photon]) {
        const key = `${normalizeArabic(item.name).slice(0, 20)}_${item.lat.toFixed(3)}_${item.lng.toFixed(3)}`;
        if (!seen.has(key)) {
            seen.add(key);
            merged.push(item);
        }
    }
    return merged.slice(0, 6);
};
