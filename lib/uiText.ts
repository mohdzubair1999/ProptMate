// The words of the main menus, in the languages people on the team asked for. Only the menus and a few buttons are translated; the rest of the
// app stays in English (a person can still translate any REPORT, which is separate). Anything missing falls back to English, never to a blank.

import { LANGUAGES } from "./translateReport";

export const UI_LANG_COOKIE = "pm_lang";

export type UiKey = "dashboard" | "home" | "properties" | "inspections" | "myDay" | "floorPlans" | "people" | "tenants" | "compliance" | "licensing" | "settings" | "myProfile" | "logOut" | "more" | "language";

const en: Record<UiKey, string> = {
  dashboard: "Dashboard", home: "Home", properties: "Properties", inspections: "Inspections", myDay: "My day", floorPlans: "Floor Plans",
  people: "People", tenants: "Tenants & Landlords", compliance: "Compliance", licensing: "Licensing", settings: "Settings", myProfile: "My profile", logOut: "Log out", more: "More", language: "Language",
};

const T: Record<string, Record<UiKey, string>> = {
  pl: { licensing: "Licencje", dashboard: "Pulpit", home: "Start", properties: "Nieruchomości", inspections: "Inspekcje", myDay: "Mój dzień", floorPlans: "Plany pięter", people: "Osoby", tenants: "Najemcy i właściciele", compliance: "Zgodność", settings: "Ustawienia", myProfile: "Mój profil", logOut: "Wyloguj", more: "Więcej", language: "Język" },
  ro: { licensing: "Licențe", dashboard: "Panou", home: "Acasă", properties: "Proprietăți", inspections: "Inspecții", myDay: "Ziua mea", floorPlans: "Planuri", people: "Persoane", tenants: "Chiriași și proprietari", compliance: "Conformitate", settings: "Setări", myProfile: "Profilul meu", logOut: "Deconectare", more: "Mai mult", language: "Limbă" },
  es: { licensing: "Licencias", dashboard: "Panel", home: "Inicio", properties: "Propiedades", inspections: "Inspecciones", myDay: "Mi día", floorPlans: "Planos", people: "Personas", tenants: "Inquilinos y propietarios", compliance: "Cumplimiento", settings: "Ajustes", myProfile: "Mi perfil", logOut: "Cerrar sesión", more: "Más", language: "Idioma" },
  fr: { licensing: "Licences", dashboard: "Tableau de bord", home: "Accueil", properties: "Biens", inspections: "Inspections", myDay: "Ma journée", floorPlans: "Plans", people: "Personnes", tenants: "Locataires et propriétaires", compliance: "Conformité", settings: "Paramètres", myProfile: "Mon profil", logOut: "Se déconnecter", more: "Plus", language: "Langue" },
  pt: { licensing: "Licenças", dashboard: "Painel", home: "Início", properties: "Imóveis", inspections: "Inspeções", myDay: "O meu dia", floorPlans: "Plantas", people: "Pessoas", tenants: "Inquilinos e proprietários", compliance: "Conformidade", settings: "Definições", myProfile: "O meu perfil", logOut: "Terminar sessão", more: "Mais", language: "Idioma" },
  it: { licensing: "Licenze", dashboard: "Pannello", home: "Home", properties: "Immobili", inspections: "Ispezioni", myDay: "La mia giornata", floorPlans: "Planimetrie", people: "Persone", tenants: "Inquilini e proprietari", compliance: "Conformità", settings: "Impostazioni", myProfile: "Il mio profilo", logOut: "Esci", more: "Altro", language: "Lingua" },
  tr: { licensing: "Ruhsatlar", dashboard: "Panel", home: "Ana sayfa", properties: "Mülkler", inspections: "Denetimler", myDay: "Günüm", floorPlans: "Kat planları", people: "Kişiler", tenants: "Kiracılar ve ev sahipleri", compliance: "Uyumluluk", settings: "Ayarlar", myProfile: "Profilim", logOut: "Çıkış yap", more: "Daha fazla", language: "Dil" },
  ar: { licensing: "التراخيص", dashboard: "لوحة التحكم", home: "الرئيسية", properties: "العقارات", inspections: "الفحوصات", myDay: "يومي", floorPlans: "مخططات الطوابق", people: "الأشخاص", tenants: "المستأجرون والملاك", compliance: "الامتثال", settings: "الإعدادات", myProfile: "ملفي الشخصي", logOut: "تسجيل الخروج", more: "المزيد", language: "اللغة" },
  ur: { licensing: "لائسنس", dashboard: "ڈیش بورڈ", home: "ہوم", properties: "جائیدادیں", inspections: "معائنے", myDay: "میرا دن", floorPlans: "منزل کے نقشے", people: "افراد", tenants: "کرایہ دار اور مالکان", compliance: "تعمیل", settings: "ترتیبات", myProfile: "میری پروفائل", logOut: "لاگ آؤٹ", more: "مزید", language: "زبان" },
  hi: { licensing: "लाइसेंस", dashboard: "डैशबोर्ड", home: "होम", properties: "संपत्तियाँ", inspections: "निरीक्षण", myDay: "मेरा दिन", floorPlans: "फ़्लोर प्लान", people: "लोग", tenants: "किरायेदार और मकान मालिक", compliance: "अनुपालन", settings: "सेटिंग्स", myProfile: "मेरी प्रोफ़ाइल", logOut: "लॉग आउट", more: "और", language: "भाषा" },
  bn: { licensing: "লাইসেন্স", dashboard: "ড্যাশবোর্ড", home: "হোম", properties: "সম্পত্তি", inspections: "পরিদর্শন", myDay: "আমার দিন", floorPlans: "ফ্লোর প্ল্যান", people: "মানুষ", tenants: "ভাড়াটিয়া ও বাড়িওয়ালা", compliance: "সম্মতি", settings: "সেটিংস", myProfile: "আমার প্রোফাইল", logOut: "লগ আউট", more: "আরও", language: "ভাষা" },
  zh: { licensing: "许可证", dashboard: "仪表板", home: "首页", properties: "房产", inspections: "检查", myDay: "我的一天", floorPlans: "平面图", people: "人员", tenants: "租户和房东", compliance: "合规", settings: "设置", myProfile: "我的资料", logOut: "退出登录", more: "更多", language: "语言" },
};

// English, then every language the report translator offers. The menus are hand-translated for some; everything else is translated automatically.
export const UI_LANGUAGES: { code: string; native: string; rtl: boolean }[] = [{ code: "en", native: "English", rtl: false }, ...LANGUAGES.map((l) => ({ code: l.code as string, native: l.native as string, rtl: l.rtl }))];

// Only a language we have is ever used; anything else (a hand-edited cookie, say) means English.
export function uiLang(value: unknown): string {
  return typeof value === "string" && UI_LANGUAGES.some((l) => l.code === value) ? value : "en";
}
export function isRtl(lang: string): boolean {
  return UI_LANGUAGES.some((l) => l.code === lang && l.rtl);
}
export function ui(lang: string, key: UiKey): string {
  return (Object.prototype.hasOwnProperty.call(T, lang) && T[lang][key]) || en[key];
}
export const UI_TRANSLATED_CODES = Object.keys(T);
export const UI_KEYS = Object.keys(en) as UiKey[];
