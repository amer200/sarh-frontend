// src/lib/aswanPlaces.ts
export interface AswanPlace {
    name: string;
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

export const ASWAN_LANDMARKS: AswanPlace[] = [
    { name: 'أطلس', aliases: ['ميدان اطلس', 'اطلس اسوان'], lat: 24.0889, lng: 32.8998 },
    { name: 'مستشفى الصداقة', aliases: ['مستشفي الصداقه', 'الصداقة الجديد', 'الصداقة الجديدة', 'مستشفي الصداقة التخصصي'], lat: 24.0985, lng: 32.9278 },
    { name: 'السيل', aliases: ['السيل الجديد', 'السيل الريفي', 'منطقة السيل'], lat: 24.1012, lng: 32.9135 },
    { name: 'العقاد', aliases: ['امتداد العقاد', 'شارع العقاد'], lat: 24.0736, lng: 32.8975 },
    { name: 'المحمودية', aliases: ['مساكن المحمودية', 'المحموديه'], lat: 24.0642, lng: 32.9052 },
    { name: 'الاستاد - طريق التأمين', aliases: ['استاد اسوان', 'طريق التامين', 'التامين الصحي'], lat: 24.0798, lng: 32.9056 },
    { name: 'الرضوان', aliases: ['منطقة الرضوان', 'شارع الرضوان'], lat: 24.0685, lng: 32.8912 },
    { name: 'الأكاديمية البحرية', aliases: ['الاكاديمية العربية', 'الاكاديميه البحريه'], lat: 24.0628, lng: 32.8855 },
    { name: 'صحاري', aliases: ['منطقة صحاري', 'مدينة صحاري', 'طريق صحاري'], lat: 24.0067, lng: 32.8511 },
    { name: 'أسوان الجديدة', aliases: ['مدينة اسوان الجديدة', 'اسوان الجديده'], lat: 24.1856, lng: 32.8562 },
    { name: 'مطار أسوان الدولي', aliases: ['مطار اسوان', 'المطار'], lat: 23.9644, lng: 32.8199 },
    { name: 'الكورنيش', aliases: ['كورنيش النيل', 'شارع كورنيش النيل'], lat: 24.0915, lng: 32.8958 },
    { name: 'محطة قطار أسوان', aliases: ['محطة القطار', 'المحطة', 'ميدان المحطة'], lat: 24.0984, lng: 32.9001 },
    { name: 'السوق السياحي', aliases: ['السوق', 'شارع السوق'], lat: 24.0938, lng: 32.8974 },
    { name: 'مستشفى أسوان الجامعي', aliases: ['المستشفى الجامعي', 'الجامعي'], lat: 24.0846, lng: 32.8979 },
    { name: 'جامعة أسوان - صحاري', aliases: ['جامعة اسوان'], lat: 24.0008, lng: 32.8598 },
    { name: 'كيما', aliases: ['مصنع كيما', 'منطقة كيما'], lat: 24.0689, lng: 32.9234 },
    { name: 'الشلال', aliases: ['منطقة الشلال', 'طريق الشلال'], lat: 24.0412, lng: 32.9115 },
    { name: 'خزان أسوان', aliases: ['الخزان', 'غرب سهيل'], lat: 24.0338, lng: 32.8861 },
    { name: 'أبو الريش', aliases: ['ابو الريش قبلي', 'ابو الريش بحري'], lat: 24.1654, lng: 32.8981 },
    { name: 'دراو', aliases: ['مركز دراو', 'سوق دراو'], lat: 24.4059, lng: 32.9288 },
    { name: 'النفق', aliases: ['منطقة النفق', 'شارع النفق'], lat: 24.0955, lng: 32.9045 },
    { name: 'الحكروب', aliases: ['منطقة الحكروب'], lat: 24.1112, lng: 32.9056 },
    { name: 'جزيرة أسوان', aliases: ['الجزيرة', 'الفنتين'], lat: 24.0852, lng: 32.8868 },
    { name: 'كسر الحجر', aliases: ['شارع كسر الحجر'], lat: 24.0825, lng: 32.8955 },
    { name: 'أبطال التحرير', aliases: ['شارع ابطال التحرير'], lat: 24.0898, lng: 32.8982 },
    { name: 'المسلة الناقصة', aliases: ['المسلة'], lat: 24.0768, lng: 32.8952 },
    { name: 'شرق البندر', aliases: ['البندر'], lat: 24.0932, lng: 32.9022 }
];

export const searchLocalAswanPlaces = (query: string): AswanPlace[] => {
    const q = normalizeArabic(query);
    if (q.length < 2) return [];
    return ASWAN_LANDMARKS.filter((place) => {
        if (normalizeArabic(place.name).includes(q)) return true;
        return (place.aliases || []).some((a) => normalizeArabic(a).includes(q));
    }).slice(0, 6);
};

export const searchNominatimAswan = async (query: string): Promise<AswanPlace[]> => {
    const q = query.trim();
    if (q.length < 3) return [];
    try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=4&accept-language=ar&viewbox=32.70,24.48,33.10,23.90&bounded=1&q=${encodeURIComponent(`${q}, أسوان`)}`;
        const res = await fetch(url);
        if (!res.ok) return [];
        const data = await res.json();
        if (!Array.isArray(data)) return [];
        return data.map((item: { display_name?: string; lat: string; lon: string }) => ({
            name: String(item.display_name || q).split(',').slice(0, 2).join(' - '),
            lat: Math.round(Number(item.lat) * 100000) / 100000,
            lng: Math.round(Number(item.lon) * 100000) / 100000
        }));
    } catch {
        return [];
    }
};
