import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { prisma } from '@server/prisma';
import { draftSaleWithAi } from '@server/services/aiCashier.service';

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });

    const access = await prisma.shop.findFirst({
      where: {
        id: shopId,
        OR: [
          { ownerId: auth.user.id },
          { staff: { some: { userId: auth.user.id, isActive: true } } },
        ],
      },
      select: { id: true },
    });
    if (!access) return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });

    const body = await request.json();
    const instruction = typeof body?.instruction === 'string' ? body.instruction.trim() : '';
    if (instruction.length < 3) return NextResponse.json({ error: 'Describe the sale in at least 3 characters' }, { status: 400 });
    if (instruction.length > 1000) return NextResponse.json({ error: 'Sale instruction is too long (max 1000 characters)' }, { status: 400 });

    const draft = await draftSaleWithAi(shopId, instruction);
    return NextResponse.json({ success: true, draft });
  } catch (error) {
    console.error('AI cashier error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to create an AI sale draft' }, { status: 500 });
  }
}
