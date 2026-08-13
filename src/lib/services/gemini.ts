/**
 * Keep every SupaShop AI feature on the same supported Gemini generation.
 * Set GEMINI_MODEL only when deliberately testing a compatible replacement.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
