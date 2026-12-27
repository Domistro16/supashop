import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { prisma } from '@server/prisma';
import { getUploadWorkspace } from '@server/services/bankReconciliation.service';

async function checkAccess(shopId: string, userId: string) {
  return prisma.shop.findFirst({
    where: {
      id: shopId,
      OR: [{ ownerId: userId }, { staff: { some: { userId, isActive: true } } }],
    },
    select: { id: true },
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    if (!(await checkAccess(shopId, auth.user.id))) {
      return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });
    }

    const { id } = await context.params;
    const workspace = await getUploadWorkspace(shopId, id);
    if (!workspace) {
      return NextResponse.json({ error: 'Bank statement not found' }, { status: 404 });
    }

    return NextResponse.json(workspace);
  } catch (error) {
    console.error('Get bank statement workspace error:', error);
    return NextResponse.json({ error: 'Failed to load bank statement' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    if (!(await checkAccess(shopId, auth.user.id))) {
      return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });
    }

    const { id } = await context.params;
    const upload = await prisma.bankStatementUpload.findFirst({
      where: { id, shopId },
      include: { lines: true },
    });
    if (!upload) {
      return NextResponse.json({ error: 'Bank statement not found' }, { status: 404 });
    }

    // Clear reconciledAt on any matched entities from this statement before deleting
    for (const line of upload.lines) {
      if (!line.matchedEntityId) continue;
      if (line.matchedEntityType === 'installment') {
        await prisma.installment.updateMany({ where: { id: line.matchedEntityId }, data: { reconciledAt: null } });
      } else if (line.matchedEntityType === 'sale') {
        await prisma.sale.updateMany({ where: { id: line.matchedEntityId }, data: { reconciledAt: null } });
      } else if (line.matchedEntityType === 'expense') {
        await prisma.expense.updateMany({ where: { id: line.matchedEntityId }, data: { reconciledAt: null } });
      }
    }

    await prisma.bankStatementUpload.delete({ where: { id: upload.id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('Delete bank statement error:', error);
    return NextResponse.json({ error: 'Failed to delete bank statement' }, { status: 500 });
  }
}
