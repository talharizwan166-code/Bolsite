import type { SiteLanguage } from "@/types/site";

/** Fixed words the renderer adds around the user's content (eyebrows, form labels), per site language. */
export const SITE_TEXT = {
  en: {
    menu: "Menu",
    reviews: "Reviews",
    fiveStars: "5 stars",
    aboutUs: "About us",
    contact: "Contact",
    email: "Email",
    phone: "Phone",
    address: "Address",
    yourName: "Your name",
    message: "How can we help?",
    send: "Send message",
    sending: "Sending…",
    sent: "Thank you! Your message was sent. We will get back to you soon.",
    sendAnother: "Send another message",
    errorInvalid: "Please check the form: your name and a message are needed.",
    errorEmailOrPhone: "Please give an email address or a phone number so we can reply.",
    errorRateLimited: "Too many messages from your connection. Please try again in a few minutes.",
    errorNotPublished: "This form is not accepting messages right now.",
    errorServer: "Your message could not be sent. Please try again.",
    phoneOptional: "Phone (optional)",
    empty: "This site has no sections yet.",
  },
  ur: {
    menu: "مینو",
    reviews: "آراء",
    fiveStars: "پانچ ستارے",
    aboutUs: "ہمارے بارے میں",
    contact: "رابطہ",
    email: "ای میل",
    phone: "فون",
    address: "پتہ",
    yourName: "آپ کا نام",
    message: "ہم آپ کی کیا مدد کر سکتے ہیں؟",
    send: "پیغام بھیجیں",
    sending: "بھیجا جا رہا ہے…",
    sent: "شکریہ! آپ کا پیغام بھیج دیا گیا۔ ہم جلد آپ سے رابطہ کریں گے۔",
    sendAnother: "ایک اور پیغام بھیجیں",
    errorInvalid: "براہ کرم فارم چیک کریں: آپ کا نام اور پیغام ضروری ہیں۔",
    errorEmailOrPhone: "براہ کرم ای میل یا فون نمبر دیں تاکہ ہم جواب دے سکیں۔",
    errorRateLimited: "آپ کے کنکشن سے بہت زیادہ پیغامات آئے ہیں۔ چند منٹ بعد دوبارہ کوشش کریں۔",
    errorNotPublished: "یہ فارم ابھی پیغامات قبول نہیں کر رہا۔",
    errorServer: "آپ کا پیغام نہیں بھیجا جا سکا۔ دوبارہ کوشش کریں۔",
    phoneOptional: "فون (اختیاری)",
    empty: "اس ویب سائٹ میں ابھی کوئی حصہ نہیں۔",
  },
} satisfies Record<SiteLanguage, Record<string, string>>;

export type SiteText = (typeof SITE_TEXT)["en"];

export function siteText(language: SiteLanguage): SiteText {
  return SITE_TEXT[language];
}
