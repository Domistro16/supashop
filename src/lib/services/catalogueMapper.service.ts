import { GoogleGenerativeAI } from '@google/generative-ai';
import { GEMINI_MODEL } from './gemini';

export const catalogueFields = ['name', 'stock', 'price', 'costPrice', 'categoryName', 'barcode', 'packSize', 'packName', 'packPrice'] as const;
export type CatalogueField = typeof catalogueFields[number];

export async function mapCatalogueColumns(headers: string[], rows: string[][]): Promise<Partial<Record<CatalogueField, string>>> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Catalogue AI mapping is not configured. Add GEMINI_API_KEY to the server environment.');
  const safeHeaders = headers.map((value) => value.slice(0, 80)).slice(0, 50);
  const samples = rows.slice(0, 5).map((row) => row.slice(0, safeHeaders.length).map((value) => String(value).slice(0, 120)));
  const prompt = `Map an inventory catalogue's columns to SupaShop fields. Only return JSON like {"name":"source header"}. Valid target fields: ${catalogueFields.join(', ')}. Required for import: name, stock, price. Do not map customer, supplier contact, sales, payment, or personal-data columns. Use only exact source headers from HEADERS. If uncertain, omit it.\nHEADERS:${JSON.stringify(safeHeaders)}\nSAMPLE PRODUCT ROWS:${JSON.stringify(samples)}`;
  const text = (await new GoogleGenerativeAI(key).getGenerativeModel({ model: GEMINI_MODEL }).generateContent(prompt)).response.text().replace(/```json|```/gi, '').trim();
  const object = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] || '{}') as Record<string, unknown>;
  return Object.fromEntries(Object.entries(object).filter(([field, source]) => catalogueFields.includes(field as CatalogueField) && typeof source === 'string' && safeHeaders.includes(source))) as Partial<Record<CatalogueField, string>>;
}
