/** Who made this, as the foot of every page says it. */
export const MAKER = "Christian Ekong";
export const EMAIL = "create4chris@gmail.com";

/** A link that starts an email to us with the first words typed. */
export const emailUrl = (text: string) => `mailto:${EMAIL}?subject=NaijaPlan&body=${encodeURIComponent(text)}`;
