/** Who made this, as the foot of every page says it. */
export const MAKER = "Christian";
export const EMAIL = "create4chris@gmail.com";

/** A link that starts an email to us with the first words typed. Mail apps expect both characters at the end of a line. */
export const emailUrl = (text: string) => `mailto:${EMAIL}?subject=NaijaPlan&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`;
