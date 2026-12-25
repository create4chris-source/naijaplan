/** The number people write to on WhatsApp: country code first, digits only, such as 234 and then ten digits. Empty hides every contact link. */
export const WHATSAPP: string = "";

/** A link that opens a chat with us and types the first words, or null while there is no number. */
export const contactUrl = (text: string, number = WHATSAPP) => (number ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : null);
