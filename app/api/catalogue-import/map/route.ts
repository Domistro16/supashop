import { NextRequest, NextResponse } from 'next/server';
import { getShopId, verifyAuth } from '@server/middleware/auth';
import { prisma } from '@server/prisma';
import { mapCatalogueColumns } from '@server/services/catalogueMapper.service';

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request); const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    const access = await prisma.shop.findFirst({ where: { id: shopId, OR: [{ ownerId: auth.user.id }, { staff: { some: { userId: auth.user.id, isActive: true } } }] }, select: { id: true } });
    if (!access) return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });
    const body = await request.json(); const headers = Array.isArray(body.headers) ? body.headers.filter((x): x is string => typeof x === 'string') : []; const rows = Array.isArray(body.rows) ? body.rows.filter((row): row is string[] => Array.isArray(row)).slice(0, 5) : [];
    if (!headers.length || headers.length > 50) return NextResponse.json({ error: 'Upload a catalogue with 1–50 columns.' }, { status: 400 });
    return NextResponse.json({ mapping: await mapCatalogueColumns(headers, rows) });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to map catalogue columns' }, { status: 500 }); }
}
