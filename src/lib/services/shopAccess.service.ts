import { prisma } from '@server/prisma';

/** Owner or the built-in manager role may approve financially sensitive actions. */
export async function canApproveInventoryChange(shopId: string, userId: string) {
  const [shop, staff] = await Promise.all([
    prisma.shop.findUnique({ where: { id: shopId }, select: { ownerId: true } }),
    prisma.staffShop.findFirst({ where: { shopId, userId, isActive: true }, include: { role: { select: { name: true } } } }),
  ]);
  return shop?.ownerId === userId || staff?.role.name.toLowerCase() === 'manager';
}
