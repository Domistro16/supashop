import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { prisma } from '@server/prisma';
import {
  parseBankStatementCsv,
  runAutoMatchForUpload,
  getUploadWorkspace,
} from '@server/services/bankReconciliation.service';

async function checkAccess(shopId: string, userId: string) {
  return prisma.shop.findFirst({
    where: {
      id: shopId,
      OR: [{ ownerId: userId }, { staff: { some: { userId, isActive: true } } }],
    },
    select: { id: true },
  });
}

export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    if (!(await checkAccess(shopId, auth.user.id))) {
      return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });
    }

    const uploads = await prisma.bankStatementUpload.findMany({
      where: { shopId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        uploadedBy: { select: { id: true, name: true } },
        _count: { select: { lines: true } },
      },
    });

    return NextResponse.json({ uploads });
  } catch (error) {
    console.error('List bank statements error:', error);
    return NextResponse.json({ error: 'Failed to load bank statements' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    if (!(await checkAccess(shopId, auth.user.id))) {
      return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });
    }

    const body = await request.json();
    const csvText = typeof body.csvText === 'string' ? body.csvText : '';
    const fileName = typeof body.fileName === 'string' && body.fileName.trim() ? body.fileName.trim().slice(0, 150) : 'bank-statement.csv';
    const bankName = typeof body.bankName === 'string' && body.bankName.trim() ? body.bankName.trim().slice(0, 100) : null;
    const accountNumber = typeof body.accountNumber === 'string' && body.accountNumber.trim() ? body.accountNumber.trim().slice(0, 40) : null;

    if (!csvText.trim()) {
      return NextResponse.json({ error: 'Statement CSV content is required' }, { status: 400 });
    }

    const parsedLines = parseBankStatementCsv(csvText);
    const totalCredits = parsedLines.filter((l) => l.direction === 'credit').reduce((s, l) => s + l.amount, 0);
    const totalDebits = parsedLines.filter((l) => l.direction === 'debit').reduce((s, l) => s + l.amount, 0);
    const timestamps = parsedLines.map((l) => l.transactionDate.getTime());
    const periodStart = new Date(Math.min(...timestamps));
    const periodEnd = new Date(Math.max(...timestamps));

    const upload = await prisma.bankStatementUpload.create({
      data: {
        shopId,
        bankName,
        accountNumber,
        fileName,
        periodStart,
        periodEnd,
        totalCredits,
        totalDebits,
        unmatchedCount: parsedLines.length,
        uploadedById: auth.user.id,
        lines: {
          create: parsedLines.map((line) => ({
            shopId,
            transactionDate: line.transactionDate,
            description: line.description,
            reference: line.reference,
            direction: line.direction,
            amount: line.amount,
            balance: line.balance,
          })),
        },
      },
    });

    await runAutoMatchForUpload(shopId, upload.id);
    const workspace = await getUploadWorkspace(shopId, upload.id);

    return NextResponse.json(workspace, { status: 201 });
  } catch (error) {
    console.error('Upload bank statement error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to parse bank statement' },
      { status: 400 }
    );
  }
}
