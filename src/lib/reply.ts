// Keep product names, units and buyer-entered terms verbatim.
const phrases = {
  hi: {
    hello: "नमस्ते", offer: "कृपया इन शर्तों पर विचार करें", price: "इकाई मूल्य",
    freight: "माल भाड़ा", packing: "पैकिंग", other: "अन्य शुल्क", delivery: "डिलीवरी",
    days: "दिन", payment: "भुगतान", credit: "दिन का उधार", cash: "डिलीवरी पर", quality: "गुणवत्ता",
    ask: { price: "क्या इकाई मूल्य कम हो सकता है?", freight: "क्या भाड़ा कीमत में शामिल कर सकते हैं?",
      delivery: "क्या डिलीवरी पहले हो सकती है?", credit: "क्या भुगतान के लिए अधिक समय मिल सकता है?" },
  },
  ml: {
    hello: "നമസ്കാരം", offer: "ഈ വ്യവസ്ഥകൾ പരിഗണിക്കാമോ", price: "യൂണിറ്റ് വില",
    freight: "കടത്തുകൂലി", packing: "പാക്കിങ്", other: "മറ്റ് ചെലവുകൾ", delivery: "വിതരണം",
    days: "ദിവസം", payment: "പണമടയ്ക്കൽ", credit: "ദിവസത്തെ ക്രെഡിറ്റ്", cash: "വിതരണ സമയത്ത്", quality: "ഗുണനിലവാരം",
    ask: { price: "യൂണിറ്റ് വില കുറയ്ക്കാമോ?", freight: "കടത്തുകൂലി വിലയിൽ ഉൾപ്പെടുത്താമോ?",
      delivery: "നേരത്തേ വിതരണം ചെയ്യാമോ?", credit: "പണമടയ്ക്കാൻ കൂടുതൽ സമയം തരാമോ?" },
  },
  ta: {
    hello: "வணக்கம்", offer: "இந்த நிபந்தனைகளைப் பரிசீலிக்கவும்", price: "அலகு விலை",
    freight: "போக்குவரத்துக் கட்டணம்", packing: "பொதி செய்தல்", other: "பிற கட்டணங்கள்", delivery: "விநியோகம்",
    days: "நாட்கள்", payment: "பணம் செலுத்துதல்", credit: "நாட்கள் கடன்", cash: "விநியோகத்தின்போது", quality: "தரம்",
    ask: { price: "அலகு விலையைக் குறைக்க முடியுமா?", freight: "போக்குவரத்துச் செலவை விலையில் சேர்க்க முடியுமா?",
      delivery: "முன்னதாக விநியோகிக்க முடியுமா?", credit: "பணம் செலுத்த அதிக நேரம் தர முடியுமா?" },
  },
};

import { formatINR } from "./format";
import type { generateCounterofferMessage } from "./negotiation";

export type ReplyLanguage = keyof typeof phrases | "en";
export type Priority = keyof typeof phrases.hi.ask;

export function translatedOffer(input: Parameters<typeof generateCounterofferMessage>[0],
  language: Exclude<ReplyLanguage, "en">, priority: Priority) {
  const t = phrases[language];
  const payment = input.paymentTerms || (input.creditDays === null ? "" :
    input.creditDays === 0 ? t.cash : `${input.creditDays} ${t.credit}`);
  return [
    `${t.hello} ${input.contactName || input.supplierName},`,
    `${input.productName} · ${input.quantity} ${input.unit}`,
    t.offer,
    `${t.price} · ${formatINR(input.unitPricePaise)}/${input.unit}`,
    `${t.freight} · ${formatINR(input.transportPaise)}`,
    input.packagingPaise && `${t.packing} · ${formatINR(input.packagingPaise)}`,
    input.otherPaise && `${t.other} · ${formatINR(input.otherPaise)}`,
    input.deliveryDays !== null && `${t.delivery} · ${input.deliveryDays} ${t.days}`,
    payment && `${t.payment} · ${payment}`,
    input.moq && `MOQ · ${input.moq} ${input.unit}`,
    input.qualityTerms && `${t.quality} · ${input.qualityTerms}`,
    t.ask[priority],
  ].filter(Boolean).join("\n");
}
