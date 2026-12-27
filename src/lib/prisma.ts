import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
    prisma: PrismaClient | undefined
    prismaConfigVersion: number | undefined
}

// Version number - increment this to force recreation of PrismaClient
const CONFIG_VERSION = 3

function buildServerlessDatabaseUrl(): string | undefined {
    const rawUrl = process.env.DATABASE_URL
    if (!rawUrl) return undefined

    try {
        const parsed = new URL(rawUrl)
        const isServerless = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production')

        // Cap per-instance Prisma pool size on serverless platforms so concurrent
        // lambdas cannot exhaust PostgreSQL max_connections.
        if (isServerless && !parsed.searchParams.has('connection_limit')) {
            const limit = process.env.PRISMA_CONNECTION_LIMIT || '2'
            parsed.searchParams.set('connection_limit', limit)
        }
        if (!parsed.searchParams.has('pool_timeout')) {
            parsed.searchParams.set('pool_timeout', '20')
        }
        if (!parsed.searchParams.has('connect_timeout')) {
            parsed.searchParams.set('connect_timeout', '15')
        }

        return parsed.toString()
    } catch {
        return rawUrl
    }
}

// If config version changed, disconnect old client
if (globalForPrisma.prisma && globalForPrisma.prismaConfigVersion !== CONFIG_VERSION) {
    console.log('Prisma config changed, creating new client...')
    globalForPrisma.prisma.$disconnect()
    globalForPrisma.prisma = undefined
}

const datasourceUrl = buildServerlessDatabaseUrl()

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    transactionOptions: {
        maxWait: 10000, // 10 seconds max wait to acquire a transaction
        timeout: 30000, // 30 seconds transaction timeout
        isolationLevel: 'Serializable',
    },
})

// Always cache the singleton on globalThis (including production/Vercel) so warm
// serverless instances reuse a single bounded connection pool instead of opening new pools.
globalForPrisma.prisma = prisma
globalForPrisma.prismaConfigVersion = CONFIG_VERSION
